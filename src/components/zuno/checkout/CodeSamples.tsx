import { useState } from "react";
import { Check, Copy } from "lucide-react";
import { toast } from "sonner";
import { panel } from "@/components/zuno/checkout/GuestPage";
import { softPill } from "@/components/zuno/dash/parts";
import { Pills } from "@/components/zuno/dash/ui";
import { env } from "@/config/env";

export function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className={softPill + " shrink-0"}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setDone(true);
          setTimeout(() => setDone(false), 2000);
        } catch {
          toast.error("Couldn't copy. Select the text and copy it yourself.");
        }
      }}
    >
      {done ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
      {done ? "Copied" : label}
    </button>
  );
}

const SITE = "https://escrowzuno.co.ke";

function samples(pk: string) {
  const script = `<script src="${SITE}/sdk/zuno.js" async></script>`;
  return {
    "HTML button": {
      note: "Paste this where the button should be. The price is in whole shillings, from 200.",
      code: `${script}

<button class="zuno-pay-button"
        data-public-key="${pk}"
        data-amount="2500"
        data-item="Leather bag"
        data-ref="ORDER-1001">
  Pay safely with ZUNO
</button>`,
    },
    JavaScript: {
      note: "Open the checkout from your own code. Thank the shopper in onComplete, but send the goods only after your server hears from us.",
      code: `${script}

<script>
  function payNow() {
    Zuno.checkout({
      publicKey: "${pk}",
      amount: 2500,
      item: "Leather bag",
      ref: "ORDER-1001",
      onComplete: function (order) {
        console.log("Paid", order.transactionId);
      },
      onClose: function () {}
    });
  }
</script>`,
    },
    "Your server": {
      note: "Make the checkout on your server so nobody can change the price, then send the shopper to checkout_url. The second call marks an order as sent.",
      code: `curl -X POST ${env.apiBaseUrl}/v1/checkout/sessions \\
  -H "Authorization: Bearer $ZUNO_SECRET_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"amount": 2500, "item_name": "Leather bag",
       "api_ref": "ORDER-1001",
       "redirect_url": "https://myshop.co.ke/thanks"}'

curl -X POST ${env.apiBaseUrl}/v1/deals/TRANSACTION_ID/ship \\
  -H "Authorization: Bearer $ZUNO_SECRET_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"courier_name": "G4S", "tracking_number": "G4S-12345"}'`,
    },
    Webhook: {
      note: "Check the signature, the amount and your order number before you send anything. Answer with 200, or we try again.",
      code: `// Node.js. body is the raw text of the request.
const crypto = require("crypto");

function isFromZuno(body, header, webhookSecret) {
  const [t, v1] = String(header).split(",").map((p) => p.split("=")[1]);
  if (!v1 || Math.abs(Date.now() / 1000 - Number(t)) > 300) return false;
  const good = crypto.createHmac("sha256", webhookSecret)
    .update(t + "." + body).digest("hex");
  return v1.length === good.length &&
    crypto.timingSafeEqual(Buffer.from(v1), Buffer.from(good));
}

// isFromZuno(rawBody, req.headers["x-zuno-signature"], secret)
// Events: escrow.funded, escrow.shipped, escrow.completed,
//         escrow.disputed, escrow.refunded`,
    },
  };
}

/** The same code samples on the public Developers page and the seller's own one. */
export function CodeSamples({ publicKey }: { publicKey: string }) {
  const all = samples(publicKey);
  const names = Object.keys(all) as (keyof typeof all)[];
  const [tab, setTab] = useState(names[0]);
  const { note, code } = all[tab];
  return (
    <div>
      <Pills label="Ways to add it" items={names} value={tab} onChange={setTab} />
      <div className={panel + " mt-4"}>
        <div className="flex items-start justify-between gap-4">
          <p className="max-w-[56ch] text-[14px] text-muted-foreground">{note}</p>
          <CopyButton text={code} />
        </div>
        <pre
          tabIndex={0}
          aria-label={`${tab} code`}
          className="mt-4 overflow-x-auto rounded-[12px] bg-surface-2 p-4 text-[12.5px] leading-relaxed"
        >
          {code}
        </pre>
      </div>
      <p className="mt-3 text-[14px] text-muted-foreground">
        With a test key, any phone number pays at once. Use 0700 000 001 to see a payment fail.
      </p>
    </div>
  );
}
