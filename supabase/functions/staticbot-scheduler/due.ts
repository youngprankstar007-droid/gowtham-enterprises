// Which schedules are due at a tick. Pure — no I/O — so it is unit-tested on fixed clocks
// (due_test.ts). Staticbot owns no cron parsing or timezone code: croner evaluates the Base44 cron
// expression in the schedule's own IANA timezone, DST included ("jobs scheduled during DST gaps are
// skipped; jobs in DST overlaps run once at first occurrence" — croner README).
import { Cron } from "jsr:@hexagon/croner@10.0.1";

export interface Schedule {
  key: string;
  kind: "cron" | "interval" | "once";
  cron_expression: string | null;
  timezone: string | null;
  interval_minutes: number | null;
  run_at: string | null;
  ends_on: string | null;
  max_runs: number | null;
  runs_started: number;
  function_name: string;
  args: Record<string, unknown> | null;
  run_as_email: string | null;
}

export interface Evaluation {
  key: string;
  due: boolean;
  /** Set when the schedule cannot be evaluated (bad expression or timezone) — recorded, never thrown. */
  error?: string;
}

/** The tick's minute (pg_cron fires on minute boundaries; the SQL sends its own now()). */
export function tickMinute(tick: Date): Date {
  return new Date(Math.floor(tick.getTime() / 60_000) * 60_000);
}

export function evaluate(s: Schedule, tick: Date): Evaluation {
  const minute = tickMinute(tick);
  if (s.ends_on && minute.getTime() > Date.parse(s.ends_on)) return { key: s.key, due: false };
  if (s.max_runs != null && s.runs_started >= s.max_runs) return { key: s.key, due: false };
  try {
    switch (s.kind) {
      case "cron": {
        if (!s.cron_expression) return { key: s.key, due: false, error: "no cron expression" };
        const cron = new Cron(s.cron_expression, { timezone: s.timezone || "UTC", paused: true });
        return { key: s.key, due: cron.match(minute) };
      }
      case "interval": {
        const n = s.interval_minutes ?? 0;
        if (!Number.isInteger(n) || n <= 0) return { key: s.key, due: false, error: `bad interval ${n}` };
        return { key: s.key, due: (minute.getTime() / 60_000) % n === 0 };
      }
      case "once": {
        if (!s.run_at) return { key: s.key, due: false, error: "no run_at" };
        return { key: s.key, due: tickMinute(new Date(s.run_at)).getTime() === minute.getTime() };
      }
      default:
        return { key: s.key, due: false, error: `unknown kind ${String((s as Schedule).kind)}` };
    }
  } catch (e) {
    return { key: s.key, due: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** Constant-time string comparison for the caller key. */
export function sameSecret(a: string | null, b: string | null): boolean {
  if (!a || !b) return false;
  const x = new TextEncoder().encode(a);
  const y = new TextEncoder().encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}
