// The dispatcher's request handling, with its I/O injected (index.ts wires the real Supabase
// clients) so dispatch_test.ts can run it without a project.
//
// One pg_cron job POSTs { tick } every minute. For each enabled schedule due at that tick, call
// the app's function AS the schedule's run-as user — Base44 runs workflow steps as the workflow's
// creator, so `auth.me()` and RLS in the function must see that user, not the service role. The same
// tick then runs the entity-triggered workflows for queued record changes (entity.ts).
import { evaluate, sameSecret, type Schedule } from "./due.ts";
import {
  dispatchEntityEvents, validateWorkflow, type EntityEvent, type EntityRunRecord, type EntityWorkflow, type Jq, type RecentRun,
} from "./entity.ts";

/** Record changes claimed per tick; the rest wait for the next one. */
export const ENTITY_EVENTS_PER_TICK = 50;

export interface Session {
  access_token: string;
  refresh_token: string;
  expires_at?: number; // seconds since epoch
}

export interface Deps {
  schedulerKey: string | null;
  supabaseUrl: string;
  anonKey: string;
  /** staticbot_scheduler_due_inputs(): the enabled schedules and entity workflows, and whether cutover
   * activated them. */
  loadSchedules(): Promise<{ activated: boolean; schedules: Schedule[]; entity_workflows?: EntityWorkflow[] }>;
  recordRuns(runs: RunRecord[]): Promise<void>;
  /** staticbot_scheduler_claim_entity_events(limit): queued record changes + recent runs on those records. */
  claimEntityEvents(limit: number): Promise<{ events: EntityEvent[]; recent_runs: RecentRun[] }>;
  recordEntityRuns(runs: EntityRunRecord[], done: number[]): Promise<void>;
  releaseEntityEvents(ids: number[]): Promise<void>;
  /** jq-wasm, loaded only when there is an event to run. */
  loadJq(): Promise<Jq>;
  /** Cached refresh token for a run-as user, and storing its rotation. */
  getRefreshToken(email: string): Promise<string | null>;
  putRefreshToken(email: string, token: string): Promise<void>;
  refresh(refreshToken: string): Promise<Session>;
  /** Mint a session without a password: admin generateLink(magiclink) → verifyOtp(token_hash). */
  mint(email: string): Promise<Session>;
  fetch: typeof fetch;
  waitUntil(p: Promise<unknown>): void;
}

export interface RunRecord {
  schedule_key: string;
  tick: string;
  status: "ok" | "failed" | "error";
  http_status: number | null;
  error: string | null;
  duration_ms: number;
}

const memo = new Map<string, Session>();
const tokensInFlight = new Map<string, Promise<string>>();

/** A valid access token for `email`: in-memory, else refresh the stored token, else mint. */
export async function tokenFor(email: string, deps: Deps): Promise<string> {
  const key = email.toLowerCase();
  const existing = tokensInFlight.get(key);
  if (existing) return existing;
  const work = resolveToken(key, deps);
  tokensInFlight.set(key, work);
  try { return await work; } finally { tokensInFlight.delete(key); }
}

async function resolveToken(email: string, deps: Deps): Promise<string> {
  const now = Date.now() / 1000;
  const cached = memo.get(email);
  if (cached && (cached.expires_at ?? 0) - now > 120) return cached.access_token;
  let session: Session | null = null;
  const stored = cached?.refresh_token ?? (await deps.getRefreshToken(email));
  if (stored) {
    try {
      session = await deps.refresh(stored);
    } catch {
      session = null; // revoked or rotated elsewhere — mint a new one below
    }
  }
  if (!session) session = await deps.mint(email);
  memo.set(email, session);
  await deps.putRefreshToken(email, session.refresh_token);
  return session.access_token;
}

