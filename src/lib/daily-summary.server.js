// End-of-day factory summary. Builds today's numbers (IST) from the reels,
// packing entries and the deliveries sheet, then mails it to the admins only.

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const SHEET_TAB = "Deliveries";
const TEMPLATE = "DailySummary";
// The owner's own inbox, on top of every admin app account.
const OWNER_EMAIL = "ks_maadhavan@yahoo.co.in";

const rows = async (result) => {
  const res = await result;
  return Array.isArray(res) ? res : res?.items ?? [];
};

const round = (n) => Math.round((Number(n) || 0) * 100) / 100;
const num = (n) => Number(n || 0).toLocaleString("en-IN");
const kg = (n) => `${round(n).toLocaleString("en-IN")} kg`;

// Plain-text copy of the same summary, used if the designed email is refused.
const plainBody = (v) =>
  [
    `Daily factory summary · ${v.date_label}`,
    "",
    v.note,
    "",
    `Reels received: ${v.intake_reels} (${v.intake_kg}) · ${v.intake_breakdown}`,
    `Production: ${v.prod_completed} completed · ${v.prod_started} started`,
    `Packing: ${v.pack_bundles} bundles · ${v.pack_kg} net · ${v.pack_waste} wastage`,
    `Deliveries: ${v.del_bundles} bundles · ${v.del_kg} · ${v.del_parties}`,
    "",
    `In stock: ${v.stock_reels} reels · ${v.stock_kg}`,
    `Awaiting delivery: ${v.awaiting_kg}`,
    `In production: ${v.live_production} · In packing: ${v.live_packing} · Delivered: ${v.delivered_reels}`,
    "",
    "GOWTHAM ENTERPRISES · https://gamescrow.in",
  ].join("\n");

// A day in Asia/Kolkata (offset 0 = today, -1 = yesterday), as a UTC window
// plus the dd/mm/yyyy key the sheet uses.
function istDay(offsetDays = 0) {
  const shifted = new Date(Date.now() + IST_OFFSET_MS + offsetDays * DAY_MS);
  const y = shifted.getUTCFullYear();
  const m = shifted.getUTCMonth();
  const d = shifted.getUTCDate();
  const start = new Date(Date.UTC(y, m, d) - IST_OFFSET_MS);
  return {
    start,
    end: new Date(start.getTime() + DAY_MS),
    dateKey: `${String(d).padStart(2, "0")}/${String(m + 1).padStart(2, "0")}/${y}`,
    label: new Date(start.getTime() + 12 * 60 * 60 * 1000).toLocaleDateString("en-IN", {
      timeZone: "Asia/Kolkata",
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    }),
  };
}

const happenedToday = (value, start, end) => {
  if (!value) return false;
  const time = new Date(value).getTime();
  return time >= start.getTime() && time < end.getTime();
};

// Every recorded delivery appends a row to the sheet, so today's rows are the
// exact deliveries of the day (partial deliveries included).
async function deliveriesFromSheet(sr, dateKey) {
  const saved = await rows(sr.entities.SheetSync.filter({}, { sort: "-created_date", limit: 1 }));
  const spreadsheetId = saved[0]?.spreadsheet_id;
  if (!spreadsheetId) return null;

  const { accessToken } = await sr.connectors.getConnection("googlesheets");
  const range = `${encodeURIComponent(SHEET_TAB)}!A1:H2000`;
  const response = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );
  if (!response.ok) return null;

  const data = await response.json();
  const today = (data.values || [])
    .slice(1)
    .filter((row) => String(row[0] || "").split(",")[0].trim() === dateKey);

  return today.reduce(
    (acc, row) => ({
      bundles: acc.bundles + (Number(row[4]) || 0),
      kg: round(acc.kg + (Number(row[5]) || 0)),
      parties: String(row[1] || "").trim() ? [...acc.parties, String(row[1]).trim()] : acc.parties,
    }),
    { bundles: 0, kg: 0, parties: [] }
  );
}

