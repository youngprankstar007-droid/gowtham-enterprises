// Base44 entity-triggered workflows on Supabase: what to run for each queued record change.
// Pure (jq and I/O are injected) so entity_test.ts runs it without a project or a wasm build.
//
// Events come from staticbot_scheduler.capture_entity_event (single-record writes only, as on Base44);
// staticbot_scheduler_claim_entity_events hands them out oldest first. For every enabled workflow that
// listens to the event's table and operation:
//   1. loop guard: skip an event raised while the same workflow was running on the same record (its own
//      write re-triggering it), and cap runs per record (also stops two workflows ping-ponging);
//   2. `condition` (`${ jq }`, Base44's syntax) against `{ trigger }`, falsy → skipped;
//   3. the body: `legacy` = Base44's automation body `{event, data, old_data, changed_fields}` (workflows
//      migrated from automations), `args` = the step's args with every `${ jq }` evaluated;
//   4. call the function as the workflow's run-as user (dispatch.ts tokenFor).
// staticbot-app docs/follow-ups/2026-10-18-base44-entity-triggered-workflows.md has why each choice.

export interface EntityWorkflow {
  key: string;
  name: string | null;
  entity_name: string;
  table_schema: string;
  table_name: string;
  events: string[];
  condition: string | null;
  function_name: string;
  args: Record<string, unknown> | null;
  payload: "legacy" | "args";
  run_as_email: string | null;
}

export interface EntityEvent {
  id: number;
  table_schema: string;
  table_name: string;
  op: "create" | "update" | "delete";
  entity_id: string | null;
  data: Record<string, unknown> | null;
  old_data: Record<string, unknown> | null;
  changed_fields: string[] | null;
  created_at: string;
}

export interface RecentRun {
  event_id?: number;
  attempt?: number;
  status?: string;
  workflow_key: string;
  entity_id: string | null;
  started_at: string;
  finished_at: string;
}

export interface EntityRunRecord {
  workflow_key: string;
  event_id: number;
  attempt: number;
  entity_id: string | null;
  status: "ok" | "failed" | "error" | "retry" | "skipped" | "suppressed";
  http_status: number | null;
  error: string | null;
  started_at: string;
  finished_at: string;
}

/** The slice of jq-wasm's handle this needs: the first output of `filter` on `input` (throws on error). */
export interface Jq {
  first(input: unknown, filter: string): unknown;
}

export interface EntityDeps {
  jq: Jq;
  /** POST the function as `runAs` → HTTP status + error detail (dispatch.ts wires tokenFor + fetch). */
  call(functionName: string, body: unknown, runAs: string): Promise<{ status: number; detail: string | null }>;
  now(): Date;
  /** Durable checkpoints let the next tick resume a partially processed event. */
  progress?(runs: EntityRunRecord[], done: number[]): Promise<void>;
  shouldContinue?(): boolean;
}

/** An event raised up to this long after the same workflow finished on the same record is its own echo. */
export const ECHO_WINDOW_MS = 0;
/** At most this many runs of one workflow on one record per RATE_WINDOW_MS (bounds any loop). */
export const MAX_RUNS_PER_RECORD = 5;
export const RATE_WINDOW_MS = 10 * 60_000;
/** Records handled in parallel; one record's events always run in order. */
export const CONCURRENCY = 5;
export const MAX_ATTEMPTS = 3;

/** `${ expr }` (Base44's runtime-expression syntax) → `expr`; anything else → null (a literal). */
export function expression(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const v = value.trim();
  return v.startsWith("${") && v.endsWith("}") ? v.slice(2, -1).trim() : null;
}

export function triggerContext(wf: EntityWorkflow, ev: EntityEvent) {
  return {
    trigger: {
      entity_name: wf.entity_name,
      entity_id: ev.entity_id,
      type: ev.op,
      data: ev.data,
      old_data: ev.old_data,
      changed_fields: ev.changed_fields ?? [],
    },
  };
}

/** Args with every `${ jq }` string evaluated against `ctx`, recursively; other values verbatim. */
export function evaluateArgs(value: unknown, ctx: unknown, jq: Jq): unknown {
  const expr = expression(value);
  if (expr !== null) return jq.first(ctx, expr);
  if (Array.isArray(value)) return value.map((v) => evaluateArgs(v, ctx, jq));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, evaluateArgs(v, ctx, jq)]));
  }
  return value;
}

export function bodyFor(wf: EntityWorkflow, ev: EntityEvent, ctx: unknown, jq: Jq): unknown {
  if (wf.payload === "legacy") {
    return {
      event: { type: ev.op, entity_name: wf.entity_name, entity_id: ev.entity_id },
      data: ev.data,
      old_data: ev.old_data,
      changed_fields: ev.changed_fields ?? [],
    };
  }
  return evaluateArgs(wf.args ?? {}, ctx, jq);
}

