import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/timing")({
  beforeLoad: () => { throw redirect({ to: "/sports-prediction" }); },
});
