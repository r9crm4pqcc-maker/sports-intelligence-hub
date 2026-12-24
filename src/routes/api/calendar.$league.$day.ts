import { createFileRoute } from "@tanstack/react-router";
import { fetchCalendarGames, isIsoDay, isLeague } from "@/lib/sportscode-schedule.server";

function json(body: unknown, status = 200, cacheControl = "public, max-age=60") {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", "cache-control": cacheControl },
  });
}

export const Route = createFileRoute("/api/calendar/$league/$day")({
  server: {
    handlers: {
      GET: async ({ params }) => {
        const { league, day } = params;
        if (!isLeague(league) || !isIsoDay(day)) {
          return json({ error: "Invalid league or date" }, 400, "no-store");
        }
        try {
          const rows = await fetchCalendarGames(league, day);
          return json(rows, 200, "public, max-age=60");
        } catch {
          return json({ error: "Schedule feed unavailable" }, 502, "no-store");
        }
      },
    },
  },
});