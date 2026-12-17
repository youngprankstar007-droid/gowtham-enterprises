import { cn } from "@/lib/utils";

const MAP = {
  in_stock: { label: "In stock", className: "bg-secondary text-secondary-foreground ring-border" },
  processing: { label: "Processing", className: "bg-amber-100 text-amber-800 ring-amber-200" },
  packing: { label: "Packing", className: "bg-sky-50 text-sky-700 ring-sky-200" },
  packed: { label: "Packed", className: "bg-emerald-50 text-emerald-700 ring-emerald-200" },
  delivered: { label: "Delivered", className: "bg-slate-100 text-slate-600 ring-slate-200" },
};

export default function StatusPill({ status, className }) {
  const item = MAP[status] || MAP.in_stock;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.1em] ring-1 ring-inset",
        item.className,
        className
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />
      {item.label}
    </span>
  );
}