import { createFileRoute, Link } from "@tanstack/react-router";
import { Camera, Check, Clock, IdCard, ShieldAlert } from "lucide-react";
import { getKycStatus } from "@/lib/zuno-kyc";
import { Circle, Heading, Page, sandBox, Tag, wideGold } from "@/components/zuno/dash/ui";

export const Route = createFileRoute("/app/verification")({
  head: () => ({ meta: [{ title: "Verification — ZUNO" }] }),
  component: () => <VerificationPage backTo="/app/account" />,
});

export function VerificationPage({ backTo = "/app/account" }: { backTo?: string }) {
  const status = getKycStatus();

  const view = {
    verified: {
      icon: Check,
      title: "You're verified",
      text: "We've checked your ID and your selfie. There's nothing more to do.",
    },
    pending: {
      icon: Clock,
      title: "We're checking your details",
      text: "This usually takes under 24 hours. We'll let you know.",
    },
    unverified: {
      icon: ShieldAlert,
      title: "Verify your identity",
      text: "You need this before you can make or receive protected payments.",
    },
  }[status === "verified" || status === "pending" ? status : "unverified"];
  const word =
    status === "verified" ? "Done" : status === "pending" ? "Being checked" : "Not started";

  return (
    <Page title="Identity check" back={backTo}>
      <div className="max-w-[620px]">
        <section className={sandBox}>
          <Circle icon={view.icon} tone={status === "verified" ? "gold" : "white"} />
          <h2 className="mt-5 text-[18px] tracking-[-0.025em]">{view.title}</h2>
          <p className="mt-1 text-[15px] text-muted-foreground">{view.text}</p>
          {status !== "verified" && status !== "pending" && (
            <Link to="/auth/kyc" className={wideGold + " mt-6"}>
              Start now
            </Link>
          )}
        </section>
        <Heading>What we check</Heading>
        <ul className="mt-2">
          {[
            { icon: IdCard, title: "National ID" },
            { icon: Camera, title: "Selfie that matches your ID" },
          ].map((step) => (
            <li key={step.title} className="flex items-center gap-4 py-3">
              <Circle icon={step.icon} />
              <span className="min-w-0 flex-1 text-[15px] font-semibold">{step.title}</span>
              <Tag>{word}</Tag>
            </li>
          ))}
        </ul>
      </div>
    </Page>
  );
}
