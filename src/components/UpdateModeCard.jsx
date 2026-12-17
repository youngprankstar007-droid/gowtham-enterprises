import { useState } from "react";
import { Timer, Power } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import {
  DEFAULT_UPDATE_MINUTES,
  MAX_UPDATE_MINUTES,
  startUpdateMode,
} from "@/lib/update-mode-fns";

const PRESETS = [5, 10, 15, 30, 60];

export default function UpdateModeCard() {
  const [minutes, setMinutes] = useState(String(DEFAULT_UPDATE_MINUTES));
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");

  const chosen = Number(minutes);
  const valid = Number.isInteger(chosen) && chosen >= 1 && chosen <= MAX_UPDATE_MINUTES;

  const onStart = async () => {
    if (!valid) {
      setError(`Choose a whole number of minutes between 1 and ${MAX_UPDATE_MINUTES}.`);
      return;
    }
    if (
      !window.confirm(
        `Freeze the app for ${chosen} ${chosen === 1 ? "minute" : "minutes"}? Everyone will see the update screen until the countdown ends.`
      )
    ) {
      return;
    }
    setStarting(true);
    setError("");
    try {
      await startUpdateMode({ data: { minutes: chosen } });
      window.location.href = "/";
    } catch (e) {
      setError(e?.message || "Could not start the update window.");
      setStarting(false);
    }
  };

  return (
    <section className="rounded-2xl border border-dashed border-border bg-secondary/40 px-4 py-4">
      <div className="flex items-start gap-3">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-card text-primary">
          <Timer className="h-4 w-4" strokeWidth={2.1} />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-display text-[13px] font-bold tracking-tight">Update mode</p>
          <p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">
            Pause every operation for the time you choose, with a countdown on everyone's screen.
            The app reopens by itself when the timer ends.
          </p>
          {error ? <p className="mt-2 text-[11px] font-semibold text-destructive">{error}</p> : null}
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2">
        <div className="flex flex-1 flex-wrap gap-1.5">
          {PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => {
                setMinutes(String(preset));
                setError("");
              }}
              className={cn(
                "h-8 rounded-lg border px-2.5 text-[11px] font-bold transition-colors",
                chosen === preset
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              )}
            >
              {preset}m
            </button>
          ))}
        </div>
        <Input
          type="number"
          inputMode="numeric"
          min={1}
          max={MAX_UPDATE_MINUTES}
          value={minutes}
          onChange={(event) => {
            setMinutes(event.target.value);
            setError("");
          }}
          className="num h-8 w-16 shrink-0 rounded-lg px-2 text-center text-[12px]"
          aria-label="Update mode minutes"
        />
      </div>

      <Button
        onClick={onStart}
        disabled={starting || !valid}
        className="mt-3 h-10 w-full rounded-xl text-[12px] font-bold"
      >
        <Power className="h-4 w-4" />
        {starting ? "Starting…" : valid ? `Start ${chosen} min update` : "Start update"}
      </Button>
    </section>
  );
}