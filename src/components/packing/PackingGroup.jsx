import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { CheckCheck, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import PackDialog from "@/components/packing/PackDialog";
import { finishPacking } from "@/lib/server-fns";
import { kg, num } from "@/lib/format";

export default function PackingGroup({ group }) {
  const { totals } = group;
  const router = useRouter();
  const finish = useServerFn(finishPacking);
  const [busy, setBusy] = useState(false);

  const progress =
    totals.reel_kg > 0
      ? Math.min(100, Math.round(((totals.packed_kg + totals.wastage_kg) / totals.reel_kg) * 100))
      : 0;
  const wastePct =
    totals.reel_kg > 0 ? Math.round((totals.wastage_kg / totals.reel_kg) * 1000) / 10 : 0;
  const open = group.reels.some((reel) => reel.status === "packing");

  async function completeAll() {
    setBusy(true);
    try {
      await finish({ data: { reel_ids: group.reels.map((reel) => reel.id) } });
      toast.success(`${group.ml} · Die ${group.die_no} packing completed`);
      router.invalidate();
    } catch (err) {
      toast.error(err?.message || "Could not complete packing.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="overflow-hidden rounded-3xl border border-border bg-card">
      <div className="border-b border-border/70 bg-secondary/40 px-4 py-3.5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="num text-lg font-extrabold leading-none">{group.ml}</h2>
            <div className="mt-1 flex items-center gap-1.5">
              <span className="num rounded-full bg-foreground px-2 py-0.5 text-[10px] font-extrabold text-background">
                Die {group.die_no}
              </span>
              <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
                {totals.reels} reel{totals.reels > 1 ? "s" : ""}
              </span>
            </div>
          </div>
          <div className="text-right">
            <p className="num text-[13px] font-bold">{kg(totals.remaining_kg)}</p>
            <p className="text-[10px] font-semibold uppercase tracking-[0.1em] text-muted-foreground">
              left to pack
            </p>
          </div>
        </div>

        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-foreground/10">
          <div
            className="h-full rounded-full bg-primary transition-[width] duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>
        <div className="mt-2 flex items-center justify-between gap-2 text-[10px] font-semibold text-muted-foreground">
          <span className="num">
            packed {kg(totals.packed_kg)} · waste {kg(totals.wastage_kg)}
          </span>
          <span className="num rounded-full bg-primary/15 px-2 py-0.5 text-[11px] font-extrabold text-primary">
            {wastePct}% waste
          </span>
          <span className="num">{num(totals.bundles)} bdl</span>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-2 border-b border-border/70 px-4 py-3">
        <Cell label="Reel" value={kg(totals.reel_kg)} />
        <Cell label="Packed" value={kg(totals.packed_kg)} />
        <Cell label="Waste" value={kg(totals.wastage_kg)} hint={`${wastePct}% of reel`} />
        <Cell label="Bundles" value={num(totals.bundles)} />
      </div>

      <div className="flex flex-wrap gap-1.5 px-4 py-3">
        {group.reels.map((reel) => (
          <span
            key={reel.id}
            className="flex items-center gap-1.5 rounded-full bg-secondary px-2.5 py-1 text-[10px] font-semibold text-muted-foreground"
          >
            <span className="num">{reel.reel_no}</span>
            <span className="num rounded-full bg-card px-2 py-0.5 text-[12px] font-extrabold text-foreground">
              Die {reel.die_no || "—"}
            </span>
            <span>{reel.remaining_kg <= 0 ? "done" : `${kg(reel.remaining_kg)} left`}</span>
          </span>
        ))}
      </div>

      <div className="flex items-center gap-2 border-t border-border/70 px-4 py-3">
        <PackDialog group={group} />
        {open ? (
          <Button
            variant="outline"
            onClick={completeAll}
            disabled={busy}
            className="h-9 rounded-lg border-border px-3 text-[11px] font-bold"
          >
            {busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <CheckCheck className="h-3.5 w-3.5" />
            )}
            Finish all
          </Button>
        ) : (
          <span className="rounded-lg bg-emerald-50 px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-[0.08em] text-emerald-700">
            Packed
          </span>
        )}
      </div>
    </section>
  );
}

function Cell({ label, value, hint }) {
  return (
    <div>
      <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
        {label}
      </p>
      <p className="num mt-0.5 text-[12px] font-semibold">{value}</p>
      {hint ? <p className="num text-[10px] font-extrabold text-foreground">{hint}</p> : null}
    </div>
  );
}