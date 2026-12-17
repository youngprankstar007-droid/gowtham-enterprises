import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Truck, Clock, Download, Search, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  const { pending, delivered, pendingReels, deliveredReels, totals, ledger = [] } =
    Route.useLoaderData();
  const [search, setSearch] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const filteredLedger = ledger.filter((entry) => {
    const haystack = [
      entry.party_name,
      entry.ml_size,
      entry.die_no,
      entry.recorded_by,
      ...(entry.reel_numbers || []),
    ].join(" ").toLowerCase();
    const day = new Date(entry.recorded_at).toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
    return (
      (!search || haystack.includes(search.trim().toLowerCase())) &&
      (!fromDate || day >= fromDate) &&
      (!toDate || day <= toDate)
    );
  });

  function exportLedger() {
    const columns = ["Date (IST)", "Time (IST)", "Party", "ML size", "Die no", "Bundles", "Weight (kg)", "Reels", "Reel numbers", "Recorded by", "Email"];
    const cell = (value) => {
      const text = String(value ?? "");
      return '"' + text.replaceAll('"', '""') + '"';
    };
    const rows = filteredLedger.map((entry) => {
      const date = new Date(entry.recorded_at);
      return [
        date.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }),
        date.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" }),
        entry.party_name,
        entry.ml_size,
        entry.die_no,
        entry.bundles_delivered,
        entry.weight_kg,
        entry.reel_count,
        (entry.reel_numbers || []).join(", "),
        entry.recorded_by,
        entry.recorded_by_email,
      ];
    });
    const csv = [columns, ...rows].map((row) => row.map(cell).join(",")).join("\r\n");
    const url = URL.createObjectURL(new Blob(["\\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "Gowtham-Enterprises-Delivery-Ledger.csv";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <PageHeader
        eyebrow="Owner only"
        title="Delivery"
        description="Record dispatches and review the permanent delivery ledger. Historical delivery entries are retained separately from reel stock."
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
            <h2 className="font-display text-sm font-bold tracking-tight">Delivered stock</h2>
            <span className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.1em] text-muted-foreground">
              <Clock className="h-3 w-3" /> temporary reel view
            </span>
          </div>
          <div className="space-y-2.5">
            {delivered.map((group) => (
              <DeliveryCard key={`${group.ml}-${group.die_no}`} group={group} />
            ))}
          </div>
        </section>
      ) : null}

      <section className="mt-8 rounded-2xl border border-border bg-card p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-base font-extrabold tracking-tight">Permanent delivery ledger</h2>
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Admin-only history · stored in Supabase · not removed when reel records expire
            </p>
          </div>
          <Button onClick={exportLedger} variant="outline" className="h-9 rounded-lg px-3 text-[11px] font-bold" disabled={!filteredLedger.length}>
            <Download className="h-3.5 w-3.5" /> Export CSV
          </Button>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-[1fr_150px_150px]">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search party, ML, die or reel" className="h-10 pl-9 text-[12px]" />
          </div>
          <Input type="date" aria-label="From date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} className="h-10 text-[12px]" />
          <Input type="date" aria-label="To date" value={toDate} onChange={(event) => setToDate(event.target.value)} className="h-10 text-[12px]" />
        </div>

        <div className="mt-3 flex items-center justify-between text-[10px] font-semibold text-muted-foreground">
          <span>{filteredLedger.length} record{filteredLedger.length === 1 ? "" : "s"} shown</span>
          <span>Newest first</span>
        </div>

        {filteredLedger.length ? (
          <div className="mt-2 overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[850px] text-left text-[11px]">
              <thead className="bg-secondary/70 text-[9px] uppercase tracking-[0.1em] text-muted-foreground">
                <tr>
                  <th className="px-3 py-3">Date / time</th>
                  <th className="px-3 py-3">Party</th>
                  <th className="px-3 py-3">ML / die</th>
                  <th className="px-3 py-3 text-right">Bundles</th>
                  <th className="px-3 py-3 text-right">Weight</th>
                  <th className="px-3 py-3">Reels</th>
                  <th className="px-3 py-3">Recorded by</th>
                </tr>
              </thead>
              <tbody>
                {filteredLedger.map((entry) => {
                  const date = new Date(entry.recorded_at);
                  return (
                    <tr key={entry.id} className="border-t border-border/70 align-top">
                      <td className="whitespace-nowrap px-3 py-3">
                        <div className="font-semibold">{date.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" })}</div>
                        <div className="mt-0.5 text-[10px] text-muted-foreground">{date.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" })}</div>
                      </td>
                      <td className="max-w-[160px] px-3 py-3 font-semibold">{entry.party_name || "—"}</td>
                      <td className="whitespace-nowrap px-3 py-3">{entry.ml_size || "—"} <span className="text-muted-foreground">/ {entry.die_no || "—"}</span></td>
                      <td className="num px-3 py-3 text-right font-semibold">{num(entry.bundles_delivered)}</td>
                      <td className="num px-3 py-3 text-right font-semibold">{kg(entry.weight_kg)}</td>
                      <td className="max-w-[180px] px-3 py-3">
                        <div>{entry.reel_count || 0} reel(s)</div>
                        <div className="mt-0.5 break-words text-[9px] text-muted-foreground">{(entry.reel_numbers || []).join(", ")}</div>
                      </td>
                      <td className="px-3 py-3">
                        <div>{entry.recorded_by || "—"}</div>
                        <div className="mt-0.5 text-[9px] text-muted-foreground">{entry.recorded_by_email}</div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="mt-4 rounded-xl border border-dashed border-border px-4 py-8 text-center text-[12px] text-muted-foreground">
            No delivery records match your search. New entries will appear here automatically after a delivery is saved.
          </p>
        )}
      </section>
    </div>
  );
}
