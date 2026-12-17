import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { Loader2, Truck } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { recordDelivery } from "@/lib/server-fns";
import { kg, num } from "@/lib/format";

export default function DeliveryDialog({ group }) {
  const leftBundles = group.totals.remaining_bundles;
  const leftKg = group.totals.remaining_kg;
  const [open, setOpen] = useState(false);
  const [bundles, setBundles] = useState(String(leftBundles));
  const [weight, setWeight] = useState(String(leftKg));
  const [party, setParty] = useState(group.reels.find((reel) => reel.party_name)?.party_name || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = useServerFn(recordDelivery);
  const router = useRouter();

  async function submit() {
    setBusy(true);
    setError("");
    try {
      await save({
        data: {
          reel_ids: group.reels.map((reel) => reel.id),
          bundles: Number(bundles) || 0,
          weight_kg: Number(weight) || 0,
          party_name: party.trim(),
        },
      });
      toast.success(`Delivery saved for ${group.ml} · die ${group.die_no}`);
      setOpen(false);
      router.invalidate();
    } catch (err) {
      setError(err?.message || "Could not save the delivery.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" className="h-9 rounded-lg border-border px-3 text-[11px] font-bold">
          <Truck className="h-3.5 w-3.5" /> Record delivery
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="num">
            Deliver {group.ml} · die {group.die_no}
          </DialogTitle>
          <DialogDescription>
            {num(leftBundles)} bundles and {kg(leftKg)} are packed but not delivered across{" "}
            {group.totals.reels} reel{group.totals.reels > 1 ? "s" : ""}.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="bundles">Bundles delivered</Label>
            <Input
              id="bundles"
              value={bundles}
              onChange={(event) => setBundles(event.target.value)}
              inputMode="numeric"
              className="num h-11 text-[15px] font-semibold"
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="weight">Weight delivered (kg)</Label>
            <Input
              id="weight"
              value={weight}
              onChange={(event) => setWeight(event.target.value)}
              inputMode="decimal"
              className="num h-11 text-[15px] font-semibold"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="party">Party name</Label>
            <Input
              id="party"
              value={party}
              onChange={(event) => setParty(event.target.value)}
              placeholder="Who bought this stock"
              className="h-11 text-[15px] font-semibold"
            />
            <p className="text-[10px] leading-relaxed text-muted-foreground">
              Note: enter the party who bought this stock from the company. It is saved with the
              delivery and shown on the card.
            </p>
          </div>

          {error ? (
            <p className="rounded-xl bg-destructive/10 px-3 py-2 text-[12px] font-medium text-destructive">
              {error}
            </p>
          ) : null}

          <Button
            onClick={submit}
            disabled={busy}
            className="h-11 w-full rounded-xl text-[13px] font-bold"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {busy ? "Saving" : "Save delivery"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}