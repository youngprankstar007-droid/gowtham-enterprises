import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { Loader2, PackageCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import CountdownPill from "@/components/CountdownPill";
import DeliveryDialog from "@/components/delivery/DeliveryDialog";
import { markDelivered } from "@/lib/server-fns";
import { kg, num } from "@/lib/format";

export default function DeliveryCard({ group }) {
  const { totals } = group;
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const mark = useServerFn(markDelivered);
  const router = useRouter();
  const delivered = group.reels.every((reel) => reel.status === "delivered");
  const parties = [...new Set(group.reels.map((reel) => reel.party_name).filter(Boolean))];

  async function confirm() {
    setBusy(true);
    try {
      await mark({ data: { reel_ids: group.reels.map((reel) => reel.id) } });
      toast.success(`${group.ml} · die ${group.die_no} marked delivered · permanent ledger saved`);
      setConfirming(false);
      router.invalidate();
    } catch (err) {
      toast.error(err?.message || "Could not mark the reels delivered.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="num text-[14px] font-bold">{group.ml}</span>
            <span className="rounded-full bg-secondary px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.08em] text-muted-foreground">
              Die {group.die_no}
            </span>
            {delivered ? (
              <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[0.08em] text-emerald-700">
                Delivered
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {totals.reels} reel{totals.reels > 1 ? "s" : ""} merged
          </p>
        </div>
        <div className="text-right">
          <p className="num text-[13px] font-bold">{num(totals.packed_bundles)} bdl</p>
          <p className="text-[10px] text-muted-foreground">{kg(totals.packed_kg)} packed</p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 border-t border-border/70 pt-3">
        <Cell label="Delivered" value={`${num(totals.delivered_bundles)} bdl`} hint={kg(totals.delivered_kg)} />
        <Cell
          label="Not delivered"
          value={`${num(totals.remaining_bundles)} bdl`}
          hint={kg(totals.remaining_kg)}
          tone={totals.remaining_bundles <= 0 ? "good" : undefined}
        />
        <Cell label="Reels" value={num(totals.reels)} hint="" />
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {group.reels.map((reel) => (
          <span
            key={reel.id}
            className="rounded-full bg-secondary px-2.5 py-1 text-[10px] font-semibold text-muted-foreground"
          >
            <span className="num">{reel.reel_no}</span> ·{" "}
            {reel.status === "delivered"
              ? "delivered"
              : `${kg((Number(reel.packed_kg) || 0) - (Number(reel.delivered_kg) || 0))} left`}
          </span>
        ))}
      </div>

      {parties.length ? (
        <p className="mt-1 text-[10px] font-semibold text-muted-foreground">
          Party: <span className="text-foreground">{parties.join(", ")}</span>
        </p>
      ) : null}

      <div className="mt-3 border-t border-border/70 pt-3">
        {delivered ? (
          <CountdownPill purgeAt={totals.purge_at} />
        ) : confirming ? (
          <div className="space-y-2">
            <p className="text-[11px] leading-relaxed text-muted-foreground">
              The remaining {num(totals.remaining_bundles)} bundles and {kg(totals.remaining_kg)}{" "}
              will be recorded as delivered. These reels then stay visible for 30 days and are
              deleted from the database.
            </p>
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => setConfirming(false)}
                className="h-9 flex-1 rounded-lg border-border text-[11px] font-bold"
              >
                Cancel
              </Button>
              <Button
                onClick={confirm}
                disabled={busy}
                className="h-9 flex-1 rounded-lg text-[11px] font-bold"
              >
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Yes, delivered
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-2">
            <DeliveryDialog group={group} />
            <Button
              onClick={() => setConfirming(true)}
              className="h-9 rounded-lg px-3 text-[11px] font-bold"
            >
              <PackageCheck className="h-3.5 w-3.5" />
              Mark delivered
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}

function Cell({ label, value, hint, tone }) {
  return (
    <div>
      <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
        {label}
      </p>
      <p
        className={
          tone === "good"
            ? "num mt-0.5 text-[12px] font-semibold text-emerald-600"
            : "num mt-0.5 text-[12px] font-semibold"
        }
      >
        {value}
      </p>
      {hint ? <p className="num text-[10px] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}