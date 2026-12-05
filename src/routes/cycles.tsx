import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/cycles")({
  beforeLoad: () => { throw redirect({ to: "/sports-prediction" }); },
});
