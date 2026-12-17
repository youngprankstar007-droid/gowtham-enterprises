import { Link, useLocation, useRouterState } from "@tanstack/react-router";
import {
  Home as HomeIcon,
  PackagePlus,
  Factory,
  Boxes,
  Truck,
  LayoutGrid,
  LogOut,
} from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import ThemeToggle from "@/components/ThemeToggle";
import UpdateGuard from "@/components/UpdateGuard";
import UpdateModeCard from "@/components/UpdateModeCard";
import { isOwnerEmail } from "@/lib/update-mode-fns";
import { cn } from "@/lib/utils";

const ICONS = {
  home: HomeIcon,
  intake: PackagePlus,
  stock: LayoutGrid,
  production: Factory,
  packing: Boxes,
  delivery: Truck,
};

export default function AppShell({ children }) {
  const { user, logout } = useAuth();
  const { pathname } = useLocation();
  const isAdmin = user?.role === "admin";
  const canManageUpdates = isOwnerEmail(user?.email);
  const navigating = useRouterState({ select: (state) => state.isLoading });

  const nav = [
    { to: "/", label: "Home", icon: "home" },
    isAdmin
      ? { to: "/stock", label: "Stock", icon: "stock" }
      : { to: "/intake", label: "Intake", icon: "intake" },
    { to: "/production", label: "Production", icon: "production" },
    { to: "/packing", label: "Packing", icon: "packing" },
    ...(isAdmin ? [{ to: "/delivery", label: "Delivery", icon: "delivery" }] : []),
  ];

  const isActive = (to) => (to === "/" ? pathname === "/" : pathname.startsWith(to));

  return (
    <UpdateGuard isOwner={canManageUpdates}>
    <div className="min-h-dvh bg-background">
      <header className="sticky top-0 z-30 border-b border-border/70 bg-background/85 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between gap-4 px-4">
          <Link to="/" className="flex items-center gap-2.5">
            <img
              src="https://base44.app/api/apps/6b1fb29bc4f05926e279d6a5/files/mp/public/6b1fb29bc4f05926e279d6a5/c8d5744b1e5835addf21c941ee988ad1_gowtham-logo.png"
              alt="Gowtham Enterprises"
              className="h-9 w-9 shrink-0 rounded-xl object-cover"
            />
            <span className="leading-none">
              <span className="block font-display text-[14px] font-extrabold tracking-tight">
                Gowtham Enterprises
              </span>
              <span className="mt-1 block text-[9px] font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                Paper cup raw material
              </span>
            </span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            {nav.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "rounded-full px-3.5 py-2 text-[13px] font-semibold transition-colors",
                  isActive(item.to)
                    ? "bg-foreground text-background"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                )}
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <div className="hidden text-right sm:block">
              <p className="max-w-[140px] truncate text-[12px] font-semibold leading-tight">
                {user?.full_name || user?.email}
              </p>
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">
                {isAdmin ? "Owner" : "Worker"}
              </p>
            </div>
            <ThemeToggle />
            <button
              type="button"
              onClick={() => logout()}
              aria-label="Sign out"
              className="grid h-9 w-9 place-items-center rounded-full border border-border bg-card text-muted-foreground transition-colors hover:text-foreground"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {navigating ? (
        <div className="fixed inset-x-0 top-0 z-40 h-[3px] overflow-hidden bg-primary/15">
          <div className="animate-pending-bar h-full w-1/3 bg-primary" />
        </div>
      ) : null}

      <div
        key={`cinema-${pathname}`}
        aria-hidden
        className="pointer-events-none fixed inset-0 z-20 overflow-hidden"
      >
        <div className="cinematic-flash absolute inset-0 animate-flash" />
        <div className="cinematic-sweep absolute inset-y-0 left-0 w-1/3 animate-sweep" />
      </div>

      <main
        key={pathname}
        className="animate-cinematic mx-auto w-full max-w-4xl px-4 pb-28 pt-5 md:pb-14"
      >
        {canManageUpdates ? <div className="mb-5"><UpdateModeCard /></div> : null}
        {children}
      </main>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-border/80 bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden">
        <div className="mx-auto grid max-w-lg grid-flow-col auto-cols-fr px-2 py-1.5">
          {nav.map((item) => {
            const Icon = ICONS[item.icon];
            const active = isActive(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "flex flex-col items-center gap-1 rounded-2xl py-2 transition-colors",
                  active ? "text-primary" : "text-muted-foreground"
                )}
              >
                <span
                  className={cn(
                    "grid h-8 w-12 place-items-center rounded-full transition-colors",
                    active ? "bg-primary/12" : "bg-transparent"
                  )}
                >
                  <Icon className="h-[18px] w-[18px]" strokeWidth={active ? 2.4 : 1.9} />
                </span>
                <span className="text-[10px] font-semibold tracking-tight">{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
    </UpdateGuard>
  );
}