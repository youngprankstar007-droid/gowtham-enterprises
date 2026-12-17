import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { Loader2, Plus, Trash2, Boxes } from "lucide-react";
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
import { addGroupPackingEntry } from "@/lib/server-fns";
import { kg, num } from "@/lib/format";

const round = (value) => Math.round(value * 100) / 100;

export default function PackDialog({ group }) {
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState([{ weight_kg: "", bundles: "" }]);
  const [wastage, setWastage] = useState([{ kg: "" }]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = useServerFn(addGroupPackingEntry);
  const router = useRouter();

  const valid = lines.filter((line) => Number(line.weight_kg) > 0 && Number(line.bundles) > 0);
  const net = round(valid.reduce((sum, l) => sum + Number(l.weight_kg) * Number(l.bundles), 0));
  const bundles = valid.reduce((sum, l) => sum + Number(l.bundles), 0);
  const waste = round(wastage.reduce((sum, w) => sum + (Number(w.kg) || 0), 0));
  const left = round((Number(group.totals.remaining_kg) || 0) - net - waste);
  const entries = group.reels.flatMap((reel) => reel.entries || []);

  const setLine = (index, key, value) =>
    setLines(lines.map((line, i) => (i === index ? { ...line, [key]: value } : line)));
  const setWaste = (index, value) =>
    setWastage(wastage.map((row, i) => (i === index ? { kg: value } : row)));

  async function submit() {
    if (!valid.length) {
      setError("Add at least one weight line with bundles.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await save({
        data: {
          reel_ids: group.reels.map((reel) => reel.id),
          lines: valid.map((line) => ({
            weight_kg: Number(line.weight_kg),
            bundles: Number(line.bundles),
          })),
          wastage_kg: waste,
          note,
        },
      });
      toast.success(
        result.left <= 0.001
          ? `${group.ml} · Die ${group.die_no} fully packed`
          : `Packed ${kg(net)} · ${kg(result.left)} left`
      );
      setLines([{ weight_kg: "", bundles: "" }]);
      setWastage([{ kg: "" }]);
      setNote("");
      setOpen(false);
      router.invalidate();
    } catch (err) {
      setError(err?.message || "Could not save the packing entry.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="h-9 rounded-lg px-3 text-[11px] font-bold">
          <Boxes className="h-3.5 w-3.5" /> Pack {group.ml}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="num">
            Pack {group.ml} · Die {group.die_no}
          </DialogTitle>
          <DialogDescription>
            {group.totals.reels} reel{group.totals.reels > 1 ? "s" : ""} in this group ·{" "}
            {kg(group.totals.reel_kg)} total · {kg(group.totals.remaining_kg)} left to pack
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div>
            <Label className="text-[11px] uppercase tracking-[0.1em]">Bundle weights</Label>
            <div className="mt-2 space-y-2">
              {lines.map((line, index) => (
                <div key={index} className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Input
                      value={line.weight_kg}
                      onChange={(event) => setLine(index, "weight_kg", event.target.value)}
                      inputMode="decimal"
                      placeholder="50"
                      className="num h-11 pr-8 text-[14px] font-semibold"
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-muted-foreground">
                      KG
                    </span>
                  </div>
                  <span className="text-[13px] font-bold text-muted-foreground">×</span>
                  <div className="relative flex-1">
                    <Input
                      value={line.bundles}
                      onChange={(event) => setLine(index, "bundles", event.target.value)}
                      inputMode="numeric"
                      placeholder="2"
                      className="num h-11 pr-12 text-[14px] font-semibold"
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-muted-foreground">
                      BDL
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setLines(lines.filter((_, i) => i !== index))}
                    disabled={lines.length === 1}
                    className="h-9 w-9 shrink-0 text-muted-foreground"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setLines([...lines, { weight_kg: "", bundles: "" }])}
              className="mt-1.5 h-8 px-2 text-[11px] font-bold text-primary"
            >
              <Plus className="h-3.5 w-3.5" /> Add weight line
            </Button>
          </div>

          <div>
            <Label className="text-[11px] uppercase tracking-[0.1em]">Wastage</Label>
            <div className="mt-2 space-y-2">
              {wastage.map((row, index) => (
                <div key={index} className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <Input
                      value={row.kg}
                      onChange={(event) => setWaste(index, event.target.value)}
                      inputMode="decimal"
                      placeholder="2"
                      className="num h-11 pr-8 text-[14px] font-semibold"
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-[10px] font-bold text-muted-foreground">
                      KG
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setWastage(wastage.filter((_, i) => i !== index))}
                    disabled={wastage.length === 1}
                    className="h-9 w-9 shrink-0 text-muted-foreground"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setWastage([...wastage, { kg: "" }])}
              className="mt-1.5 h-8 px-2 text-[11px] font-bold text-primary"
            >
              <Plus className="h-3.5 w-3.5" /> Add wastage
            </Button>
          </div>

          <Input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Note (optional)"
            className="h-11 text-[13px]"
          />

          <div className="rounded-2xl bg-secondary/70 px-4 py-3">
            <div className="flex items-center justify-between text-[12px]">
              <span className="font-semibold text-muted-foreground">Net packed</span>
              <span className="num font-bold">{kg(net)}</span>
            </div>
            <div className="mt-1 flex items-center justify-between text-[12px]">
              <span className="font-semibold text-muted-foreground">Bundles</span>
              <span className="num font-bold">{num(bundles)}</span>
            </div>
            <div className="mt-1 flex items-center justify-between text-[12px]">
              <span className="font-semibold text-muted-foreground">Wastage</span>
              <span className="num font-bold">{kg(waste)}</span>
            </div>
            <div className="mt-2 flex items-center justify-between border-t border-border pt-2 text-[12px]">
              <span className="font-bold">
                {left < 0 ? "Over by" : left === 0 ? "Balanced" : "Left to pack"}
              </span>
              <span
                className={
                  left < 0
                    ? "num font-bold text-destructive"
                    : left === 0
                      ? "num font-bold text-emerald-600"
                      : "num font-bold"
                }
              >
                {left === 0 ? "0 kg" : kg(Math.abs(left))}
              </span>
            </div>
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
            {busy ? "Saving" : "Save packing"}
          </Button>

          {entries.length ? (
            <div>
              <Label className="text-[11px] uppercase tracking-[0.1em]">Packed so far</Label>
              <div className="mt-2 space-y-1.5">
                {entries.slice(0, 6).map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between rounded-lg bg-secondary/50 px-3 py-2 text-[11px]"
                  >
                    <span className="num font-semibold">
                      {num(entry.bundles)} bdl · {entry.reel_no}
                    </span>
                    <span className="num font-bold">{kg(entry.net_kg)}</span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}