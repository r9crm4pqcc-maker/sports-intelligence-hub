import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/chart")({
  beforeLoad: () => { throw redirect({ to: "/sports-prediction" }); },
});
