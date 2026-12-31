import { createFileRoute, Link } from "@tanstack/react-router";
import { Page, sandBox, wideGold, wideSoft } from "@/components/zuno/dash/ui";

export const Route = createFileRoute("/seller/protected-deal")({
  head: () => ({ meta: [{ title: "Start a deal — ZUNO" }] }),
  component: SellerProtectedDealGate,
});

function SellerProtectedDealGate() {
  const REDIRECT = "/app/new-escrow";
  return (
    <Page title="Start a deal" back="/seller/safepay">
      <section className={sandBox + " max-w-[560px]"}>
        <h2 className="text-[18px] tracking-[-0.025em]">You need a buyer account</h2>
        <p className="mt-1 text-[15px] text-muted-foreground">
          The buyer always starts the deal. Log in with a buyer account or create one, and we'll
          take you straight to it.
        </p>
        <div className="mt-6 space-y-2.5">
          <Link to="/auth/login" search={{ redirect: REDIRECT } as never} className={wideGold}>
            Log in as a buyer
          </Link>
          <Link
            to="/auth/signup"
            onClick={() => {
              try {
                sessionStorage.setItem("zuno_post_auth_redirect", REDIRECT);
              } catch {
                /* storage blocked: they just land on the home page instead */
              }
            }}
            className={wideSoft.replace("bg-surface-2", "bg-background")}
          >
            Create a buyer account
          </Link>
        </div>
      </section>
    </Page>
  );
}
