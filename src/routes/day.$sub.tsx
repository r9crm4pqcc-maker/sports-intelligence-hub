import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/day/$sub")({
  beforeLoad: () => { throw redirect({ to: "/sports-prediction" }); },
});
