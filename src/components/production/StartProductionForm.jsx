import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useRouter } from "@tanstack/react-router";
import { toast } from "sonner";
import { Loader2, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { startProduction } from "@/lib/server-fns";

export default function StartProductionForm({ reel, onStarted }) {
  const [ml, setMl] = useState("");
  const [die, setDie] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const start = useServerFn(startProduction);
  const router = useRouter();

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await start({ data: { reel_id: reel.id, ml_category: ml, die_no: die } });
      toast.success(`${reel.reel_no} is now in production`);
      setMl("");
      setDie("");
      onStarted?.();
      router.invalidate();
    } catch (err) {
      setError(err?.message || "Could not start production.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="ml">ml category</Label>
          <Input
            id="ml"
            value={ml}
            onChange={(event) => setMl(event.target.value)}
            placeholder="50 ml"
            className="num h-11"
            required
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="die">Die no</Label>
          <Input
            id="die"
            value={die}
            onChange={(event) => setDie(event.target.value)}
            placeholder="D-118"
            className="num h-11 uppercase"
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
        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
        {busy ? "Starting" : "Start production"}
      </Button>
    </form>
  );
}