import { SUPPORT_EMAIL, SUPPORT_MAILTO } from "@/lib/support";
import { FEE_PERCENT, HALF_FEE_PERCENT, MIN_FEE_KES } from "@/lib/fees";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ChevronDown, Mail, SearchX, TriangleAlert } from "lucide-react";
import { AppShell } from "@/components/zuno/AppShell";
import { Sidebar } from "@/components/zuno/Sidebar";
import { Heading, ListRow, Page, SearchBox } from "@/components/zuno/dash/ui";
import { EmptyState } from "@/components/common/StateViews";
import { HelpCentre } from "@/components/site/page/HelpCentre";
import { useAuth } from "@/hooks/useAuth";

export const Route = createFileRoute("/help")({
  head: () => ({
    meta: [
      { title: "Help & Support — Zuno Escrow" },
      {
        name: "description",
        content:
          "Get help with a Zuno Escrow deal: paying by M-Pesa, sending an order, refunds, disputes and your account. Message our team in Kenya.",
      },
    ],
  }),
  component: HelpRoute,
});

/** Signed-in people get the in-app help screen; everyone else gets the public one. */
function HelpRoute() {
  const { user } = useAuth();
  if (!user) return <HelpCentre />;
  const side = user.role === "seller" ? "seller" : "buyer";
  const root = side === "seller" ? "/seller" : "/app";
  return (
    <AppShell sidebar={<Sidebar variant={side} />}>
      <Help backTo={`${root}/account`} reportTo={`${root}/disputes`} />
    </AppShell>
  );
}

const faqs = [
  {
    q: "How does ZUNO escrow work?",
    a: "You pay into ZUNO, we hold the funds, the seller delivers, then you confirm and the seller is paid. Funds are never released early.",
  },
  {
    q: "What if my item never arrives?",
    a: "Open a dispute within the protection window. ZUNO investigates within 48 hours and refunds you in full if the seller fails to deliver.",
  },
  {
    q: "How are sellers verified?",
    a: "With a national ID check and a selfie match. Sellers with the Verified business badge also sent their registration certificate and KRA PIN, which we checked.",
  },
  {
    q: "What are the fees?",
    a: `${FEE_PERCENT}% of the price, shared equally: ${HALF_FEE_PERCENT}% from the buyer and ${HALF_FEE_PERCENT}% from the seller. The smallest fee is KES ${MIN_FEE_KES}.`,
  },
  {
    q: "Is my money safe?",
    a: "Funds are held in licensed partner banks under regulated custody with full audit trails.",
  },
];

/** The help page inside the signed-in frame. */
export function Help({ backTo, reportTo }: { backTo: string; reportTo: string }) {
  const navigate = useNavigate();
  const [open, setOpen] = useState<number | null>(0);
  const [query, setQuery] = useState("");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return faqs;
    return faqs.filter((f) => f.q.toLowerCase().includes(q) || f.a.toLowerCase().includes(q));
  }, [query]);

  return (
    <Page title="Help" back={backTo}>
      <SearchBox
        label="Search for an answer"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      {filtered.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            icon={SearchX}
            title="No answer found"
            description="Try other words, or email us below."
          />
        </div>
      ) : (
        <ul className="mt-4 divide-y divide-border">
          {filtered.map((f) => {
            const i = faqs.indexOf(f);
            return (
              <li key={f.q}>
                <button
                  type="button"
                  aria-expanded={open === i}
                  onClick={() => setOpen(open === i ? null : i)}
                  className="flex min-h-14 w-full items-center justify-between gap-4 py-3 text-left text-[16px] font-semibold leading-snug"
                >
                  {f.q}
                  <ChevronDown
                    className={
                      "h-5 w-5 shrink-0 text-muted-foreground transition-transform " +
                      (open === i ? "rotate-180" : "")
                    }
                    aria-hidden
                  />
                </button>
                {open === i && (
                  <p className="max-w-[65ch] pb-5 text-[15px] leading-relaxed text-muted-foreground">
                    {f.a}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <Heading>Still need help?</Heading>
      <ul className="mt-2">
        <ListRow
          icon={TriangleAlert}
          label="Report a problem with a deal"
          note="The money is frozen until it's settled"
          onClick={() => navigate({ to: reportTo })}
        />
        <ListRow
          icon={Mail}
          label="Email us"
          note={SUPPORT_EMAIL}
          onClick={() => (window.location.href = SUPPORT_MAILTO)}
        />
      </ul>
    </Page>
  );
}
