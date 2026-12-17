import { cn } from "@/lib/utils";

export default function EmptyState({ icon: Icon, title, description, className }) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-dashed border-border bg-secondary/40 px-6 py-10 text-center",
        className
      )}
    >
      {Icon ? (
        <span className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-card text-muted-foreground">
          <Icon className="h-4.5 w-4.5" strokeWidth={1.9} />
        </span>
      ) : null}
      <p className="mt-3 text-[13px] font-bold tracking-tight">{title}</p>
      {description ? (
        <p className="mx-auto mt-1 max-w-xs text-[11px] leading-relaxed text-muted-foreground">
          {description}
        </p>
      ) : null}
    </div>
  );
}