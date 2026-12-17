import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireUser } from "@/lib/auth-middleware";

const DAY_MS = 24 * 60 * 60 * 1000;
const PURGE_DAYS = 30;
const EPS = 0.001;

const nowIso = () => new Date().toISOString();

const DELIVERY_ALERT_EMAIL = "ks_maadhavan@yahoo.co.in";

// Delivery alert: only this address is notified, never anyone else.
async function sendDeliveryAlert(context, info) {
  const when = new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" });
  const body = [
    "A bundle delivery has been recorded.",
    "",
    `Party name: ${info.party || "not entered"}`,
    `ML size: ${info.ml || "—"}`,
    `Die no: ${info.dies.length ? info.dies.join(", ") : "—"}`,
    `Bundles delivered: ${info.bundles}`,
    `Weight delivered: ${info.weight} kg`,
    `Recorded at: ${when}`,
  ].join("\n");
  try {
    await context.getBase44().asServiceRole.integrations.Core.SendEmail({
      to: DELIVERY_ALERT_EMAIL,
      subject: `Delivery recorded · ${info.party || "party not entered"} · ${info.ml || "stock"}`,
      body,
    });
  } catch (error) {
    // the delivery is already saved; a failed alert must not undo it
  }
}

const rows = async (result) => {
  const res = await result;
  return Array.isArray(res) ? res : res?.items ?? [];
};

const fail = (message) => {
  throw Object.assign(new Error(message), { status: 400 });
};

const requireAdmin = (context) => {
  if (context.user?.role !== "admin") fail("Only the owner can do this.");
};

const round = (n) => Math.round((Number(n) || 0) * 100) / 100;

const remainingOf = (reel) =>
  round(
    (Number(reel.weight_kg) || 0) - (Number(reel.packed_kg) || 0) - (Number(reel.wastage_kg) || 0)
  );

// Delivered reels disappear 30 days after delivery and free their records.
async function purgeExpired(sr) {
  const expired = await rows(
    sr.entities.Reel.filter(
      { status: "delivered", purge_at: { $lt: nowIso() } },
      { limit: 200 }
    )
  );
  if (!expired.length) return 0;
  const ids = expired.map((reel) => reel.id);
  await sr.entities.PackingEntry.deleteMany({ reel_id: { $in: ids } });
  await sr.entities.Reel.deleteMany({ id: { $in: ids } });
  return ids.length;
}

const reelView = (reel) => ({
  ...reel,
  remaining_kg: remainingOf(reel),
  progress:
    Number(reel.weight_kg) > 0
      ? Math.min(
          100,
          Math.round(
            (((Number(reel.packed_kg) || 0) + (Number(reel.wastage_kg) || 0)) /
              Number(reel.weight_kg)) *
              100
          )
        )
      : 0,
});

/* ---------------------------------------------------------------- intake */

export const createReel = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      reel_no: z.string().trim().min(1, "Reel number is required"),
      company: z.enum(["WC PRIME", "SPB PRIME", "WC FRIMA", "ITC BIO MINI"]),
      size: z.string().trim().optional(),
      gsm: z.coerce.number().min(0).optional(),
      weight_kg: z.coerce.number().positive("Weight must be more than 0"),
    })
  )
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    const existing = await rows(sr.entities.Reel.filter({ reel_no: data.reel_no }, { limit: 1 }));
    if (existing.length) fail(`Reel ${data.reel_no} is already in the stock.`);

    const reel = await context.getBase44().entities.Reel.create({
      reel_no: data.reel_no,
      company: data.company,
      size: data.size || "",
      gsm: data.gsm || 0,
      weight_kg: data.weight_kg,
      status: "in_stock",
      packed_kg: 0,
      wastage_kg: 0,
      bundles_packed: 0,
      delivered_bundles: 0,
      delivered_kg: 0,
    });
    return { reel };
  });

/* ---------------------------------------------------------------- lookup */

