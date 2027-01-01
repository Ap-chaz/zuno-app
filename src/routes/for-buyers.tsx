import { createFileRoute } from "@tanstack/react-router";
import {
  Actions,
  Channels,
  Closing,
  FaqSection,
  GoldButton,
  Page,
  PhotoBanner,
  Room,
  TextLink,
} from "@/components/site/page/parts";
import { DealStory, type StoryStep } from "@/components/site/page/DealStory";
import { calculateFlatFee } from "@/lib/fees";
import { kes } from "@/components/site/page/kes";
import blur from "@/assets/pages/blur-buyer.webp";
import soft from "@/assets/pages/soft-handover.webp";

export const Route = createFileRoute("/for-buyers")({
  head: () => ({
    meta: [
      { title: "Zuno Escrow for buyers — stop sending money to strangers" },
      {
        name: "description",
        content:
          "Buy from online sellers you've never met. ZUNO holds your money until the item is in your hands and confirmed working.",
      },
      { property: "og:title", content: "Zuno Escrow for buyers — stop sending money to strangers" },
      {
        property: "og:description",
        content:
          "Your money sits in a segregated Zuno Escrow account until you say the deal is done.",
      },
    ],
  }),
  component: ForBuyers,
});

const STEPS: StoryStep[] = [
  {
    title: "Agree it in chat, as you always do",
    body: "Settle the item and the price. Then send the seller a ZUNO deal instead of money. They accept your description in writing before you pay.",
    onPhone: true,
  },
  {
    title: "Pay into the vault",
    body: `You see the full cost first. On a ${kes(12000)} item you pay ${kes(calculateFlatFee(12000).buyerDeposit)}, which includes your half of the fee. Approve the M\u2060-\u2060Pesa prompt and the money is held.`,
    stage: 2,
  },
  {
    title: "Wait for the item",
    body: "The seller has to add a tracking number or a photo of the courier receipt. You can see it on your order.",
    stage: 3,
  },
  {
    title: "Look at it first. Then they get paid.",
    body: "Mark it as received and you have 24 hours by default to check it. Approve it, or report a problem and the money freezes where it is.",
    stage: 4,
    onPhone: true,
  },
];

const QUESTIONS = [
  {
    q: "What if the seller never ships?",
    a: "Open a dispute. Your money stays in the vault, and the seller has 48 hours to show proof of shipment. Without it, ZUNO refunds you in full.",
  },
  {
    q: "What if I forget to confirm?",
    a: "Once you mark the item as received, you have 24 hours by default to check it. If you don't mark it, we message you 7 days after it was shipped and give you 48 hours to report a problem. If you say nothing in that time, the seller is paid.",
  },
  {
    q: "What if I confirm too early?",
    a: "Once you confirm and the money is released, ZUNO can't reverse the payout. Check the item first, then confirm.",
  },
  {
    q: "How do I know the seller is real?",
    a: "Sellers go through a national ID check and a selfie match. Each one shows as unverified, pending or verified, so you can see their status before you pay.",
  },
];

function ForBuyers() {
  return (
    <Page>
      <Room
        photo={blur}
        title={
          <>
            Pay sellers you&apos;ve
            <br /> never met, safely
          </>
        }
      >
        <p className="max-w-[44ch]">
          Sending money to a stranger is a gamble. With ZUNO, the seller can see your payment is
          real, but can&apos;t touch it until you&apos;ve had time to check the item.
        </p>
        <Actions>
          <GoldButton to="/auth/signup">Buy with ZUNO</GoldButton>
          <TextLink to="/how-it-works">See how it works</TextLink>
        </Actions>
      </Room>

      <Channels title="For the things you find in chats, posts and lives" />

      <DealStory
        title="Your next purchase, in four steps"
        chat={[
          { me: true, text: "Are the brown boots still there? Size 42" },
          { text: "Yes, 12,000. Send the money and I'll ship today" },
          { me: true, text: "I'll pay through ZUNO. You'll see the money before you ship" },
          { text: "Sawa, send me the deal" },
        ]}
        steps={STEPS}
      />

      <PhotoBanner photo={soft} title="If it never ships, you get your money back">
        <p>
          Open a dispute and the money stays in the vault. The seller has 48 hours to show proof of
          shipment. Without it, ZUNO refunds you in full.
        </p>
        <p className="mt-6">
          <TextLink to="/dispute-policy">Read the dispute policy</TextLink>
        </p>
      </PhotoBanner>

      <FaqSection title="Before you pay" items={QUESTIONS} />

      <Closing
        title="Buy the thing. Skip the worry."
        body="Create an account, then ask your seller to do the deal through ZUNO."
        cta="Get started"
        link={{ to: "/security", label: "How we protect your money" }}
      />
    </Page>
  );
}
