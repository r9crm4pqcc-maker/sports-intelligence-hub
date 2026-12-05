import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "The Sauce — Sports AI" },
    { name: "description", content: "Sports predictions, automatic million-run simulations, and the sports database." },
    { property: "og:title", content: "The Sauce — Sports AI" },
    { property: "og:description", content: "Numerology and sports evidence for every matchup." },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" },
  ] }),
  beforeLoad: () => { throw redirect({ to: "/sports-prediction" }); },
});
