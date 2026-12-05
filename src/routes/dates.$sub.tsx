import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/dates/$sub")({
  beforeLoad: () => { throw redirect({ to: "/sports-prediction" }); },
});
