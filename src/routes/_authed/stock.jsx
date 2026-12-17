import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Search, Plus, Layers, SlidersHorizontal } from "lucide-react";
import { getStock } from "@/lib/server-fns";
import PageHeader from "@/components/PageHeader";
import StatCard from "@/components/StatCard";
import ReelCard from "@/components/reels/ReelCard";
import ReelForm from "@/components/reels/ReelForm";
import EmptyState from "@/components/EmptyState";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { kg } from "@/lib/format";

export const Route = createFileRoute("/_authed/stock")({
  ssr: false,
  loader: () => getStock(),
  component: StockPage,
});

const FILTERS = [
  { key: "all", label: "All" },
  { key: "in_stock", label: "In stock" },
  { key: "processing", label: "Processing" },
  { key: "packing", label: "Packing" },
  { key: "delivered", label: "Delivered" },
];

function StockPage() {
  const data = Route.useLoaderData();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [open, setOpen] = useState(false);

  const needle = query.trim().toLowerCase();
  const reels = data.reels.filter((reel) => {
    const matchesFilter =
      filter === "all" ||
      (filter === "packing"
        ? ["packing", "packed"].includes(reel.status)
        : reel.status === filter);
    if (!matchesFilter) return false;
    if (!needle) return true;
    return [reel.reel_no, reel.company, reel.ml_category, reel.die_no, reel.size]
      .filter(Boolean)
      .some((value) => String(value).toLowerCase().includes(needle));
  });

  return (
    <div>
      <PageHeader
        eyebrow="Owner only"
        title="Full stock"
        description="Every reel in the factory with its weight, production and packing position."
        action={
          <Button onClick={() => setOpen(true)} className="h-10 rounded-xl px-4 text-[12px] font-bold">
            <Plus className="h-4 w-4" /> Add reel
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard
          label="In stock"
          value={data.stats.inStock}
          unit="reels"
          hint={kg(data.stats.inStockKg)}
          tone="dark"
        />
        <StatCard label="Processing" value={data.stats.processing} unit="reels" />
        <StatCard label="Packing" value={data.stats.packing} unit="reels" />
        <StatCard label="Delivered" value={data.stats.delivered} unit="reels" />
      </div>

      {data.purged ? (
        <p className="mt-3 rounded-xl bg-secondary px-3 py-2 text-[11px] font-medium text-muted-foreground">
          {data.purged} delivered reel{data.purged > 1 ? "s" : ""} auto-removed after 30 days and
          space freed in the database.
        </p>
      ) : null}

      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search reel no, die, ml or company"
            className="h-11 rounded-xl pl-9 text-[13px]"
          />
        </div>
        <div className="no-scrollbar -mx-1 flex gap-1.5 overflow-x-auto px-1">
          {FILTERS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilter(item.key)}
              className={cn(
                "shrink-0 rounded-full border px-3 py-2 text-[11px] font-bold transition-colors",
                filter === item.key
                  ? "border-foreground bg-foreground text-background"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 space-y-2.5">
        {reels.length ? (
          reels.map((reel) => <ReelCard key={reel.id} reel={reel} />)
        ) : (
          <EmptyState
            icon={SlidersHorizontal}
            title="No reels match this view"
            description="Change the filter or add a new reel to the stock."
          />
        )}
      </div>

      <p className="mt-4 flex items-center gap-1.5 text-[10px] text-muted-foreground">
        <Layers className="h-3 w-3" /> {data.stats.total} reels recorded · workers cannot see this
        page
      </p>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Add a reel</DialogTitle>
          </DialogHeader>
          <ReelForm
            onCreated={() => {
              setOpen(false);
              router.invalidate();
            }}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}