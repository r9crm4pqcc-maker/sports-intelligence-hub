import { createFileRoute } from "@tanstack/react-router";
import { fetchGameAvailability, isIsoDay, isLeague } from "@/lib/sportscode-schedule.server";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": "no-store" },
  });
}

export const Route = createFileRoute("/api/availability/$league/$day")({
  server: {
    handlers: {
      GET: async ({ params, request }) => {
        const { league, day } = params;
        const game = new URL(request.url).searchParams.get("game") || "";
        if (!isLeague(league) || !isIsoDay(day) || !game) {
          return json({ error: "Invalid availability request" }, 400);
        }
        try {
          const report = await fetchGameAvailability(league, day, game);
          return json(report, 200);
        } catch {
          return json({ error: "Availability feed unavailable" }, 502);
        }
      },
    },
  },
});