export const lookupReel = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ reel_no: z.string().trim().min(1, "Enter a reel number") }))
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    const query = data.reel_no.trim().toLowerCase();
    const all = await rows(sr.entities.Reel.filter({}, { limit: 500 }));
    const reel = all.find(
      (item) => String(item.reel_no || "").trim().toLowerCase() === query
    );
    if (!reel) return { reel: null };
    return { reel: reelView(reel) };
  });

/* ------------------------------------------------------------ production */

export const startProduction = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      reel_id: z.string().min(1),
      ml_category: z.string().trim().min(1, "Enter the ml category"),
      die_no: z.string().trim().min(1, "Enter the die number"),
    })
  )
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    const reel = await sr.entities.Reel.get(data.reel_id);
    if (reel.status === "processing") fail("This reel is already in production.");
    if (reel.status !== "in_stock") fail("This reel has already been produced.");

    const ml = /ml/i.test(data.ml_category) ? data.ml_category : `${data.ml_category} ml`;
    const updated = await sr.entities.Reel.update(reel.id, {
      status: "processing",
      ml_category: ml,
      die_no: data.die_no,
      production_started_at: nowIso(),
      started_by: context.user?.full_name || context.user?.email || "",
    });
    return { reel: reelView(updated) };
  });

export const completeProduction = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ reel_id: z.string().min(1) }))
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    const reel = await sr.entities.Reel.get(data.reel_id);
    if (reel.status !== "processing") fail("Only a reel in production can be completed.");
    const updated = await sr.entities.Reel.update(reel.id, {
      status: "packing",
      production_completed_at: nowIso(),
    });
    return { reel: reelView(updated) };
  });

export const getProductionBoard = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const sr = context.getBase44().asServiceRole;
    const reels = await rows(
      sr.entities.Reel.filter(
        { status: { $in: ["processing", "packing", "packed"] } },
        { sort: "-production_started_at", limit: 200 }
      )
    );
    return {
      active: reels.filter((reel) => reel.status === "processing").map(reelView),
      ready: reels.filter((reel) => reel.status !== "processing").map(reelView),
    };
  });

/* --------------------------------------------------------------- packing */

export const getPackingBoard = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const sr = context.getBase44().asServiceRole;
    await purgeExpired(sr);
    const reels = await rows(
      sr.entities.Reel.filter(
        { status: { $in: ["packing", "packed"] } },
        { sort: "-production_completed_at", limit: 300 }
      )
    );
    const ids = reels.map((reel) => reel.id);
    const entries = ids.length
      ? await rows(
          sr.entities.PackingEntry.filter(
            { reel_id: { $in: ids } },
            { sort: "-created_date", limit: 500 }
          )
        )
      : [];

    // The same ml size punched in a different die is a separate packing group.
    const byGroup = new Map();
    reels.forEach((raw) => {
      const reel = reelView(raw);
      const ml = reel.ml_category || "No ml category";
      const die = reel.die_no || "—";
      const key = `${ml}||${die}`;
      if (!byGroup.has(key)) byGroup.set(key, { ml, die_no: die, reels: [] });
      byGroup.get(key).reels.push({
        ...reel,
        entries: entries.filter((entry) => entry.reel_id === reel.id),
      });
    });

    const mlNumber = (label) => {
      const match = String(label).match(/\d+(\.\d+)?/);
      return match ? Number(match[0]) : 9999;
    };

    const groups = [...byGroup.entries()]
      .map(([key, { ml, die_no, reels: groupReels }]) => ({
        key,
        ml,
        die_no,
        reels: groupReels,
        totals: {
          reels: groupReels.length,
          reel_kg: round(groupReels.reduce((sum, r) => sum + (Number(r.weight_kg) || 0), 0)),
          packed_kg: round(groupReels.reduce((sum, r) => sum + (Number(r.packed_kg) || 0), 0)),
          wastage_kg: round(groupReels.reduce((sum, r) => sum + (Number(r.wastage_kg) || 0), 0)),
          remaining_kg: round(groupReels.reduce((sum, r) => sum + (Number(r.remaining_kg) || 0), 0)),
          bundles: groupReels.reduce((sum, r) => sum + (Number(r.bundles_packed) || 0), 0),
        },
      }))
      .sort(
        (a, b) =>
          mlNumber(a.ml) - mlNumber(b.ml) || String(a.die_no).localeCompare(String(b.die_no))
      );

    return { groups, mlOptions: [...new Set(groups.map((group) => group.ml))] };
  });

