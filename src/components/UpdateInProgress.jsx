import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

const FALLBACK_MS = 15 * 60 * 1000;

export default function UpdateInProgress({
  until,
  startedAt,
  message,
  canEnd,
  onEnd,
  ending,
  onExpired,
}) {
  const [left, setLeft] = useState(() => Math.max(0, new Date(until).getTime() - Date.now()));
  const totalMs = startedAt
    ? Math.max(1000, new Date(until).getTime() - new Date(startedAt).getTime())
    : FALLBACK_MS;

  useEffect(() => {
    const tick = () => setLeft(Math.max(0, new Date(until).getTime() - Date.now()));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [until]);

  useEffect(() => {
    if (left === 0) onExpired?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left]);

  const minutes = String(Math.floor(left / 60000)).padStart(2, "0");
  const seconds = String(Math.floor((left % 60000) / 1000)).padStart(2, "0");
  const done = Math.min(100, Math.max(0, 100 - (left / totalMs) * 100));

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-background px-5 paper-grid">
      <div className="w-full max-w-sm rounded-3xl border border-border bg-card p-6 text-center shadow-[0_30px_80px_-50px_rgba(0,0,0,0.5)]">
        <img
          src="https://base44.app/api/apps/6b1fb29bc4f05926e279d6a5/files/mp/public/6b1fb29bc4f05926e279d6a5/c8d5744b1e5835addf21c941ee988ad1_gowtham-logo.png"
          alt="Gowtham Enterprises"
          className="mx-auto h-12 w-12 rounded-2xl object-cover"
        />
        <p className="mt-4 text-[10px] font-bold uppercase tracking-[0.2em] text-primary">
          Update in progress
        </p>
        <h1 className="mt-1.5 font-display text-xl font-extrabold tracking-tight">
          Factory app is paused
        </h1>

        <p className="num mt-5 text-5xl font-bold leading-none tracking-tight">
          {minutes}:{seconds}
        </p>
        <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
          until the app reopens
        </p>

        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-secondary">
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-1000 ease-linear"
            style={{ width: `${done}%` }}
          />
        </div>

        <p className="mt-4 text-[12px] leading-relaxed text-muted-foreground">
          {message || "All entries are paused while the update finishes."}
        </p>
        <p className="mt-3 flex items-center justify-center gap-1.5 text-[10px] font-semibold text-muted-foreground">
          <Loader2 className="h-3 w-3 animate-spin" /> Reopening automatically
        </p>

        {canEnd ? (
          <Button
            onClick={onEnd}
            disabled={ending}
            variant="outline"
            className="mt-5 h-10 w-full rounded-xl text-[12px] font-bold"
          >
            {ending ? "Ending…" : "End update now"}
          </Button>
        ) : null}
      </div>
    </div>
  );
}