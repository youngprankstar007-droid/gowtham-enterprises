import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { Search, Loader2, CheckCircle2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import StatusPill from "@/components/StatusPill";
import StartProductionForm from "@/components/production/StartProductionForm";
import { lookupReel, completeProduction } from "@/lib/server-fns";
import { kg } from "@/lib/format";

export default function ReelLookup() {
  const [reelNo, setReelNo] = useState("");
  const [reel, setReel] = useState(null);
  const [searched, setSearched] = useState(false);
  const [busy, setBusy] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const find = useServerFn(lookupReel);
  const complete = useServerFn(completeProduction);
  const router = useRouter();

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    try {
      const result = await find({ data: { reel_no: reelNo } });
      setReel(result.reel);
      setSearched(true);
    } catch (err) {
      toast.error(err?.message || "Could not find the reel.");
    } finally {
      setBusy(false);
    }
  }

  async function finish() {
    setFinishing(true);
    try {
      await complete({ data: { reel_id: reel.id } });
      toast.success(`${reel.reel_no} completed, moved to packing`);
      setReel({ ...reel, status: "packing" });
      router.invalidate();
    } catch (err) {
      toast.error(err?.message || "Could not complete the reel.");
    } finally {
      setFinishing(false);
    }
  }

  return (
    <div className="rounded-3xl border border-border bg-card p-5">
      <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
        Reel lookup
      </p>
      <form onSubmit={submit} className="mt-2.5 flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={reelNo}
            onChange={(event) => setReelNo(event.target.value)}
            placeholder="Type the reel number"
            className="num h-12 rounded-xl pl-9 text-[15px] font-bold uppercase"
            autoComplete="off"
          />
        </div>
        <Button
          type="submit"
          disabled={busy}
          className="h-12 rounded-xl px-5 text-[13px] font-bold"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Fetch"}
        </Button>
      </form>

      {searched && !reel ? (
        <div className="mt-4 flex items-start gap-2 rounded-2xl bg-destructive/10 px-4 py-3">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-destructive" />
          <p className="text-[12px] font-medium text-destructive">
            No reel found with this number. Check the number or add the reel in intake.
          </p>
        </div>
      ) : null}

      {reel ? (
        <div className="mt-4 rounded-2xl border border-border bg-secondary/40 p-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="num text-[15px] font-bold">{reel.reel_no}</span>
                <StatusPill status={reel.status} />
              </div>
              <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
                {reel.company}
              </p>
            </div>
            <p className="num text-[14px] font-bold">{kg(reel.weight_kg)}</p>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2 border-t border-border/70 pt-3 text-[11px]">
            <Meta label="Size" value={reel.size || "—"} />
            <Meta label="GSM" value={reel.gsm || "—"} />
            <Meta label="Remaining" value={kg(reel.remaining_kg)} />
          </div>

          {reel.ml_category || reel.die_no ? (
            <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border/70 pt-3 text-[11px]">
              <Meta label="ml category" value={reel.ml_category || "—"} />
              <Meta label="Die no" value={reel.die_no || "—"} />
            </div>
          ) : null}

          {reel.status === "in_stock" ? (
            <div className="mt-4 border-t border-border/70 pt-4">
              <p className="mb-2.5 text-[11px] font-semibold text-muted-foreground">
                Enter the ml category and die number to start production.
              </p>
              <StartProductionForm
                reel={reel}
                onStarted={() => {
                  setReel(null);
                  setSearched(false);
                  setReelNo("");
                }}
              />
            </div>
          ) : null}

          {reel.status === "processing" ? (
            <Button
              onClick={finish}
              disabled={finishing}
              className="mt-4 h-11 w-full rounded-xl text-[13px] font-bold"
            >
              {finishing ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              Mark production completed
            </Button>
          ) : null}

          {["packing", "packed"].includes(reel.status) ? (
            <p className="mt-4 rounded-xl bg-sky-50 px-3 py-2 text-[11px] font-medium text-sky-800">
              Production is completed. This reel is waiting in the packing page.
            </p>
          ) : null}

          {reel.status === "delivered" ? (
            <p className="mt-4 rounded-xl bg-secondary px-3 py-2 text-[11px] font-medium text-muted-foreground">
              This reel is already delivered and will be removed from the server soon.
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function Meta({ label, value }) {
  return (
    <div>
      <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
        {label}
      </p>
      <p className="num mt-0.5 text-[12px] font-semibold">{value}</p>
    </div>
  );
}