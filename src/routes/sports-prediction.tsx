import { createFileRoute } from "@tanstack/react-router";
import SportsDesk from "@/components/sports-desk";

export const Route = createFileRoute("/sports-prediction")({
  head: () => ({
    meta: [
      { title: "Sports Prediction — The Sauce" },
      { name: "description", content: "A transparent matchup framework that combines sports evidence with symbolic patterns and shows how each part holds up." },
      { property: "og:title", content: "Sports Prediction — The Sauce" },
      { property: "og:description", content: "The Sauce matchup desk with sports evidence, symbolic readings, and saved calls." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SportsDesk,
});