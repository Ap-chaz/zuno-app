import { SUPPORT_EMAIL, SUPPORT_MAILTO } from "@/lib/support";
import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/site/page/LegalPage";

const LAST_UPDATED = "December 31, 2026";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy — Zuno Escrow" },
      {
        name: "description",
        content: "How ZUNO collects, stores and handles your personal information.",
      },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: () => (
    <LegalPage title="Privacy" updated={LAST_UPDATED}>
      <h2>1. What we collect</h2>
      <p>
        To provide escrow protection, ZUNO collects: your name, phone number, and email; identity
        verification documents (ID, selfie); for sellers, business details (category, registration
        number, KRA PIN, payout account); and transaction records (amounts, counterparties,
        timestamps, and any dispute evidence you submit). If you use the automatic ID check, we also
        collect details about the device and internet connection you use for it.
      </p>
      <h2>2. Why we collect it</h2>
      <p>
        We use this data to verify who you are, protect both sides of a transaction, process
        payouts, resolve disputes fairly, and meet our legal obligations under Kenyan financial
        regulations.
      </p>
      <h2>3. Who we share it with</h2>
      <p>
        We share the minimum necessary data with: payment processors (M-Pesa, banks) to move funds;
        our identity check provider, Didit, to confirm documents are genuine (see section 4); our
        file storage provider, Cloudinary, which keeps the photos and documents you send us, such as
        ID photos, business certificates and dispute evidence, and may store them outside Kenya; and
        regulators or law enforcement where legally required. We do not sell your personal data to
        advertisers.
      </p>
      <h2>4. ID and face checks</h2>
      <p>
        When you choose the automatic check, it is done for us by a company called Didit. Didit
        receives photos of your ID, a selfie, and details about your device and internet connection.
        It reads your ID, checks that you are a real person in front of the camera, and compares
        your face with the photo on your ID. Your face is sensitive personal data, so we ask you to
        agree before the check starts.
      </p>
      <p>
        Didit stores this information in the European Union, outside Kenya, for up to one year. It
        may use it only to do these checks for ZUNO, to prevent fraud and to meet its own legal
        duties. We have told Didit not to use it to train its systems.
      </p>
      <p>
        If the result is unclear, or you do not pass twice, a person on our team looks at it before
        any final decision. You do not have to use the automatic check: you can send photos to our
        team instead. You can also ask us to delete what Didit holds about you, unless the law says
        it must be kept.
      </p>
      <h2>5. Data retention</h2>
      <p>
        We keep transaction and verification records for as long as your account is active, and for
        a period afterward as required by financial recordkeeping regulations. You can request
        deletion of non-essential personal data at any time.
      </p>
      <h2>6. Your rights</h2>
      <p>
        You can request a copy of the personal data we hold about you, ask us to correct inaccurate
        details, or request account deletion, subject to the retention requirements above (e.g. we
        may need to keep records of a completed transaction even after a deletion request).
      </p>
      <h2>7. Security</h2>
      <p>
        Identity documents and payout details are encrypted in transit and at rest. Access to
        verification data is limited to the systems and staff that need it to review submissions or
        resolve disputes.
      </p>
      <h2>8. Changes to this policy</h2>
      <p>
        If we materially change how we collect or use your data, we'll notify you in-app before the
        change takes effect.
      </p>
      <h2>9. Contact</h2>
      <p>
        Send any questions about this policy to <a href={SUPPORT_MAILTO}>{SUPPORT_EMAIL}</a>.
      </p>
    </LegalPage>
  ),
});
