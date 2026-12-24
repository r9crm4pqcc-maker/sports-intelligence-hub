import { createFileRoute } from "@tanstack/react-router";
import { SportsCodeApp } from "@/components/sportscode-app";

export const Route = createFileRoute("/sports-prediction")({
  head: () => ({
    meta: [
      { title: "SportsCode" },
      { name: "description", content: "Daily sports numerology schedules, matchup decodes, player props, and ticket lab." },
      { property: "og:title", content: "SportsCode" },
      { property: "og:description", content: "Daily sports numerology schedules, matchup decodes, player props, and ticket lab." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SportsCodeApp,
});