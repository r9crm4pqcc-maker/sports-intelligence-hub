import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/letterology")({
  beforeLoad: () => { throw redirect({ to: "/sports-prediction" }); },
});
