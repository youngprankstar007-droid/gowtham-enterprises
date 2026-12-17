import { cn } from "@/lib/utils";
import StatusPill from "@/components/StatusPill";
import { kg, num, shortDate } from "@/lib/format";

export default function ReelCard({ reel }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="num text-[14px] font-bold">{reel.reel_no}</span>
            <StatusPill status={reel.status} />
          </div>
          <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-muted-foreground">
            {reel.company}
          </p>
        </div>
        <div className="text-right">
          <p className="num text-[14px] font-bold">{kg(reel.weight_kg)}</p>
          <p className="text-[10px] text-muted-foreground">
            {reel.size ? `size ${reel.size}` : "size —"} · {reel.gsm ? `${reel.gsm} gsm` : "— gsm"}
          </p>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-3 gap-2 border-t border-border/70 pt-3">
        <Cell label="Packed" value={kg(reel.packed_kg)} />
        <Cell label="Wastage" value={kg(reel.wastage_kg)} />
        <Cell
          label="Remaining"
          value={kg(reel.remaining_kg)}
          tone={reel.remaining_kg < 0 ? "bad" : reel.remaining_kg === 0 ? "good" : undefined}
        />
      </div>

      {reel.ml_category || reel.die_no ? (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {reel.ml_category ? <Tag>ml · {reel.ml_category}</Tag> : null}
          {reel.die_no ? <Tag>die · {reel.die_no}</Tag> : null}
          {reel.bundles_packed ? <Tag>{num(reel.bundles_packed)} bundles</Tag> : null}
          {reel.delivered_kg ? <Tag>delivered {kg(reel.delivered_kg)}</Tag> : null}
        </div>
      ) : null}

      <p className="mt-3 text-[10px] text-muted-foreground">
        Added {shortDate(reel.created_date)}
        {reel.production_completed_at ? ` · packed from ${shortDate(reel.production_completed_at)}` : ""}
      </p>
    </div>
  );
}

function Cell({ label, value, tone }) {
  return (
    <div>
      <p className="text-[9px] font-bold uppercase tracking-[0.12em] text-muted-foreground">
        {label}
      </p>
      <p
        className={cn(
          "num mt-0.5 text-[12px] font-semibold",
          tone === "good" && "text-emerald-600",
          tone === "bad" && "text-destructive"
        )}
      >
        {value}
      </p>
    </div>
  );
}

function Tag({ children }) {
  return (
    <span className="num rounded-md bg-secondary px-2 py-1 text-[10px] font-semibold text-secondary-foreground">
      {children}
    </span>
  );
}