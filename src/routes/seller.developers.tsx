import { useState, type FormEvent } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, Copy, KeyRound, Loader2, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { CardSkeleton, ErrorState } from "@/components/common/StateViews";
import { goldPill, softPill } from "@/components/zuno/dash/parts";
import {
  Field,
  Heading,
  inputClass,
  Notice,
  Page,
  Pills,
  Tag,
  textLink,
  wideGold,
  wideSoft,
} from "@/components/zuno/dash/ui";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { env } from "@/config/env";
import { errorMessage } from "@/lib/api/client";
import { formatDateNairobi } from "@/lib/api/mappers";
import {
  developersService,
  type KeyInput,
  type MerchantKey,
  type WebhookLog,
} from "@/services/developers.service";

export const Route = createFileRoute("/seller/developers")({
  head: () => ({ meta: [{ title: "Pay button — ZUNO Seller" }] }),
  component: Developers,
});

const queryKey = ["developer-keys"];
const panel = "rounded-[16px] border border-border p-5";

type Secrets = { label: string; secret_key?: string; webhook_secret: string };

function Developers() {
  const { data, error, isLoading, refetch } = useQuery({
    queryKey,
    queryFn: developersService.list,
  });
  const [adding, setAdding] = useState(false);
  const [secrets, setSecrets] = useState<Secrets | null>(null);
  const keys = data?.keys.filter((k) => k.is_active) ?? [];

  return (
    <Page title="Pay button for your website" back="/seller/account">
      <p className="max-w-[60ch] text-[15px] text-muted-foreground">
        Let shoppers on your own website pay through ZUNO. Start with a test key, where no money
        moves, then switch to a live one.
      </p>
      {isLoading ? (
        <CardSkeleton className="mt-8 h-48" />
      ) : error || !data ? (
        <div className="mt-8">
          <ErrorState
            title="Your keys didn't load"
            description={errorMessage(error)}
            onRetry={() => refetch()}
          />
        </div>
      ) : (
        <>
          <div className="flex items-end justify-between gap-4">
            <Heading>Your keys</Heading>
            {!adding && (
              <button type="button" onClick={() => setAdding(true)} className={goldPill}>
                New key
              </button>
            )}
          </div>
          <div className="mt-4 space-y-4">
            {secrets && <ShowOnce secrets={secrets} onDone={() => setSecrets(null)} />}
            {adding && (
              <NewKey
                canGoLive={data.can_go_live}
                onCancel={() => setAdding(false)}
                onMade={(s) => {
                  setSecrets(s);
                  setAdding(false);
                }}
              />
            )}
            {!adding && keys.length === 0 && (
              <p className={panel + " text-[14px] text-muted-foreground"}>
                No keys yet. Make a test key to try the button.
              </p>
            )}
            {keys.map((k) => (
              <KeyCard key={k.id} k={k} onSecret={setSecrets} />
            ))}
          </div>
          <Snippets publicKey={keys[0]?.public_key ?? "zuno_pk_test_..."} />
          <Logs logs={data.webhook_logs} />
        </>
      )}
    </Page>
  );
}

function CopyButton({ text, label = "Copy" }: { text: string; label?: string }) {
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

function CopyRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <p className="text-[13px] text-muted-foreground">{label}</p>
        <p className="break-all font-mono text-[13px]">{value}</p>
      </div>
      <CopyButton text={value} />
    </div>
  );
}

function ShowOnce({ secrets, onDone }: { secrets: Secrets; onDone: () => void }) {
  return (
    <section className={panel + " space-y-4"} role="status">
      <h3 className="flex items-center gap-2 text-[16px] font-semibold">
        <KeyRound className="h-5 w-5 text-gold" aria-hidden /> Save these now
      </h3>
      <p className="text-[14px] text-muted-foreground">
        We show them only once. Keep them on your server, never in a web page.
      </p>
      {secrets.secret_key && <CopyRow label="Secret key" value={secrets.secret_key} />}
      <CopyRow label="Webhook secret" value={secrets.webhook_secret} />
      <button type="button" onClick={onDone} className={wideSoft}>
        I've saved them
      </button>
    </section>
  );
}

