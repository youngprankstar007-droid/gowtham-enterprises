const SHEET_TITLE = "Gowtham Enterprises · Deliveries";
const TAB = "Deliveries";
const HEADER = [
  "S.No",
  "Date",
  "Time",
  "Party name",
  "ML size",
  "Die no",
  "Bundles",
  "Weight (kg)",
  "Reels",
  "Recorded by",
];

const RANGE = `${encodeURIComponent(TAB)}!A1`;
const APPEND_URL = (id) =>
  `https://sheets.googleapis.com/v4/spreadsheets/${id}/values/${RANGE}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;
const READ_URL = (id) =>
  `https://sheets.googleapis.com/v4/spreadsheets/${id}/values/${encodeURIComponent(TAB)}!A1:Z5000`;
const WRITE_URL = (id) =>
  `https://sheets.googleapis.com/v4/spreadsheets/${id}/values/${RANGE}?valueInputOption=USER_ENTERED`;

async function callSheets(token, url, body, method) {
  const response = await fetch(url, {
    method: method || (body ? "POST" : "GET"),
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) throw new Error(`Google Sheets ${response.status}`);
  return response.json();
}

async function savedSheet(sr) {
  const result = await sr.entities.SheetSync.filter({}, { sort: "-created_date", limit: 1 });
  const list = Array.isArray(result) ? result : result?.items ?? [];
  return list[0] || null;
}

// The deliveries spreadsheet is created once, the first time a delivery is
// recorded, and its id is kept so later deliveries just append to it.
async function ensureSheet(sr, token) {
  const existing = await savedSheet(sr);
  if (existing?.spreadsheet_id) return existing.spreadsheet_id;

  const created = await callSheets(token, "https://sheets.googleapis.com/v4/spreadsheets", {
    properties: { title: SHEET_TITLE },
    sheets: [{ properties: { title: TAB } }],
  });

  await callSheets(token, APPEND_URL(created.spreadsheetId), { values: [HEADER] });

  await sr.entities.SheetSync.create({
    spreadsheet_id: created.spreadsheetId,
    sheet_url:
      created.spreadsheetUrl ||
      `https://docs.google.com/spreadsheets/d/${created.spreadsheetId}`,
  });

  return created.spreadsheetId;
}

const splitWhen = (value) => {
  const text = String(value || "").trim();
  const cut = text.lastIndexOf(",");
  if (cut === -1) return [text, ""];
  return [text.slice(0, cut).trim(), text.slice(cut + 1).trim()];
};

// Rows written before the S.No / Date / Time columns existed are rewritten in
// the new shape, so the whole sheet always lines up with its header.
async function syncLayout(token, spreadsheetId) {
  const read = await callSheets(token, READ_URL(spreadsheetId));
  const rows = read.values || [];
  const header = rows[0] || [];
  const matches =
    header.length === HEADER.length && HEADER.every((label, index) => header[index] === label);

  const data = rows
    .slice(1)
    .filter((row) => row.some((cell) => String(cell ?? "").trim() !== ""));

  if (matches) return data.length;

  const migrated = data.map((row, index) => {
    const serial = index + 1;
    if (row.length === 8) {
      const [date, time] = splitWhen(row[0]);
      return [serial, date, time, ...row.slice(1)];
    }
    return [serial, ...row];
  });

  await callSheets(token, WRITE_URL(spreadsheetId), { values: [HEADER, ...migrated] }, "PUT");
  return migrated.length;
}

export async function getDeliverySheetLink(sr) {
  const record = await savedSheet(sr);
  if (!record) return null;
  return (
    record.sheet_url || `https://docs.google.com/spreadsheets/d/${record.spreadsheet_id}`
  );
}

// One row per recorded delivery, appended straight to the sheet.
export async function appendDeliveryToSheet(sr, entry) {
  try {
    const { accessToken } = await sr.connectors.getConnection("googlesheets");
    const spreadsheetId = await ensureSheet(sr, accessToken);
    const existing = await syncLayout(accessToken, spreadsheetId);
    const now = new Date();
    const row = [
      existing + 1,
      now.toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }),
      now.toLocaleTimeString("en-IN", { timeZone: "Asia/Kolkata" }),
      entry.party || "",
      entry.ml || "",
      (entry.dies || []).join(", "),
      entry.bundles,
      entry.weight,
      entry.reels,
      entry.by || "",
    ];
    await callSheets(accessToken, APPEND_URL(spreadsheetId), { values: [row] });
    return true;
  } catch (error) {
    // the delivery is already saved; a failed sheet sync must not undo it
    return false;
  }
}