// One packing entry per ml group: the worker enters the weights once and the
// packed weight is shared across every reel of that ml by remaining capacity.
export const addGroupPackingEntry = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      reel_ids: z.array(z.string().min(1)).min(1, "No reels in this ml group"),
      lines: z
        .array(
          z.object({
            weight_kg: z.coerce.number().positive(),
            bundles: z.coerce.number().positive(),
          })
        )
        .min(1, "Add at least one weight line"),
      wastage_kg: z.coerce.number().min(0).optional(),
      note: z.string().trim().optional(),
    })
  )
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    const reels = await Promise.all(data.reel_ids.map((id) => sr.entities.Reel.get(id)));
    if (reels.some((reel) => !["packing", "packed"].includes(reel.status))) {
      fail("One of the reels is not in the packing stage.");
    }

    const net = round(data.lines.reduce((sum, line) => sum + line.weight_kg * line.bundles, 0));
    const bundles = Math.round(data.lines.reduce((sum, line) => sum + line.bundles, 0));
    const wastage = round(data.wastage_kg || 0);
    const consumption = round(net + wastage);
    const capacity = round(reels.reduce((sum, reel) => sum + remainingOf(reel), 0));
    if (consumption <= 0) fail("Enter the bundles or the wastage.");
    if (consumption > capacity + EPS) fail(`Only ${capacity} kg is left in this ml group.`);

    const netRatio = consumption > 0 ? net / consumption : 0;
    const shares = [];
    let consumptionLeft = consumption;
    let netLeft = net;

    reels.forEach((reel) => {
      if (consumptionLeft <= EPS) return;
      const consumed = round(Math.min(remainingOf(reel), consumptionLeft));
      if (consumed <= 0) return;
      consumptionLeft = round(consumptionLeft - consumed);
      const reelNet = consumptionLeft <= EPS ? netLeft : round(Math.min(netLeft, consumed * netRatio));
      netLeft = round(netLeft - reelNet);
      shares.push({ reel, net: reelNet, waste: round(consumed - reelNet) });
    });

    let bundleLeft = bundles;
    shares.forEach((share, index) => {
      const isLast = index === shares.length - 1;
      share.bundles = isLast
        ? bundleLeft
        : Math.max(0, Math.round(bundles * (share.net / (net || 1))));
      bundleLeft -= share.bundles;
    });

    const packedBy = context.user?.full_name || context.user?.email || "";
    let touched = null;

    for (const share of shares) {
      const reel = share.reel;
      const packed_kg = round((Number(reel.packed_kg) || 0) + share.net);
      const wastage_kg = round((Number(reel.wastage_kg) || 0) + share.waste);
      const bundles_packed = (Number(reel.bundles_packed) || 0) + share.bundles;
      const left = round((Number(reel.weight_kg) || 0) - packed_kg - wastage_kg);

      touched = await sr.entities.Reel.update(reel.id, {
        packed_kg,
        wastage_kg,
        bundles_packed,
        status: left <= EPS ? "packed" : "packing",
      });

      await context.getBase44().entities.PackingEntry.create({
        reel_id: reel.id,
        reel_no: reel.reel_no,
        ml_category: reel.ml_category || "",
        lines:
          share.bundles > 0
            ? [{ weight_kg: round(share.net / share.bundles), bundles: share.bundles }]
            : [],
        net_kg: share.net,
        bundles: share.bundles,
        wastage_kg: share.waste,
        note: data.note || "",
        packed_by: packedBy,
      });
    }

    return {
      reel: touched ? reelView(touched) : null,
      left: round(capacity - consumption),
      reels: shares.length,
    };
  });

export const finishPacking = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ reel_ids: z.array(z.string().min(1)).min(1, "No reels in this ml group") }))
  .handler(async ({ data, context }) => {
    const sr = context.getBase44().asServiceRole;
    const reels = await Promise.all(data.reel_ids.map((id) => sr.entities.Reel.get(id)));
    if (reels.some((reel) => !["packing", "packed"].includes(reel.status))) {
      fail("This reel is not being packed.");
    }
    for (const reel of reels) {
      await sr.entities.Reel.update(reel.id, { status: "packed" });
    }
    return { reels: reels.length };
  });

