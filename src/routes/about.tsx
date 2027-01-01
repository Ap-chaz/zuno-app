import { createFileRoute } from "@tanstack/react-router";
import {
  Actions,
  Closing,
  GoldButton,
  Page,
  PhotoStory,
  Room,
  TextLink,
} from "@/components/site/page/parts";
import blur from "@/assets/pages/blur-parcel.webp";
import market from "@/assets/pages/market-seller.webp";
import alvan from "@/assets/team/alvan.webp";
import benson from "@/assets/team/benson.webp";
import chris from "@/assets/team/chris.webp";
import prince from "@/assets/team/prince.webp";

export const Route = createFileRoute("/about")({
  head: () => ({
    meta: [
      { title: "About — Zuno Escrow" },
      {
        name: "description",
        content:
          "ZUNO holds the money so neither side of a deal has to move first. Here's the story and the mission behind it.",
      },
      { property: "og:title", content: "About — Zuno Escrow" },
      { property: "og:description", content: "The story and mission behind Zuno Escrow." },
    ],
  }),
  component: About,
});

const TEAM = [
  {
    name: "Alvan Peter Nyakundi",
    role: "Founder and Chief Executive Officer",
    bio: "Sets the vision, and holds the company to the same standard as the escrow: no shortcuts.",
    photo: alvan,
  },
  {
    name: "Benson Mose",
    role: "Technical Lead",
    bio: "Builds and maintains the systems that hold funds safely at every step of a deal, from first payment to final release.",
    photo: benson,
  },
  {
    name: "Prince Jeremiah Wanyama",
    role: "Software Engineer",
    bio: "Focused on making ZUNO fast, reliable and simple to use for buyers and sellers.",
    photo: prince,
  },
  {
    name: "Chris Kamau",
    role: "Marketing",
    bio: "Gets the word out to buyers and sellers who are tired of trading on trust alone, and tells ZUNO's story honestly.",
    photo: chris,
  },
];

function About() {
  return (
    <Page>
      <Room
        photo={blur}
        title={
          <>
            Someone always
            <br /> has to go first
          </>
        }
      >
        <p className="max-w-[44ch]">
          We make sure it isn&apos;t you. ZUNO is the neutral third party that holds the money until
          both sides have done their part.
        </p>
        <Actions>
          <GoldButton to="/auth/signup">Get started</GoldButton>
          <TextLink to="/how-it-works">See how it works</TextLink>
        </Actions>
      </Room>

      <section className="b-wrap mt-16 lg:mt-24">
        <PhotoStory
          photo={market}
          alt="A woman selling goods from a tray at a busy open-air market"
          position="58% 50%"
          title="It started with too many Kenyan sellers getting scammed on WhatsApp"
        >
          <p>
            Too many online sales here fall apart because neither side wants to make the first move.
            Buyers get scammed. Honest sellers lose out to people who already have a following.
          </p>
          <p className="mt-5">
            Alvan Peter Nyakundi started ZUNO to change that. We hold the money, so you can trade
            with strangers the way you&apos;d trade with family.
          </p>
        </PhotoStory>
      </section>

      <section className="b-wrap mt-4 grid gap-4 md:grid-cols-2 lg:mt-6 lg:gap-6">
        {[
          [
            "Our mission",
            "Make online commerce safer for everyone",
            "A trusted space where people can buy, sell and transact with confidence.",
          ],
          [
            "Our vision",
            "Become Africa's most trusted name in digital trade",
            "Where every transaction, big or small, happens without fear.",
          ],
        ].map(([label, title, body]) => (
          <div key={label} className="flex flex-col rounded-[20px] bg-surface-2 p-7 sm:p-10">
            <p className="text-muted-foreground">{label}</p>
            <h2 className="b-h3 mt-3 max-w-[20ch]">{title}</h2>
            <p className="mt-auto max-w-[42ch] pt-10 text-[17px] leading-[1.6] text-muted-foreground">
              {body}
            </p>
          </div>
        ))}
      </section>

      <section className="b-wrap mt-24 lg:mt-36">
        <h2 className="b-h2 max-w-[16ch]">The four people behind ZUNO</h2>
        <ul className="mt-10 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:mt-14 lg:grid-cols-4">
          {TEAM.map((m) => (
            <li key={m.name}>
              <img
                src={m.photo}
                alt={m.name}
                width={720}
                height={900}
                loading="lazy"
                className="aspect-square w-full rounded-[20px] border border-border object-cover object-top sm:aspect-[4/5]"
              />
              <h3 className="mt-5 text-[19px] tracking-[-0.015em]">{m.name}</h3>
              <p className="mt-0.5 text-[15px] text-[var(--gold-text)]">{m.role}</p>
              <p className="mt-3 text-[15px] leading-[1.6] text-muted-foreground">{m.bio}</p>
            </li>
          ))}
        </ul>
      </section>

      <Closing
        title="Hold the money. Not the risk."
        body="Questions, ideas, or a story about a deal that went wrong? Send us a message."
        cta="Get started"
        link={{ to: "/help", label: "Talk to us" }}
      />
    </Page>
  );
}
