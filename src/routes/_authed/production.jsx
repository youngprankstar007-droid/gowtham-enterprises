import { createFileRoute, Link } from "@tanstack/react-router";
import { Factory, ArrowRight, PackageCheck } from "lucide-react";
import { getProductionBoard } from "@/lib/server-fns";
import PageHeader from "@/components/PageHeader";
import ReelLookup from "@/components/production/ReelLookup";
import ActiveReelRow from "@/components/production/ActiveReelRow";
import EmptyState from "@/components/EmptyState";
import { kg } from "@/lib/format";

export const Route = createFileRoute("/_authed/production")({
  ssr: false,
  loader: () => getProductionBoard(),
  component: ProductionPage,
});

function ProductionPage() {
  const { active, ready } = Route.useLoaderData();

  return (
    <div>
      <PageHeader
        eyebrow="Production floor"
        title="Production"
        description="Type the reel number, add the ml category and die number, then complete the reel when it is done."
      />

      <ReelLookup />

      <section className="mt-6">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-sm font-bold tracking-tight">On the machine</h2>
          <span className="num text-[11px] font-semibold text-muted-foreground">
            {active.length}
          </span>
        </div>
        <div className="space-y-2.5">
          {active.length ? (
            active.map((reel) => <ActiveReelRow key={reel.id} reel={reel} />)
          ) : (
            <EmptyState
              icon={Factory}
              title="Nothing in production"
              description="Fetch a reel above to start production on the machine."
            />
          )}
        </div>
      </section>

      {ready.length ? (
        <section className="mt-6">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-display text-sm font-bold tracking-tight">Ready for packing</h2>
            <Link
              to="/packing"
              className="flex items-center gap-1 text-[11px] font-bold text-primary"
            >
              Packing <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
          <div className="space-y-2">
            {ready.slice(0, 6).map((reel) => (
              <Link
                key={reel.id}
                to="/packing"
                className="flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 transition-colors hover:border-foreground/25"
              >
                <PackageCheck className="h-4 w-4 text-emerald-600" />
                <div className="min-w-0 flex-1">
                  <p className="num text-[13px] font-bold">{reel.reel_no}</p>
                  <p className="truncate text-[11px] text-muted-foreground">
                    {reel.ml_category || "no ml"} · die {reel.die_no || "—"}
                  </p>
                </div>
                <span className="num text-[11px] font-semibold text-muted-foreground">
                  {kg(reel.remaining_kg)} left
                </span>
              </Link>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}