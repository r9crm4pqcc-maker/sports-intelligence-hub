import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/trading-ai")({
  beforeLoad: () => { throw redirect({ to: "/sports-prediction" }); },
});