/* -------------------------------------------------------------- delivery */

export const getDeliveryBoard = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    requireAdmin(context);
    const sr = context.getBase44().asServiceRole;
    const purged = await purgeExpired(sr);
    const reels = await rows(
      sr.entities.Reel.filter(
        { status: { $in: ["packing", "packed", "delivered"] } },
        { sort: "-updated_date", limit: 300 }
      )
    ).then((items) => items.map(reelView));

    const pending = reels.filter((reel) => reel.status !== "delivered");
    const delivered = reels.filter((reel) => reel.status === "delivered");

    const mlNumber = (label) => {
      const match = String(label).match(/\d+(\.\d+)?/);
      return match ? Number(match[0]) : 9999;
    };

    // The same ml size punched in a different die is a separate delivery group.
    const groupByMl = (list) => {
      const map = new Map();
      list.forEach((reel) => {
        const ml = reel.ml_category || "No ml category";
        const die_no = reel.die_no || "—";
        const key = `${ml}||${die_no}`;
        if (!map.has(key)) map.set(key, { ml, die_no, reels: [] });
        map.get(key).reels.push(reel);
      });
      return [...map.values()].map(({ ml, die_no, reels: groupReels }) => {
        const packed_bundles = groupReels.reduce(
          (sum, reel) => sum + (Number(reel.bundles_packed) || 0),
          0
        );
        const packed_kg = round(
          groupReels.reduce((sum, reel) => sum + (Number(reel.packed_kg) || 0), 0)
        );
        const delivered_bundles = groupReels.reduce(
          (sum, reel) => sum + (Number(reel.delivered_bundles) || 0),
          0
        );
        const delivered_kg = round(
          groupReels.reduce((sum, reel) => sum + (Number(reel.delivered_kg) || 0), 0)
        );
        const purges = groupReels
          .map((reel) => reel.purge_at)
          .filter(Boolean)
          .sort();
        return {
          ml,
          die_no,
          reels: groupReels,
          totals: {
            reels: groupReels.length,
            packed_bundles,
            packed_kg,
            delivered_bundles,
            delivered_kg,
            remaining_bundles: packed_bundles - delivered_bundles,
            remaining_kg: round(packed_kg - delivered_kg),
            purge_at: purges[0] || null,
          },
        };
      });
    };

    const totals = pending.reduce(
      (acc, reel) => ({
        packed_bundles: acc.packed_bundles + (Number(reel.bundles_packed) || 0),
        packed_kg: round(acc.packed_kg + (Number(reel.packed_kg) || 0)),
        delivered_bundles: acc.delivered_bundles + (Number(reel.delivered_bundles) || 0),
        delivered_kg: round(acc.delivered_kg + (Number(reel.delivered_kg) || 0)),
      }),
      { packed_bundles: 0, packed_kg: 0, delivered_bundles: 0, delivered_kg: 0 }
    );

    return {
      pending: groupByMl(pending).sort(
        (a, b) =>
          mlNumber(a.ml) - mlNumber(b.ml) ||
          String(a.die_no).localeCompare(String(b.die_no))
      ),
      delivered: groupByMl(delivered).sort((a, b) =>
        String(a.totals.purge_at).localeCompare(String(b.totals.purge_at))
      ),
      pendingReels: pending.length,
      deliveredReels: delivered.length,
      purged,
      ledger: await rows(sr.entities.DeliveryLedger.filter({}, { sort: "-recorded_at", limit: 1000 })),
      totals: {
        ...totals,
        remaining_bundles: totals.packed_bundles - totals.delivered_bundles,
        remaining_kg: round(totals.packed_kg - totals.delivered_kg),
      },
    };
  });

