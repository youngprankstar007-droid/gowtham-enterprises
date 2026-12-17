import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Boxes } from "lucide-react";
import { getPackingBoard } from "@/lib/server-fns";
import PageHeader from "@/components/PageHeader";
import PackingGroup from "@/components/packing/PackingGroup";
import EmptyState from "@/components/EmptyState";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authed/packing")({
  ssr: false,
  loader: () => getPackingBoard(),
  component: PackingPage,
});

function PackingPage() {
  const { groups, mlOptions } = Route.useLoaderData();
  const [filter, setFilter] = useState("all");

  const visible = filter === "all" ? groups : groups.filter((group) => group.ml === filter);

  return (
    <div>
      <PageHeader
        eyebrow="Packing"
        title="Packed by ml size"
        description="Reels are grouped by ml size and die number. Enter the bundle weights and wastage once and it is shared across all the reels in that group."
      />

      {mlOptions.length ? (
        <div className="no-scrollbar -mx-1 mb-4 flex gap-1.5 overflow-x-auto px-1">
          {["all", ...mlOptions].map((option) => (
            <button
              key={option}
              type="button"
              onClick={() => setFilter(option)}
              className={cn(
                "shrink-0 rounded-full border px-3.5 py-2 text-[11px] font-bold transition-colors",
                filter === option
                  ? "border-foreground bg-foreground text-background"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              )}
            >
              {option === "all" ? "All ml" : option}
            </button>
          ))}
        </div>
      ) : null}

      <div className="space-y-4">
        {visible.length ? (
          visible.map((group) => <PackingGroup key={group.key} group={group} />)
        ) : (
          <EmptyState
            icon={Boxes}
            title="Nothing to pack yet"
            description="Complete a reel in production and it will appear here, merged with reels of the same ml size."
          />
        )}
      </div>
    </div>
  );
}