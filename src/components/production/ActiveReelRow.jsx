import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { CheckCircle2, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import StatusPill from "@/components/StatusPill";
import { completeProduction } from "@/lib/server-fns";
import { kg, shortDate } from "@/lib/format";

export default function ActiveReelRow({ reel }) {
  const [busy, setBusy] = useState(false);
  const complete = useServerFn(completeProduction);
  const router = useRouter();

  async function finish() {
    setBusy(true);
    try {
      await complete({ data: { reel_id: reel.id } });
      toast.success(`${reel.reel_no} completed, moved to packing`);
      router.invalidate();
    } catch (err) {
      toast.error(err?.message || "Could not complete the reel.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="num text-[14px] font-bold">{reel.reel_no}</span>
            <StatusPill status={reel.status} />
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {reel.company} · {kg(reel.weight_kg)} · started {shortDate(reel.production_started_at)}
          </p>
        </div>
        <div className="text-right">
          <p className="num text-[13px] font-bold">{reel.ml_category || "—"}</p>
          <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
            die {reel.die_no || "—"}
          </p>
        </div>
      </div>

      <Button
        onClick={finish}
        disabled={busy}
        variant="outline"
        className="mt-3 h-10 w-full rounded-xl border-border text-[12px] font-bold"
      >
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}
        Mark production completed
      </Button>
    </div>
  );
}