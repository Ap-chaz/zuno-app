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
import { calculateFlatFee, FEE_PERCENT, MIN_FEE_KES } from "@/lib/fees";
import { kes } from "@/components/site/page/kes";
import blur from "@/assets/pages/blur-courier.webp";
import soft from "@/assets/pages/soft-seller.webp";

export const Route = createFileRoute("/for-sellers")({
  head: () => ({
    meta: [
      { title: "Zuno Escrow for sellers — win the buyers who wouldn't have paid you" },
      {
        name: "description",
        content:
          "Buyers pay into ZUNO because their money is protected. You see it's real, ship the item, and get paid when they confirm.",
      },
      {
        property: "og:title",
        content: "Zuno Escrow for sellers — win the buyers who wouldn't have paid you",
      },
      { property: "og:description", content: "You ship, the buyer confirms, ZUNO pays you." },
    ],
  }),
  component: ForSellers,
});

const STEPS: StoryStep[] = [
  {
    title: "Don't lose them at “pay first”",
    body: "They like the item, then you ask for the money and they disappear. Offer ZUNO instead. They send you the deal, and you have 48 hours to accept it.",
    onPhone: true,
  },
  {
    title: "See the money before you ship",
    body: "The buyer pays into the vault and you see it in ZUNO, so there are no fake payment screenshots to worry about. No money in the vault, no parcel.",
    stage: 2,
  },
  {
    title: "Ship it, and keep the proof",
    body: "Add the tracking number or a photo of the courier receipt. ZUNO needs one of them, and it's what protects you in a dispute.",
    stage: 3,
  },
  {
    title: "Get paid",
    body: `The money is released when the buyer approves, or when their checking time ends with no problem reported. On a ${kes(12000)} sale you receive ${kes(calculateFlatFee(12000).sellerPayout)}, after your half of the fee.`,
    stage: 5,
    onPhone: true,
  },
];

const PROBLEMS = [
  {
    title: "The buyer goes quiet",
    body: "Once they've marked the item as received, the money releases after 24 hours by default. If they never mark it, we chase them 7 days after you ship, and you're paid 48 hours later unless they report a problem.",
  },
  {
    title: "The buyer says it's wrong",
    body: "The money freezes, and you both add evidence. The terms they wrote and you accepted are on the record.",
  },
  {
    title: "You can't agree",
    body: "A person at ZUNO reviews both sides and decides, with the reasons in writing.",
  },
];

const QUESTIONS = [
  {
    q: "What if a buyer makes a false claim?",
    a: "A person at ZUNO reviews the evidence from both sides. Proof of shipment is your responsibility, so keep receipts, tracking numbers and photos.",
  },
  {
    q: "What do I need to get verified?",
    a: "Your national ID and a selfie that matches it. Registered businesses also send company registration and tax documents.",
  },
  {
    q: "What does it cost me?",
    a: `Half of the ${FEE_PERCENT}% fee (KES ${MIN_FEE_KES} at least, shared with the buyer), taken only when the deal completes and the money is released to you. If the deal is refunded, there is no fee.`,
  },
];

function ForSellers() {
  return (
    <Page>
      <Room
        photo={blur}
        title={
          <>
            Win the buyers who
            <br className="hidden sm:block" /> didn&apos;t trust you yet
          </>
        }
      >
        <p className="max-w-[44ch]">
          Plenty of chats end with &ldquo;let me think about it&rdquo;. With ZUNO, buyers can pay
          because their money is protected, and you can ship because it&apos;s already there.
        </p>
        <Actions>
          <GoldButton to="/auth/signup">Sell with ZUNO</GoldButton>
          <TextLink to="/how-it-works">See how it works</TextLink>
        </Actions>
      </Room>

      <Channels title="Keep selling where your buyers already are. Only the payment moves." />

      <DealStory
        title="Your next sale, in four steps"
        chat={[
          { text: "I love them! But I've been conned before" },
          { me: true, text: "No problem. Pay through ZUNO" },
          { me: true, text: "I only get the money after you've checked them" },
          { text: "Okay, that works. Sending the deal now" },
        ]}
        steps={STEPS}
      />

      <PhotoBanner photo={soft} title="Get verified, and buyers can see it">
        <p>
          Your national ID and a selfie that matches it are enough to start. Buyers see your status
          before they pay, so an honest seller stands out.
        </p>
        <p className="mt-6">
          <TextLink to="/auth/signup">Create a seller account</TextLink>
        </p>
      </PhotoBanner>

      <section className="b-wrap mt-24 lg:mt-36">
        <h2 className="b-h2 max-w-[16ch]">And if something goes wrong?</h2>
        <ul className="mt-10 grid gap-4 lg:mt-14 lg:grid-cols-3 lg:gap-6">
          {PROBLEMS.map((p) => (
            <li key={p.title} className="rounded-[20px] bg-surface-2 p-7 sm:p-10">
              <h3 className="b-h3 max-w-[14ch]">{p.title}</h3>
              <p className="mt-4 max-w-[52ch] text-[17px] leading-[1.65] text-muted-foreground">
                {p.body}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <FaqSection title="What sellers ask us" items={QUESTIONS} />

      <Closing
        title="Say yes to buyers you've never met"
        body="Create a seller account and get verified, so buyers can see who you are."
        cta="Get started"
        link={{ to: "/pricing", label: "See pricing" }}
      />
    </Page>
  );
}