// One delivery entry per ml group, shared across its reels by what is still
// packed but not delivered.
export const recordDelivery = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(
    z.object({
      reel_ids: z.array(z.string().min(1)).min(1, "No reels in this ml group"),
      bundles: z.coerce.number().min(0),
      weight_kg: z.coerce.number().min(0),
      party_name: z.string().trim().max(120).optional(),
    })
  )
  .handler(async ({ data, context }) => {
    requireAdmin(context);
    const sr = context.getBase44().asServiceRole;
    const reels = await Promise.all(data.reel_ids.map((id) => sr.entities.Reel.get(id)));
    if (reels.some((reel) => reel.status === "delivered")) {
      fail("One of the reels is already delivered.");
    }

    const openRows = reels.map((reel) => ({
      reel,
      leftBundles: (Number(reel.bundles_packed) || 0) - (Number(reel.delivered_bundles) || 0),
      leftKg: round((Number(reel.packed_kg) || 0) - (Number(reel.delivered_kg) || 0)),
    }));
    const totalBundles = openRows.reduce((sum, row) => sum + row.leftBundles, 0);
    const totalKg = round(openRows.reduce((sum, row) => sum + row.leftKg, 0));

    const bundles = Math.round(data.bundles);
    const weight = round(data.weight_kg);
    if (bundles <= 0 && weight <= 0) fail("Enter the bundles or the weight delivered.");
    if (bundles > totalBundles) {
      fail(`Only ${totalBundles} bundles are packed and not delivered.`);
    }
    if (weight > totalKg + EPS) fail(`Only ${totalKg} kg is packed and not delivered.`);

    const alert = {
      ml: reels[0]?.ml_category || "",
      dies: [...new Set(reels.map((reel) => reel.die_no).filter(Boolean))],
      party: data.party_name || reels.find((reel) => reel.party_name)?.party_name || "",
      bundles,
      weight,
    };

    // Write the durable audit row before changing the temporary reel records.
    await sr.entities.DeliveryLedger.create({
      party_name: alert.party,
      ml_size: alert.ml,
      die_no: alert.dies.join(", "),
      bundles_delivered: bundles,
      weight_kg: weight,
      reel_count: openRows.length,
      reel_numbers: openRows.map(({ reel }) => String(reel.reel_no || reel.id)),
      recorded_by: context.user?.full_name || context.user?.email || "",
      recorded_by_email: context.user?.email || "",
      recorded_at: new Date().toISOString(),
    });

    let bundleLeft = bundles;
    let kgLeft = weight;
    for (const row of openRows) {
      const shareBundles = Math.min(row.leftBundles, bundleLeft);
      const shareKg = round(Math.min(row.leftKg, kgLeft));
      bundleLeft -= shareBundles;
      kgLeft = round(kgLeft - shareKg);
      if (shareBundles <= 0 && shareKg <= 0) continue;

      await sr.entities.Reel.update(row.reel.id, {
        delivered_bundles: (Number(row.reel.delivered_bundles) || 0) + shareBundles,
        delivered_kg: round((Number(row.reel.delivered_kg) || 0) + shareKg),
        ...(data.party_name ? { party_name: data.party_name } : {}),
      });
    }

    await sendDeliveryAlert(context, alert);

    return { delivered_bundles: bundles, delivered_kg: weight, reels: openRows.length };
  });

