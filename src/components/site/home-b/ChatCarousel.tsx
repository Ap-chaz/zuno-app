import { useEffect, useRef } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { ChatScrap, type ChatLine } from "@/components/site/home/ChatScrap";

const CHATS: { lines: ChatLine[]; note: string; title: string; body: string }[] = [
  {
    lines: [{ from: "me", text: "Sent the 12,000. Shipping today?" }],
    note: "Last seen 3 days ago",
    title: "The seller vanished",
    body: "With ZUNO, the money would still be in the vault, ready to refund.",
  },
  {
    lines: [
      { from: "me", text: "I can ship this afternoon" },
      { from: "them", text: "How do I know you're real?" },
    ],
    note: "Seen",
    title: "The honest seller lost the sale",
    body: "With ZUNO, the buyer doesn't have to take your word for it.",
  },
  {
    lines: [
      { from: "me", text: "It never arrived" },
      { from: "them", text: "I sent it. Not my problem" },
    ],
    note: "Blocked",
    title: "Nobody could settle it",
    body: "With ZUNO, a person looks at the evidence while the money waits.",
  },
  {
    lines: [
      { from: "them", text: "Pay first, then I send" },
      { from: "me", text: "Send first, then I pay" },
    ],
    note: "No reply",
    title: "Neither side would go first",
    body: "With ZUNO, nobody has to. The vault goes first.",
  },
];

export function ChatCarousel() {
  const track = useRef<HTMLUListElement>(null);
  const index = useRef(0);

  const goTo = (i: number, behavior: ScrollBehavior) => {
    const el = track.current;
    const card = el?.children[i] as HTMLElement | undefined;
    if (!el || !card) return;
    index.current = i;
    const x = card.getBoundingClientRect().left - el.getBoundingClientRect().left + el.scrollLeft;
    const wide = window.matchMedia("(min-width: 64rem)").matches;
    const inset = wide ? (el.clientWidth - card.offsetWidth) / 2 : 24;
    el.scrollTo({ left: x - inset, behavior });
  };

  // Keeps the buttons in step when someone swipes instead.
  const syncIndex = () => {
    const el = track.current;
    if (!el) return;
    const mid = el.getBoundingClientRect().left + el.clientWidth / 2;
    const gaps = [...el.children].map((c) => {
      const r = c.getBoundingClientRect();
      return Math.abs(r.left + r.width / 2 - mid);
    });
    index.current = gaps.indexOf(Math.min(...gaps));
  };

  // Wide screens open on the second chat, so there is a neighbour on both sides.
  useEffect(() => {
    if (window.matchMedia("(min-width: 64rem)").matches) goTo(1, "instant");
  }, []);

  const move = (dir: 1 | -1) => {
    const next = Math.min(Math.max(index.current + dir, 0), CHATS.length - 1);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    goTo(next, calm ? "instant" : "smooth");
  };

  return (
    <>
      <ul
        ref={track}
        onScrollEnd={syncIndex}
        tabIndex={0}
        aria-label="Chats that needed a vault"
        className="hide-scrollbar mt-14 flex snap-x snap-mandatory gap-6 overflow-x-auto px-6 [scroll-padding-inline:24px] lg:mt-20 lg:px-[max(52px,calc(50vw-344px))]"
      >
        {CHATS.map((c) => (
          <li key={c.title} className="w-[84vw] max-w-[688px] shrink-0 snap-start lg:snap-center">
            <div className="flex h-[300px] items-center rounded-[16px] bg-surface-2 px-6 sm:h-[400px] sm:px-24">
              <div className="w-full sm:scale-110">
                <ChatScrap lines={c.lines} note={c.note} />
              </div>
            </div>
            <div className="mx-auto max-w-[460px] pt-8 text-center">
              <h3 className="text-[20px] tracking-[-0.02em]">{c.title}</h3>
              <p className="mt-2 text-muted-foreground">{c.body}</p>
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-8 flex justify-center gap-3">
        <button
          type="button"
          aria-label="Previous chat"
          onClick={() => move(-1)}
          className="grid h-11 w-11 place-items-center rounded-[10px] bg-surface-2 hover:bg-border"
        >
          <ArrowLeft className="h-5 w-5" strokeWidth={1.5} />
        </button>
        <button
          type="button"
          aria-label="Next chat"
          onClick={() => move(1)}
          className="grid h-11 w-11 place-items-center rounded-[10px] bg-surface-2 hover:bg-border"
        >
          <ArrowRight className="h-5 w-5" strokeWidth={1.5} />
        </button>
      </div>
    </>
  );
}