/** Name, websites and webhook address: the same for a new key and for changing one. */
function useKeyForm(k?: MerchantKey) {
  const [label, setLabel] = useState(k?.label ?? "");
  const [sites, setSites] = useState(k?.allowed_origins.join("\n") ?? "");
  const [hook, setHook] = useState(k?.webhook_url ?? "");
  const value: KeyInput = {
    label,
    webhook_url: hook.trim() || null,
    allowed_origins: sites.split(/[\s,]+/).filter(Boolean),
  };
  const fields = (
    <>
      <Field label="Name">
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          maxLength={80}
          placeholder="My website"
          className={inputClass}
        />
      </Field>
      <Field
        label="Your website"
        hint="One address on each line. Leave empty to allow any website."
      >
        <textarea
          value={sites}
          onChange={(e) => setSites(e.target.value)}
          rows={2}
          placeholder="https://myshop.co.ke"
          className={inputClass}
        />
      </Field>
      <Field
        label="Webhook address"
        hint="Optional. We tell this address when an order is paid, sent, finished, disputed or refunded."
      >
        <input
          value={hook}
          onChange={(e) => setHook(e.target.value)}
          type="url"
          placeholder="https://myshop.co.ke/zuno-webhook"
          className={inputClass}
        />
      </Field>
    </>
  );
  return { value, fields };
}

function NewKey({
  canGoLive,
  onCancel,
  onMade,
}: {
  canGoLive: boolean;
  onCancel: () => void;
  onMade: (s: Secrets) => void;
}) {
  const [mode, setMode] = useState<"Test" | "Live">("Test");
  const { value, fields } = useKeyForm();
  const queryClient = useQueryClient();
  const blocked = mode === "Live" && !canGoLive;
  const make = useMutation({
    mutationFn: () =>
      developersService.create({ ...value, mode: mode === "Live" ? "live" : "test" }),
    onSuccess: (r) => {
      queryClient.invalidateQueries({ queryKey });
      onMade({
        label: r.key.label,
        secret_key: r.secret_key,
        webhook_secret: r.webhook_secret,
      });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!make.isPending && !blocked) make.mutate();
  };
  return (
    <form onSubmit={submit} className={panel + " space-y-4"}>
      <Pills label="Kind of key" items={["Test", "Live"] as const} value={mode} onChange={setMode} />
      {blocked && (
        <Notice icon={TriangleAlert}>
          Live keys take real money, so we check your ID first.{" "}
          <Link to="/seller/verification" className={textLink}>
            Verify now
          </Link>
        </Notice>
      )}
      {fields}
      <button type="submit" disabled={make.isPending || blocked} className={wideGold}>
        {make.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
        Make the key
      </button>
      <button type="button" onClick={onCancel} className={wideSoft}>
        Cancel
      </button>
    </form>
  );
}

function KeyCard({ k, onSecret }: { k: MerchantKey; onSecret: (s: Secrets) => void }) {
  const [editing, setEditing] = useState(false);
  const { value, fields } = useKeyForm(k);
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey });
  const onError = (e: unknown) => toast.error(errorMessage(e));
  const save = useMutation({
    mutationFn: () => developersService.update(k.id, value),
    onSuccess: () => {
      setEditing(false);
      toast.success("Saved.");
      refresh();
    },
    onError,
  });
  const rotate = useMutation({
    mutationFn: () => developersService.update(k.id, { rotate_webhook_secret: true }),
    onSuccess: (r) => {
      if (r.webhook_secret) onSecret({ label: k.label, webhook_secret: r.webhook_secret });
      setEditing(false);
      refresh();
    },
    onError,
  });
  const revoke = useMutation({
    mutationFn: () => developersService.revoke(k.id),
    onSuccess: () => {
      toast.success("Key turned off.");
      refresh();
    },
    onError,
  });

  return (
    <section className={panel}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="min-w-0 break-words text-[16px] font-semibold">{k.label}</h3>
        <Tag>{k.mode === "live" ? "Live" : "Test"}</Tag>
      </div>
      <div className="mt-4 space-y-3">
        <CopyRow label="Public key" value={k.public_key} />
        <div>
          <p className="text-[13px] text-muted-foreground">Secret key</p>
          <p className="break-all font-mono text-[13px]">{k.secret_key_prefix}…</p>
        </div>
        {!editing && (
          <>
            <div>
              <p className="text-[13px] text-muted-foreground">Website</p>
              <p className="break-all text-[14px]">
                {k.allowed_origins.join(", ") || "Any website"}
              </p>
            </div>
            <div>
              <p className="text-[13px] text-muted-foreground">Webhook address</p>
              <p className="break-all text-[14px]">{k.webhook_url ?? "None"}</p>
            </div>
          </>
        )}
      </div>
      {editing ? (
        <form
          className="mt-5 space-y-4 border-t border-border pt-5"
          onSubmit={(e) => {
            e.preventDefault();
            if (!save.isPending) save.mutate();
          }}
        >
          {fields}
          <button type="submit" disabled={save.isPending} className={wideGold}>
            Save
          </button>
          <button
            type="button"
            disabled={rotate.isPending}
            onClick={() => rotate.mutate()}
            className={wideSoft}
          >
            Make a new webhook secret
          </button>
        </form>
      ) : (
        <div className="mt-5 flex flex-wrap gap-2">
          <button type="button" onClick={() => setEditing(true)} className={softPill}>
            Change
          </button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <button
                type="button"
                disabled={revoke.isPending}
                className={softPill + " text-destructive"}
              >
                Turn off
              </button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Turn off “{k.label}”?</AlertDialogTitle>
                <AlertDialogDescription>
                  Pay buttons with this key stop working at once, and it can't be turned back on.
                  Orders already paid carry on.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep it</AlertDialogCancel>
                <AlertDialogAction onClick={() => revoke.mutate()}>Turn off</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      )}
    </section>
  );
}

