import { createFileRoute } from "@tanstack/react-router";
import { DealPage } from "@/components/zuno/dash/DealPage";

export const Route = createFileRoute("/app/transaction/$id")({
  head: ({ params }) => ({ meta: [{ title: `Deal ${params.id} — ZUNO` }] }),
  component: Deal,
});

function Deal() {
  const { id } = Route.useParams();
  return <DealPage id={id} back="/app/transactions" />;
}
