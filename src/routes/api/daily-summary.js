import { createFileRoute } from "@tanstack/react-router";
import { requireUserRoute } from "@/lib/auth-middleware";
import { sendDailySummary } from "@/lib/daily-summary.server";

// Called by the "Daily Factory Summary" workflow every night at 11:50 PM IST.
// Admin-only: the summary goes to the factory admin and nobody else.
// ?offset=-1 re-sends a previous day (yesterday), 0 or missing is today.
const dayOffset = (request) => {
  const raw = Number(new URL(request.url).searchParams.get("offset") || 0);
  if (!Number.isFinite(raw)) return 0;
  return Math.max(-30, Math.min(0, Math.trunc(raw)));
};

export const Route = createFileRoute("/api/daily-summary")({
  server: {
    middleware: [requireUserRoute],
    handlers: {
      GET: async ({ request, context }) => {
        if (context.user?.role !== "admin") {
          return Response.json({ error: "Forbidden" }, { status: 403 });
        }
        return Response.json(
          await sendDailySummary(context.getBase44().asServiceRole, dayOffset(request))
        );
      },
      POST: async ({ request, context }) => {
        if (context.user?.role !== "admin") {
          return Response.json({ error: "Forbidden" }, { status: 403 });
        }
        return Response.json(
          await sendDailySummary(context.getBase44().asServiceRole, dayOffset(request))
        );
      },
    },
  },
});