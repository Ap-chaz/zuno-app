import { SUPPORT_EMAIL, SUPPORT_MAILTO } from "@/lib/support";
import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/site/page/LegalPage";

const LAST_UPDATED = "July 15, 2026";

export const Route = createFileRoute("/dispute-policy")({
  head: () => ({
    meta: [
      { title: "Dispute policy — Zuno Escrow" },
      {
        name: "description",
        content: "How ZUNO handles disagreements between buyers and sellers on the platform.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => (
    <LegalPage title="Dispute policy" updated={LAST_UPDATED}>
      <p>
        Either party in a ZUNO deal may open a dispute before funds are released. When a dispute is
        opened, the vault is frozen.
      </p>
      <p>
        Both parties are notified and invited to upload evidence: proof of shipment, delivery
        photos, chat logs, product photos, and any correspondence.
      </p>
      <p>
        A ZUNO dispute analyst reviews the evidence and issues a written ruling within 24 business
        hours, applying the following principles:
      </p>
      <ul>
        <li>Proof of shipment is the seller's responsibility.</li>
        <li>Proof of non-delivery or item defect is the buyer's responsibility.</li>
        <li>Where neither side can substantiate their claim, ZUNO refunds the buyer in full.</li>
      </ul>
      <p>
        Rulings are binding on release of the escrow funds. Either party may seek further legal
        recourse independently.
      </p>
      <p>
        Questions about a dispute? Email <a href={SUPPORT_MAILTO}>{SUPPORT_EMAIL}</a>.
      </p>
    </LegalPage>
  ),
});
