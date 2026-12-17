import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Truck, Clock, FileSpreadsheet, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getDeliveryBoard } from "@/lib/server-fns";
import PageHeader from "@/components/PageHeader";
import StatCard from "@/components/StatCard";
import DeliveryCard from "@/components/delivery/DeliveryCard";
import EmptyState from "@/components/EmptyState";
import { kg, num } from "@/lib/format";

export const Route = createFileRoute("/_authed/delivery")({
  ssr: false,
  loader: () => getDeliveryBoard(),
  component: DeliveryPage,
});

function DeliveryPage() {
  const { pending, delivered, pendingReels, deliveredReels, totals, purged, sheet_url } =
    Route.useLoaderData();
  const [openingSheet, setOpeningSheet] = useState(false);

  // The sheet opens in a new tab, so the loader stays until that tab is left.
  useEffect(() => {
    if (!openingSheet) return;
    const stop = () => setOpeningSheet(false);
    window.addEventListener("focus", stop);
    const timer = setTimeout(stop, 4000);
    return () => {
      window.removeEventListener("focus", stop);
      clearTimeout(timer);
    };
  }, [openingSheet]);

  return (
    <div>
      <PageHeader
        eyebrow="Owner only"
        title="Delivery"
        description="Reels of the same ml size and die number are merged into one group. Record the bundles and kg that left the factory once, then mark the group delivered."
        action={
          sheet_url ? (
            <Button
              asChild
              variant="outline"
              className="h-9 shrink-0 rounded-lg px-3 text-[11px] font-bold"
            >
              <a
                href={sheet_url}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => setOpeningSheet(true)}
                className={openingSheet ? "pointer-events-none opacity-70" : undefined}
                aria-busy={openingSheet}
              >
                {openingSheet ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                )}
                {openingSheet ? "Opening sheet…" : "Deliveries sheet"}
              </a>
            </Button>
          ) : null
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <StatCard
          label="Not delivered"
          value={num(totals.remaining_bundles)}
          unit="bdl"
          hint={kg(totals.remaining_kg)}
          tone="dark"
        />
        <StatCard label="Packed bundles" value={num(totals.packed_bundles)} unit="bdl" hint={kg(totals.packed_kg)} />
        <StatCard label="Delivered bundles" value={num(totals.delivered_bundles)} unit="bdl" hint={kg(totals.delivered_kg)} />
        <StatCard label="Reels open" value={pendingReels} unit="reels" hint={`${deliveredReels} delivered`} />
      </div>

      {purged ? (
        <p className="mt-3 rounded-xl bg-secondary px-3 py-2 text-[11px] font-medium text-muted-foreground">
          {purged} delivered reel{purged > 1 ? "s" : ""} auto-deleted after 30 days and database
          space freed.
        </p>
      ) : null}

      <section className="mt-6">
        <h2 className="mb-3 font-display text-sm font-bold tracking-tight">Ready to deliver</h2>
        <div className="space-y-2.5">
          {pending.length ? (
            pending.map((group) => (
              <DeliveryCard key={`${group.ml}-${group.die_no}`} group={group} />
            ))
          ) : (
            <EmptyState
              icon={Truck}
              title="Nothing waiting for delivery"
              description="Reels show up here once packing has started."
            />
          )}
        </div>
      </section>

      {delivered.length ? (
        <section className="mt-6">
          <div className="mb-3 flex items-center gap-2">
            <h2 className="font-display text-sm font-bold tracking-tight">Delivered</h2>
            <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
              <Clock className="h-3 w-3" /> auto delete in 30 days
            </span>
          </div>
          <div className="space-y-2.5">
            {delivered.map((group) => (
              <DeliveryCard key={`${group.ml}-${group.die_no}`} group={group} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}