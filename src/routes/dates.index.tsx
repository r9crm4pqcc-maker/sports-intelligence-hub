import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/dates/")({
  beforeLoad: () => { throw redirect({ to: "/sports-prediction" }); },
});
