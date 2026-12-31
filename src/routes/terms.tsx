import { SUPPORT_EMAIL, SUPPORT_MAILTO } from "@/lib/support";
import { FEE_PERCENT, MIN_DEAL_KES, MIN_FEE_KES } from "@/lib/fees";
import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/site/page/LegalPage";

const LAST_UPDATED = "July 15, 2026";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of service — ZUNO Escrow" },
      {
        name: "description",
        content: "The terms under which ZUNO provides escrow services to buyers and sellers.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => (
    <LegalPage title="Terms of service" updated={LAST_UPDATED}>
      <h2>1. Acceptance of terms</h2>
      <p>
        By creating an account or using ZUNO, you agree to these Terms and our Privacy Policy. If
        you don't agree, please don't use the platform.
      </p>
      <h2>2. What ZUNO does</h2>
      <p>
        ZUNO is an escrow service that holds a buyer's payment until they confirm they've received
        what was agreed, then releases the funds to the seller. ZUNO is a neutral third party — we
        don't manufacture, ship, or guarantee the quality of goods and services exchanged between
        buyers and sellers.
      </p>
      <h2>3. Verification (KYC)</h2>
      <p>
        Buyers must complete identity verification before sending protected payments. Sellers must
        complete both identity and business verification before their profile is shown to buyers or
        before they can accept escrow payments. ZUNO may suspend accounts that fail verification
        checks or provide false information.
      </p>
      <h2>4. Fees</h2>
      <p>
        ZUNO charges a fee of {FEE_PERCENT}% of the agreed price on completed transactions, with a
        minimum of KES {MIN_FEE_KES}, shared equally by the buyer and the seller. The smallest deal
        is KES {MIN_DEAL_KES}. The exact fee is shown to both parties before
        a deal is confirmed. Fees are non-refundable once a transaction is released, except where a
        dispute is resolved in the buyer's favor.
      </p>
      <h2>5. Disputes</h2>
      <p>
        If a buyer and seller disagree about a transaction, either party may open a dispute before
        funds are released. ZUNO will review evidence from both sides and make a binding decision on
        fund release. We aim to resolve disputes within a reasonable timeframe, typically under
        24–72 hours depending on complexity.
      </p>
      <h2>6. Prohibited use</h2>
      <p>
        You may not use ZUNO for illegal goods or services, fraud, money laundering, or to
        circumvent these Terms (e.g. colluding to falsely release or dispute funds). Violating this
        may result in immediate account suspension and forfeiture of funds tied to the violation, to
        the extent permitted by law.
      </p>
      <h2>7. Liability</h2>
      <p>
        ZUNO facilitates payment protection but is not liable for the quality, legality, or delivery
        of goods and services exchanged between users beyond the escrow mechanism itself. Our
        liability is limited to the funds actually held in escrow for a given transaction.
      </p>
      <h2>8. Changes to these terms</h2>
      <p>
        We may update these Terms as ZUNO evolves. Continued use of the platform after a change
        takes effect means you accept the updated Terms.
      </p>
      <h2>9. Contact</h2>
      <p>
        Send any questions about these Terms to <a href={SUPPORT_MAILTO}>{SUPPORT_EMAIL}</a>.
      </p>
    </LegalPage>
  ),
});
