import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";

export default function ActionTile({ to, icon: Icon, title, subtitle, variant, className }) {
  const primary = variant === "primary";
  return (
    <Link
      to={to}
      className={cn(
        "group relative flex flex-col justify-between gap-6 rounded-2xl border p-4 transition-all duration-300 hover:-translate-y-0.5",
        primary
          ? "border-foreground bg-foreground text-background hover:shadow-[0_18px_40px_-28px_rgba(0,0,0,0.8)]"
          : "border-border bg-card hover:border-foreground/25 hover:shadow-[0_14px_30px_-24px_rgba(0,0,0,0.5)]",
        className
      )}
    >
      <span
        className={cn(
          "grid h-9 w-9 place-items-center rounded-xl transition-colors",
          primary
            ? "bg-background/10 text-background"
            : "bg-secondary text-foreground group-hover:bg-primary group-hover:text-primary-foreground"
        )}
      >
        <Icon className="h-4 w-4" strokeWidth={2.1} />
      </span>
      <span>
        <span className="flex items-center gap-1 text-[13px] font-bold tracking-tight">
          {title}
          <ArrowUpRight className="h-3.5 w-3.5 opacity-0 transition-opacity group-hover:opacity-60" />
        </span>
        <span
          className={cn(
            "mt-0.5 block text-[11px] leading-snug",
            primary ? "text-background/55" : "text-muted-foreground"
          )}
        >
          {subtitle}
        </span>
      </span>
    </Link>
  );
}