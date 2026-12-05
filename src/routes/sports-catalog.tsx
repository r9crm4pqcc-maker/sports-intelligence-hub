import { createFileRoute, redirect } from "@tanstack/react-router";
export const Route = createFileRoute("/sports-catalog")({
  beforeLoad: () => { throw redirect({ to: "/sports-database" }); },
});
