import { cn } from "@/lib/utils";

export default function StatCard({ label, value, unit, hint, tone = "plain" }) {
  const dark = tone === "dark";
  return (
    <div
      className={cn(
        "rounded-2xl border p-4 transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_16px_34px_-26px_rgba(0,0,0,0.5)]",
        dark
          ? "border-foreground/10 bg-foreground text-background"
          : "border-border bg-card text-foreground"
      )}
    >
      <p
        className={cn(
          "text-[10px] font-bold uppercase tracking-[0.14em]",
          dark ? "text-background/55" : "text-muted-foreground"
        )}
      >
        {label}
      </p>
      <p className="mt-2 flex items-baseline gap-1">
        <span className="num text-2xl font-bold leading-none">{value}</span>
        {unit ? (
          <span
            className={cn(
              "text-[11px] font-semibold",
              dark ? "text-background/55" : "text-muted-foreground"
            )}
          >
            {unit}
          </span>
        ) : null}
      </p>
      {hint ? (
        <p
          className={cn(
            "mt-1.5 text-[11px]",
            dark ? "text-background/45" : "text-muted-foreground"
          )}
        >
          {hint}
        </p>
      ) : null}
    </div>
  );
}