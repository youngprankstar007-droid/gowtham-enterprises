import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";

export const DEFAULT_UPDATE_MINUTES = 15;
export const MAX_UPDATE_MINUTES = 180;
// These accounts can manage the update window; this does not grant app-admin access.
export const OWNER_EMAIL = "gowthamschoolgp@gmail.com";
export const UPDATE_MANAGER_EMAILS = [
  OWNER_EMAIL,
  "youngprankstar007@gmail.com",
];

export const isOwnerEmail = (email) =>
  UPDATE_MANAGER_EMAILS.includes(String(email || "").trim().toLowerCase());
const DEFAULT_MESSAGE =
  "The factory app is being updated. Adding reels, production, packing and delivery are paused until the countdown ends.";

const items = (result) => (Array.isArray(result) ? result : result?.items ?? []);

const closed = { active: false, until: null, started_at: null, message: "" };

const loadState = async (sr) => {
  const records = items(await sr.entities.AppState.filter({}, { sort: "-created_date", limit: 1 }));
  return records[0] || null;
};

const viewOf = (record) => {
  if (!record?.update_active) return closed;
  const until = new Date(record.update_until || 0).getTime();
  if (!until || until <= Date.now()) return closed;
  const started = new Date(record.started_at || record.updated_date || 0).getTime();
  return {
    active: true,
    until: new Date(until).toISOString(),
    started_at: started ? new Date(started).toISOString() : null,
    message: record.message || "",
  };
};

const requireOwner = (context) => {
  if (!isOwnerEmail(context.user?.email)) {
    throw Object.assign(new Error("Only an authorized update manager can change the update window."), { status: 403 });
  }
};

export const getUpdateMode = createServerFn({ method: "GET" }).handler(async ({ context }) => {
  const sr = context.getBase44().asServiceRole;
  const record = await loadState(sr);
  const view = viewOf(record);
  // Countdown finished: reopen the app for everyone.
  if (record?.update_active && !view.active) {
    await sr.entities.AppState.update(record.id, { update_active: false });
  }
  return view;
});

export const startUpdateMode = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      minutes: z.coerce
        .number()
        .int()
        .min(1, "Choose at least 1 minute")
        .max(MAX_UPDATE_MINUTES, `Choose ${MAX_UPDATE_MINUTES} minutes or less`),
    })
  )
  .handler(async ({ data, context }) => {
    requireOwner(context);
    const sr = context.getBase44().asServiceRole;
    const startedAt = new Date();
    const until = new Date(startedAt.getTime() + data.minutes * 60 * 1000).toISOString();
    const payload = {
      update_active: true,
      update_until: until,
      started_at: startedAt.toISOString(),
      message: DEFAULT_MESSAGE,
      started_by: context.user?.full_name || context.user?.email || "",
    };
    const record = await loadState(sr);
    if (record) await sr.entities.AppState.update(record.id, payload);
    else await sr.entities.AppState.create(payload);
    return {
      active: true,
      until,
      started_at: startedAt.toISOString(),
      message: DEFAULT_MESSAGE,
    };
  });

export const endUpdateMode = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    requireOwner(context);
    const sr = context.getBase44().asServiceRole;
    const record = await loadState(sr);
    if (record?.update_active) {
      await sr.entities.AppState.update(record.id, { update_active: false });
    }
    return closed;
  });