const SITE = "https://escrowzuno.co.ke";

function snippets(pk: string) {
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

function Snippets({ publicKey }: { publicKey: string }) {
  const all = snippets(publicKey);
  const names = Object.keys(all) as (keyof typeof all)[];
  const [tab, setTab] = useState(names[0]);
  const { note, code } = all[tab];
  return (
    <section>
      <Heading>Add it to your website</Heading>
      <div className="mt-4">
        <Pills label="Ways to add it" items={names} value={tab} onChange={setTab} />
      </div>
      <div className={panel + " mt-4"}>
        <div className="flex items-start justify-between gap-4">
          <p className="max-w-[56ch] text-[14px] text-muted-foreground">{note}</p>
          <CopyButton text={code} />
        </div>
        <pre
          tabIndex={0}
          aria-label={`${tab} code`}
          className="mt-4 overflow-x-auto rounded-[12px] bg-surface-2 p-4 font-mono text-[12.5px] leading-relaxed"
        >
          {code}
        </pre>
      </div>
      <p className="mt-3 text-[14px] text-muted-foreground">
        With a test key, any phone number pays at once. Use 0700 000 001 to see a payment fail.
      </p>
    </section>
  );
}

const LOG_WORDS = { DELIVERED: "Received", PENDING: "Trying again", FAILED: "Not received" };

function Logs({ logs }: { logs: WebhookLog[] }) {
  return (
    <section>
      <Heading>Updates sent to your server</Heading>
      {logs.length === 0 ? (
        <p className="mt-3 text-[14px] text-muted-foreground">
          Nothing yet. Add a webhook address to a key and they show here.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-border rounded-[16px] border border-border px-5">
          {logs.map((l) => (
            <li key={l.id} className="flex items-start justify-between gap-4 py-3 text-[14px]">
              <div className="min-w-0">
                <p className="break-words font-medium">{l.event}</p>
                <p className="break-words text-[13px] text-muted-foreground">
                  {l.transaction_id}, {formatDateNairobi(l.created_at)}
                  {l.mode === "test" && ", test"}
                </p>
                {l.last_error && l.status !== "DELIVERED" && (
                  <p className="break-words text-[13px] text-destructive">{l.last_error}</p>
                )}
              </div>
              <Tag tone={l.status === "FAILED" ? "red" : "plain"}>
                {l.status === "PENDING" && l.attempts === 0 ? "Sending" : LOG_WORDS[l.status]}
              </Tag>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