/** Compile every runtime expression without evaluating it against a fabricated record. */
export function validateWorkflow(wf: EntityWorkflow, jq: Jq): string | null {
  const compile = (value: unknown): void => {
    const expr = expression(value);
    if (expr !== null) jq.first({}, `if false then (${expr}) else true end`);
    else if (Array.isArray(value)) value.forEach(compile);
    else if (value && typeof value === "object") Object.values(value).forEach(compile);
  };
  try {
    if (wf.condition !== null && expression(wf.condition) === null) return "unsupported trigger condition";
    compile(wf.condition);
    compile(wf.args);
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}

/** Why this run must not happen (loop guard), or null. */
export function suppression(wf: EntityWorkflow, ev: EntityEvent, recent: RecentRun[], now: Date): string | null {
  const mine = recent.filter((r) => r.workflow_key === wf.key && r.entity_id === ev.entity_id
    && (r.status === undefined || ["ok", "failed", "error", "retry"].includes(r.status)));
  const raised = Date.parse(ev.created_at);
  if (mine.some((r) => r.event_id !== ev.id && raised >= Date.parse(r.started_at) && raised <= Date.parse(r.finished_at) + ECHO_WINDOW_MS)) {
    return "raised by this workflow's own run on the same record";
  }
  const windowStart = now.getTime() - RATE_WINDOW_MS;
  if (mine.filter((r) => Date.parse(r.started_at) >= windowStart).length >= MAX_RUNS_PER_RECORD) {
    return `more than ${MAX_RUNS_PER_RECORD} runs on this record in ${RATE_WINDOW_MS / 60_000} minutes`;
  }
  return null;
}

async function runOne(wf: EntityWorkflow, ev: EntityEvent, recent: RecentRun[], deps: EntityDeps): Promise<EntityRunRecord> {
  const started = deps.now();
  const attempt = 1 + Math.max(0, ...recent.filter((r) => r.event_id === ev.id && r.workflow_key === wf.key)
    .map((r) => r.attempt ?? 1));
  let calling = false;
  const record = (status: EntityRunRecord["status"], http: number | null, error: string | null): EntityRunRecord => ({
    workflow_key: wf.key, event_id: ev.id, attempt, entity_id: ev.entity_id, status, http_status: http, error,
    started_at: started.toISOString(), finished_at: deps.now().toISOString(),
  });
  const suppressed = suppression(wf, ev, recent, started);
  if (suppressed) return record("suppressed", null, suppressed);
  const ctx = triggerContext(wf, ev);
  try {
    const cond = expression(wf.condition);
    if (cond !== null) {
      const v = deps.jq.first(ctx, cond);
      if (v === false || v === null || v === undefined) return record("skipped", null, "condition is false");
    }
    if (!wf.run_as_email) return record("error", null, "no run-as user resolved");
    const body = bodyFor(wf, ev, ctx, deps.jq);
    calling = true;
    const res = await deps.call(wf.function_name, body, wf.run_as_email);
    const ok = res.status >= 200 && res.status < 300;
    const retry = (res.status === 429 || res.status >= 500) && attempt < MAX_ATTEMPTS;
    const rec = record(ok ? "ok" : retry ? "retry" : "failed", res.status, ok ? null : res.detail);
    return rec;
  } catch (e) {
    return record(calling && attempt < MAX_ATTEMPTS ? "retry" : "error", null, e instanceof Error ? e.message : String(e));
  }
}

/**
 * Run every matching workflow for `events` → (run records, ids of events that are finished). One
 * record's events run in order; up to CONCURRENCY records at a time. An event with no matching enabled
 * workflow is simply done.
 */
export async function dispatchEntityEvents(
  events: EntityEvent[], workflows: EntityWorkflow[], recent: RecentRun[], deps: EntityDeps,
): Promise<{ runs: EntityRunRecord[]; done: number[] }> {
  const byRecord = new Map<string, EntityEvent[]>();
  for (const ev of events) {
    const k = `${ev.table_schema}.${ev.table_name}:${ev.entity_id ?? `event-${ev.id}`}`;
    byRecord.set(k, [...(byRecord.get(k) ?? []), ev]);
  }
  const runs: EntityRunRecord[] = [];
  const done: number[] = [];
  const queue = [...byRecord.values()];
  const worker = async () => {
    for (let group = queue.shift(); group; group = queue.shift()) {
      for (const ev of group) {
        const matching = workflows.filter((w) => w.table_schema === ev.table_schema && w.table_name === ev.table_name
          && w.events.includes(ev.op));
        let complete = true;
        for (const wf of matching) {
          // An acknowledged workflow must not repeat after another workflow or isolate fails.
          if (recent.some((r) => r.event_id === ev.id && r.workflow_key === wf.key && r.status !== "retry")) continue;
          if (deps.shouldContinue && !deps.shouldContinue()) { complete = false; break; }
          const rec = await runOne(wf, ev, recent, deps);
          await deps.progress?.([rec], []);
          runs.push(rec);
          recent.push({ ...rec });
          if (rec.status === "retry") complete = false;
        }
        if (!complete) break; // preserve this record's order when continuing on the next tick
        await deps.progress?.([], [ev.id]);
        done.push(ev.id);
      }
    }
  };
  const results = await Promise.allSettled(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, worker));
  const failure = results.find((r): r is PromiseRejectedResult => r.status === "rejected");
  if (failure) throw failure.reason; // do not release leases while another group still has a call in flight
  return { runs, done };
}
