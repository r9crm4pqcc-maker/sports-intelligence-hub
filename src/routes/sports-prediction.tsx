import { createFileRoute } from "@tanstack/react-router";
import SportsDesk from "@/components/sports-desk";

export const Route = createFileRoute("/sports-prediction")({
  head: () => ({
    meta: [
      { title: "Sports Prediction — The Sauce" },
      { name: "description", content: "A transparent matchup framework that combines sports evidence with symbolic patterns and shows how each part holds up." },
    ],
  }),
  component: SportsDesk,
});