export function clearTokenCache(): void {
  memo.clear();
  tokensInFlight.clear();
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

export async function handle(req: Request, deps: Deps): Promise<Response> {
  if (!sameSecret(req.headers.get("x-staticbot-scheduler-key"), deps.schedulerKey)) {
    return json({ error: "unauthorized" }, 401);
  }
  const body = await req.json().catch(() => ({})) as { tick?: string; dry_run?: boolean };
  const tick = body.tick ? new Date(body.tick) : new Date();
  if (Number.isNaN(tick.getTime())) return json({ error: "bad tick" }, 400);

  const { activated, schedules, entity_workflows: entityWorkflows = [] } = await deps.loadSchedules();
  const evaluations = schedules.map((s) => ({ s, e: evaluate(s, tick) }));

  if (body.dry_run) {
    // Health check for preview verification: reads schedules, evaluates them, and proves each
    // run-as user can get a token — without calling any app function.
    const runAs: Record<string, string> = {};
    const emails = [...schedules, ...entityWorkflows].map((s) => s.run_as_email).filter((e): e is string => !!e);
    for (const email of new Set(emails)) {
      try {
        await tokenFor(email, deps);
        runAs[email] = "ok";
      } catch (e) {
        runAs[email] = `error: ${e instanceof Error ? e.message : String(e)}`;
      }
    }
    const invalid = evaluations.filter(({ e }) => e.error).map(({ e }) => ({ key: e.key, error: e.error }));
    if (entityWorkflows.length) {
      try {
        const jq = await deps.loadJq();
        for (const wf of entityWorkflows) {
          const error = validateWorkflow(wf, jq);
          if (error) invalid.push({ key: wf.key, error });
        }
      } catch (e) {
        invalid.push({ key: "entity workflows", error: `jq unavailable: ${e instanceof Error ? e.message : String(e)}` });
      }
    }
    return json({
      activated,
      schedules: schedules.length,
      entity_workflows: entityWorkflows.length,
      unresolved_run_as: [...schedules, ...entityWorkflows].filter((s) => !s.run_as_email).map((s) => s.key),
      invalid,
      run_as: runAs,
    });
  }

  // Staged until cutover: Base44 still runs these workflows, so running them here too would double
  // every side effect (alerts, renewals, payments). The cron job is created inactive as well; this
  // is the second lock, in case someone enables the job by hand.
  if (!activated) return json({ due: [], activated: false });

  const due = evaluations.filter(({ e }) => e.due).map(({ s }) => s);
  const invalid = evaluations.filter(({ e }) => e.error);
  const work = (async () => {
    const runs: RunRecord[] = invalid.map(({ e }) => ({
      schedule_key: e.key, tick: tick.toISOString(), status: "error", http_status: null,
      error: e.error ?? null, duration_ms: 0,
    }));
    runs.push(...await Promise.all(due.map((s) => run(s, tick, deps))));
    if (runs.length) await deps.recordRuns(runs);
  })();
  // allSettled: a failed schedule write must not end the isolate's background work while entity calls
  // are still in flight (their leases would only come back after 10 minutes).
  deps.waitUntil(Promise.allSettled([work, runEntityEvents(entityWorkflows, deps)]));
  return json({ due: due.map((s) => s.key) }, 202);
}

async function runEntityEvents(workflows: EntityWorkflow[], deps: Deps): Promise<void> {
  const { events, recent_runs: recent } = await deps.claimEntityEvents(ENTITY_EVENTS_PER_TICK);
  if (!events.length) return;
  const finished = new Set<number>();
  const deadline = Date.now() + 90_000;
  try {
    const jq = await deps.loadJq();
    await dispatchEntityEvents(events, workflows, recent, {
      jq,
      now: () => new Date(),
      shouldContinue: () => Date.now() < deadline,
      async progress(runs, done) {
        await deps.recordEntityRuns(runs, done);
        done.forEach((id) => finished.add(id));
      },
      async call(functionName, body, runAs) {
        const token = await tokenFor(runAs, deps);
        const res = await deps.fetch(`${deps.supabaseUrl}/functions/v1/${encodeURIComponent(functionName)}`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}`, apikey: deps.anonKey, "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(25_000),
        });
        return { status: res.status, detail: res.ok ? null : (await res.text().catch(() => "")).slice(0, 500) };
      },
    });
  } finally {
    const unfinished = events.filter((ev) => !finished.has(ev.id)).map((ev) => ev.id);
    if (unfinished.length) await deps.releaseEntityEvents(unfinished);
  }
}

async function run(s: Schedule, tick: Date, deps: Deps): Promise<RunRecord> {
  const started = Date.now();
  const record = (status: RunRecord["status"], http: number | null, error: string | null): RunRecord => ({
    schedule_key: s.key, tick: tick.toISOString(), status, http_status: http, error,
    duration_ms: Date.now() - started,
  });
  if (!s.run_as_email) return record("error", null, "no run-as user resolved");
  try {
    const token = await tokenFor(s.run_as_email, deps);
    const res = await deps.fetch(`${deps.supabaseUrl}/functions/v1/${encodeURIComponent(s.function_name)}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, apikey: deps.anonKey, "Content-Type": "application/json" },
      body: JSON.stringify(s.args ?? {}),
      signal: AbortSignal.timeout(25_000),
    });
    const detail = res.ok ? null : (await res.text().catch(() => "")).slice(0, 500);
    return record(res.ok ? "ok" : "failed", res.status, detail);
  } catch (e) {
    return record("error", null, e instanceof Error ? e.message : String(e));
  }
}
