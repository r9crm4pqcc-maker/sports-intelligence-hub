import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/vedic")({
  beforeLoad: () => { throw redirect({ to: "/sports-prediction" }); },
});
