import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/soccer-ai")({
  beforeLoad: () => { throw redirect({ to: "/sports-prediction" }); },
});
