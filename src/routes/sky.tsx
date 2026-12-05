import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/sky")({
  beforeLoad: () => { throw redirect({ to: "/sports-prediction" }); },
});
