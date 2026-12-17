import { createFileRoute, Link } from "@tanstack/react-router";
import {
  PackagePlus,
  Factory,
  Boxes,
  Truck,
  LayoutGrid,
  Scale,
  ArrowRight,
  PackageCheck,
} from "lucide-react";
import { getHomeStats } from "@/lib/server-fns";
import StatCard from "@/components/StatCard";
import ActionTile from "@/components/ActionTile";
import StatusPill from "@/components/StatusPill";
import EmptyState from "@/components/EmptyState";
import UpdateModeCard from "@/components/UpdateModeCard";
import { isOwnerEmail } from "@/lib/update-mode-fns";
import { useAuth } from "@/lib/AuthContext";
import { kg } from "@/lib/format";

export const Route = createFileRoute("/_authed/")({
  ssr: false,
  loader: () => getHomeStats(),
  component: HomePage,
});

function HomePage() {
  const data = Route.useLoaderData();
  const { user } = useAuth();
  const isAdmin = data.admin;
  const isOwner = isOwnerEmail(user?.email);
  const stats = data.stats;

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-muted-foreground">
            {isAdmin ? "Owner view" : "Floor view"}
          </p>
          <h1 className="mt-1.5 font-display text-2xl font-extrabold tracking-tight">
            {isAdmin ? "Factory at a glance" : "Today on the floor"}
          </h1>
        </div>
        <span className="num hidden text-[11px] font-semibold text-muted-foreground sm:block">
          {new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short" })}
        </span>
      </div>

      <section className="animate-fade-up stagger-1 relative overflow-hidden rounded-3xl bg-foreground px-5 py-5 text-background">
        <div className="paper-grid pointer-events-none absolute inset-0 opacity-[0.14]" />
        <div className="relative">
          <div className="flex items-start justify-between">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-background/55">
                {isAdmin ? "Reels in stock" : "Reels in production"}
              </p>
              <p className="num mt-2 text-4xl font-bold leading-none">
                {isAdmin ? stats.inStock : stats.processing}
              </p>
              <p className="mt-1.5 text-[12px] text-background/60">
                {isAdmin
                  ? `${kg(stats.inStockKg)} available in the store`
                  : "reels running on the machine right now"}
              </p>
            </div>
            <span className="grid h-10 w-10 place-items-center rounded-full bg-background/10">
              <Scale className="h-4 w-4" strokeWidth={2} />
            </span>
          </div>

          <div className="mt-5 grid grid-cols-3 divide-x divide-background/10 border-t border-background/10 pt-4">
            <HeroStat label="Processing" value={stats.processing} />
            <HeroStat label="Packing" value={stats.packing} />
            {isAdmin ? (
              <HeroStat label="Delivered" value={stats.delivered} />
            ) : (
              <HeroStat label="Added today" value={stats.mineToday} />
            )}
          </div>
        </div>
      </section>

      {isAdmin ? (
        <div className="animate-fade-up stagger-2 grid grid-cols-2 gap-3">
          <StatCard label="Not delivered" value={kg(stats.undeliveredKg)} hint="packed, still in factory" />
          <StatCard label="Delivered reels" value={stats.delivered} unit="reels" hint="auto delete in 30 days" />
        </div>
      ) : null}

      {data.purged ? (
        <p className="rounded-xl bg-secondary px-3 py-2 text-[11px] font-medium text-muted-foreground">
          {data.purged} delivered reel{data.purged > 1 ? "s" : ""} auto-removed after 30 days.
        </p>
      ) : null}

      <section className="animate-fade-up stagger-3 grid grid-cols-2 gap-3">
        {isAdmin ? (
          <>
            <ActionTile to="/stock" icon={LayoutGrid} title="Full stock" subtitle="Every reel, weight and status" />
            <ActionTile to="/intake" icon={PackagePlus} title="Add reel" subtitle="New reel into the store" />
            <ActionTile to="/production" icon={Factory} title="Production" subtitle="Start a reel with die number" />
            <ActionTile to="/packing" icon={Boxes} title="Packing" subtitle="Bundle weights by ml size" />
            <ActionTile
              to="/delivery"
              icon={Truck}
              title="Delivery"
              subtitle="Dispatch and 30 day cleanup"
              variant="primary"
              className="col-span-2"
            />
          </>
        ) : (
          <>
            <ActionTile
              to="/intake"
              icon={PackagePlus}
              title="Add reel"
              subtitle="New reel into the store"
              variant="primary"
              className="col-span-2"
            />
            <ActionTile to="/production" icon={Factory} title="Production" subtitle="Enter reel no and die no" />
            <ActionTile to="/packing" icon={Boxes} title="Packing" subtitle="Pack reels by ml size" />
          </>
        )}
      </section>

      <section className="animate-fade-up stagger-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-display text-sm font-bold tracking-tight">Live on the floor</h2>
          <Link to="/production" className="flex items-center gap-1 text-[11px] font-bold text-primary">
            Production <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
        <div className="space-y-2">
          {data.live.length ? (
            data.live.map((reel) => (
              <Link
                key={reel.id}
                to={reel.status === "processing" ? "/production" : "/packing"}
                className="flex items-center gap-3 rounded-2xl border border-border bg-card px-4 py-3 transition-all duration-300 hover:-translate-y-0.5 hover:border-foreground/25 hover:shadow-[0_14px_30px_-24px_rgba(0,0,0,0.45)]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="num text-[13px] font-bold">{reel.reel_no}</span>
                    <StatusPill status={reel.status} />
                  </div>
                  <p className="mt-1 truncate text-[11px] text-muted-foreground">
                    {reel.company} · {reel.ml_category || "no ml"} · die {reel.die_no || "—"}
                  </p>
                </div>
                <div className="text-right">
                  <p className="num text-[13px] font-semibold">{kg(reel.weight_kg)}</p>
                  <p className="text-[10px] text-muted-foreground">{kg(reel.remaining_kg)} left</p>
                </div>
              </Link>
            ))
          ) : (
            <EmptyState
              icon={PackageCheck}
              title="Nothing running right now"
              description="Start a reel from production and it will show up here."
            />
          )}
        </div>
      </section>

      {isOwner ? <UpdateModeCard /> : null}

      {!isAdmin ? (
        <p className="rounded-2xl border border-dashed border-border bg-secondary/50 px-4 py-3 text-[11px] leading-relaxed text-muted-foreground">
          Full stock figures are visible to the owner only. You can add reels, start production and
          pack.
        </p>
      ) : null}
    </div>
  );
}

function HeroStat({ label, value }) {
  return (
    <div className="px-1 first:pl-0 last:pr-0">
      <p className="num text-lg font-bold leading-none">{value}</p>
      <p className="mt-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-background/50">
        {label}
      </p>
    </div>
  );
}