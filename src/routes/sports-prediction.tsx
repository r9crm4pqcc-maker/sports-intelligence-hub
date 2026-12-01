import { createFileRoute } from "@tanstack/react-router";
import SportsPredictionPage from "@/imported-pages/sports-prediction";

export const Route = createFileRoute("/sports-prediction")({
  head: () => ({
    meta: [
      { title: "Sports Prediction AI — The Sauce" },
      { name: "description", content: "Order-only sports readings: numbers first, Chinese signs second, founding dates and city third; colors and jersey numbers as support." },
      { property: "og:title", content: "Sports Prediction AI — The Sauce" },
      { property: "og:description", content: "Order-only sports readings: numbers first, Chinese signs second, founding dates and city third; colors and jersey numbers as support." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => <SportsPredictionPage />,
});