export const markDelivered = createServerFn({ method: "POST" })
  .middleware([requireUser])
  .validator(z.object({ reel_ids: z.array(z.string().min(1)).min(1, "No reels in this ml group") }))
  .handler(async ({ data, context }) => {
    requireAdmin(context);
    const sr = context.getBase44().asServiceRole;
    const reels = await Promise.all(data.reel_ids.map((id) => sr.entities.Reel.get(id)));
    if (reels.some((reel) => reel.status === "delivered")) {
      fail("One of the reels is already delivered.");
    }

    const deliveredAt = new Date();
    const purgeAt = new Date(deliveredAt.getTime() + PURGE_DAYS * DAY_MS).toISOString();
    const ledgerBundles = reels.reduce((sum, reel) => sum + Math.max(0, (Number(reel.bundles_packed) || 0) - (Number(reel.delivered_bundles) || 0)), 0);
    const ledgerWeight = round(reels.reduce((sum, reel) => sum + Math.max(0, (Number(reel.packed_kg) || 0) - (Number(reel.delivered_kg) || 0)), 0));

    await sr.entities.DeliveryLedger.create({
      party_name: reels.find((reel) => reel.party_name)?.party_name || "",
      ml_size: reels[0]?.ml_category || "",
      die_no: [...new Set(reels.map((reel) => reel.die_no).filter(Boolean))].join(", "),
      bundles_delivered: ledgerBundles,
      weight_kg: ledgerWeight,
      reel_count: reels.length,
      reel_numbers: reels.map((reel) => String(reel.reel_no || reel.id)),
      recorded_by: context.user?.full_name || context.user?.email || "",
      recorded_by_email: context.user?.email || "",
      recorded_at: deliveredAt.toISOString(),
    });

    for (const reel of reels) {
      await sr.entities.Reel.update(reel.id, {
        status: "delivered",
        delivered_at: deliveredAt.toISOString(),
        purge_at: purgeAt,
        delivered_bundles: Math.max(
          Number(reel.delivered_bundles) || 0,
          Number(reel.bundles_packed) || 0
        ),
        delivered_kg: Math.max(Number(reel.delivered_kg) || 0, Number(reel.packed_kg) || 0),
      });
    }

    return { reels: reels.length, purge_days: PURGE_DAYS };
  });

/* ------------------------------------------------------------------ home */

export const getHomeStats = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    const admin = context.user?.role === "admin";
    const sr = context.getBase44().asServiceRole;
    const purged = await purgeExpired(sr);
    const reels = await rows(sr.entities.Reel.filter({}, { limit: 500 })).then((items) =>
      items.map(reelView)
    );

    const live = reels
      .filter((reel) => ["processing", "packing", "packed"].includes(reel.status))
      .slice(0, 4);

    const today = new Date().toDateString();
    const mineToday = reels.filter(
      (reel) =>
        reel.created_by_id === context.user?.id &&
        new Date(reel.created_date).toDateString() === today
    ).length;

    if (!admin) {
      return {
        admin: false,
        purged,
        live,
        stats: {
          processing: reels.filter((reel) => reel.status === "processing").length,
          packing: reels.filter((reel) => ["packing", "packed"].includes(reel.status)).length,
          mineToday,
        },
      };
    }

    const inStock = reels.filter((reel) => reel.status === "in_stock");
    return {
      admin: true,
      purged,
      live,
      stats: {
        inStock: inStock.length,
        inStockKg: round(inStock.reduce((sum, reel) => sum + (Number(reel.weight_kg) || 0), 0)),
        processing: reels.filter((reel) => reel.status === "processing").length,
        packing: reels.filter((reel) => ["packing", "packed"].includes(reel.status)).length,
        delivered: reels.filter((reel) => reel.status === "delivered").length,
        undeliveredKg: round(
          reels
            .filter((reel) => reel.status !== "delivered")
            .reduce(
              (sum, reel) =>
                sum + Math.max(0, (Number(reel.packed_kg) || 0) - (Number(reel.delivered_kg) || 0)),
              0
            )
        ),
      },
    };
  });

/* ----------------------------------------------------------------- stock */

export const getStock = createServerFn({ method: "GET" })
  .middleware([requireUser])
  .handler(async ({ context }) => {
    requireAdmin(context);
    const sr = context.getBase44().asServiceRole;
    const purged = await purgeExpired(sr);
    const reels = await rows(
      sr.entities.Reel.filter({}, { sort: "-created_date", limit: 500 })
    ).then((items) => items.map(reelView));

    const inStock = reels.filter((reel) => reel.status === "in_stock");
    return {
      reels,
      purged,
      stats: {
        total: reels.length,
        inStock: inStock.length,
        inStockKg: round(inStock.reduce((sum, reel) => sum + (Number(reel.weight_kg) || 0), 0)),
        processing: reels.filter((reel) => reel.status === "processing").length,
        packing: reels.filter((reel) => ["packing", "packed"].includes(reel.status)).length,
        delivered: reels.filter((reel) => reel.status === "delivered").length,
      },
    };
  });