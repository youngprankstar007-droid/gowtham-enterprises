import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Loader2, PackagePlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { createReel } from "@/lib/server-fns";
import { COMPANIES, kg } from "@/lib/format";

const EMPTY = { reel_no: "", company: "WC PRIME", size: "", gsm: "", weight_kg: "" };

export default function ReelForm({ onCreated }) {
  const [form, setForm] = useState(EMPTY);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [last, setLast] = useState(null);
  const create = useServerFn(createReel);

  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value });

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await create({
        data: {
          reel_no: form.reel_no,
          company: form.company,
          size: form.size,
          gsm: Number(form.gsm) || 0,
          weight_kg: Number(form.weight_kg),
        },
      });
      setLast(result.reel);
      setForm({ ...EMPTY, company: form.company });
      toast.success(`Reel ${result.reel.reel_no} added to stock`);
      onCreated?.(result.reel);
    } catch (err) {
      setError(err?.message || "Could not add the reel.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="reel_no">Reel number</Label>
        <Input
          id="reel_no"
          value={form.reel_no}
          onChange={set("reel_no")}
          placeholder="R-1042"
          autoComplete="off"
          className="num h-11 text-[15px] font-semibold uppercase"
          required
        />
      </div>

      <div className="space-y-1.5">
        <Label>Reel company</Label>
        <Select value={form.company} onValueChange={(value) => setForm({ ...form, company: value })}>
          <SelectTrigger className="h-11">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {COMPANIES.map((company) => (
              <SelectItem key={company} value={company}>
                {company}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="size">Size</Label>
          <Input id="size" value={form.size} onChange={set("size")} placeholder="60" className="num h-11" />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="gsm">GSM</Label>
          <Input
            id="gsm"
            value={form.gsm}
            onChange={set("gsm")}
            inputMode="decimal"
            placeholder="140"
            className="num h-11"
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="weight_kg">Weight kg</Label>
          <Input
            id="weight_kg"
            value={form.weight_kg}
            onChange={set("weight_kg")}
            inputMode="decimal"
            placeholder="480"
            className="num h-11"
            required
          />
        </div>
      </div>

      {error ? (
        <p className="rounded-xl bg-destructive/10 px-3 py-2 text-[12px] font-medium text-destructive">
          {error}
        </p>
      ) : null}

      <Button type="submit" disabled={busy} className="h-11 w-full rounded-xl text-[13px] font-bold">
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <PackagePlus className="h-4 w-4" />}
        {busy ? "Adding reel" : "Add reel to stock"}
      </Button>

      {last ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-emerald-700">
            Last added
          </p>
          <p className="num mt-1 text-[13px] font-bold text-emerald-900">
            {last.reel_no} · {kg(last.weight_kg)} · {last.company}
          </p>
        </div>
      ) : null}
    </form>
  );
}