export async function sendDailySummary(sr, offsetDays = 0) {
  const { start, end, dateKey, label } = istDay(offsetDays);

  const reels = await rows(sr.entities.Reel.filter({}, { sort: "-created_date", limit: 500 }));
  const entries = await rows(
    sr.entities.PackingEntry.filter({}, { sort: "-created_date", limit: 500 })
  );

  /* ------------------------------------------------------------- today */
  const intake = reels.filter((reel) => happenedToday(reel.created_date, start, end));
  const intakeKg = round(intake.reduce((sum, reel) => sum + (Number(reel.weight_kg) || 0), 0));

  const byCompany = new Map();
  intake.forEach((reel) => {
    const company = reel.company || "Other";
    byCompany.set(company, (byCompany.get(company) || 0) + 1);
  });
  const intakeBreakdown =
    [...byCompany.entries()].map(([company, count]) => `${company} ${count}`).join(" · ") ||
    "No reels received";

  const started = reels.filter((reel) =>
    happenedToday(reel.production_started_at, start, end)
  ).length;
  const completed = reels.filter((reel) =>
    happenedToday(reel.production_completed_at, start, end)
  ).length;

  const packedToday = entries.filter((entry) => happenedToday(entry.created_date, start, end));
  const packBundles = packedToday.reduce((sum, entry) => sum + (Number(entry.bundles) || 0), 0);
  const packKg = round(packedToday.reduce((sum, entry) => sum + (Number(entry.net_kg) || 0), 0));
  const packWaste = round(
    packedToday.reduce((sum, entry) => sum + (Number(entry.wastage_kg) || 0), 0)
  );

  let delivery = null;
  try {
    delivery = await deliveriesFromSheet(sr, dateKey);
  } catch (error) {
    delivery = null;
  }
  if (!delivery) {
    const marked = reels.filter((reel) => happenedToday(reel.delivered_at, start, end));
    delivery = {
      bundles: marked.reduce((sum, reel) => sum + (Number(reel.delivered_bundles) || 0), 0),
      kg: round(marked.reduce((sum, reel) => sum + (Number(reel.delivered_kg) || 0), 0)),
      parties: marked.map((reel) => reel.party_name).filter(Boolean),
    };
  }
  const parties = [...new Set(delivery.parties)];

  /* -------------------------------------------------------------- live */
  const inStock = reels.filter((reel) => reel.status === "in_stock");
  const stockKg = round(inStock.reduce((sum, reel) => sum + (Number(reel.weight_kg) || 0), 0));
  const inProduction = reels.filter((reel) => reel.status === "processing").length;
  const inPacking = reels.filter((reel) => ["packing", "packed"].includes(reel.status)).length;
  const deliveredReels = reels.filter((reel) => reel.status === "delivered").length;
  const awaitingKg = round(
    reels
      .filter((reel) => reel.status !== "delivered")
      .reduce(
        (sum, reel) =>
          sum +
          Math.max(0, (Number(reel.packed_kg) || 0) - (Number(reel.delivered_kg) || 0)),
        0
      )
  );

  const variables = {
    date_label: label,
    note: `${num(intake.length)} reels received, ${num(completed)} reels produced, ${num(
      packBundles
    )} bundles packed and ${num(delivery.bundles)} bundles delivered.`,
    intake_reels: num(intake.length),
    intake_kg: kg(intakeKg),
    intake_breakdown: intakeBreakdown,
    prod_started: num(started),
    prod_completed: num(completed),
    pack_bundles: num(packBundles),
    pack_kg: kg(packKg),
    pack_waste: kg(packWaste),
    del_bundles: num(delivery.bundles),
    del_kg: kg(delivery.kg),
    del_parties: parties.length ? parties.join(", ") : "No party recorded",
    stock_reels: num(inStock.length),
    stock_kg: kg(stockKg),
    live_production: num(inProduction),
    live_packing: num(inPacking),
    delivered_reels: num(deliveredReels),
    awaiting_kg: kg(awaitingKg),
  };

  /* -------------------------------------------------------------- send */
  const admins = (await rows(sr.entities.User.filter({ role: "admin" })))
    .map((user) => user.email)
    .filter(Boolean);
  const recipients = [...new Set([...admins, OWNER_EMAIL])];

  const results = [];
  for (const to of recipients) {
    try {
      let result = await sr.integrations.Core.SendEmail({
        to,
        template_name: TEMPLATE,
        variables,
        category: "transactional",
      });
      // The designed email can be refused (template or content); the admin must
      // still get the numbers, so fall back to a plain-text copy.
      if (result?.success === false) {
        const fallback = await sr.integrations.Core.SendEmail({
          to,
          subject: `Factory summary · ${variables.date_label}`,
          body: plainBody(variables),
          category: "transactional",
        });
        result = { ...fallback, template_result: result };
      }
      results.push({ to, result });
    } catch (error) {
      results.push({ to, error: String(error?.message || error) });
    }
  }

  return {
    date: dateKey,
    sent: results.filter((row) => !row.error && row.result?.success !== false).map((row) => row.to),
    results,
    variables,
  };
}