import { useEffect, useRef, useState, type ReactNode } from "react";
import { Chat, DealCard } from "@/components/site/page/deal";

export type StoryStep = {
  title: string;
  body: string;
  /** Example deal stage to show. The first step shows the chat instead. */
  stage?: number;
  /** Phones show the example under these steps only, to keep the page short. */
  onPhone?: boolean;
};

/** One deal from chat to payout. On large screens the example beside the text
    stays in view and changes with the step being read. */
export function DealStory({
  title,
  chat: lines,
  steps,
}: {
  title: string;
  chat: { me?: boolean; text: string }[];
  steps: StoryStep[];
}) {
  const chat = <Chat lines={lines} />;
  const list = useRef<HTMLOListElement>(null);
  const [at, setAt] = useState(0);

  useEffect(() => {
    const items = Array.from(list.current?.children ?? []);
    const seen = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setAt(items.indexOf(e.target));
        // Jumping back above the steps skips them all, so start again from the first.
        const top = list.current?.getBoundingClientRect().top ?? 0;
        if (top > window.innerHeight / 2) setAt(0);
      },
      { rootMargin: "-50% 0px -50% 0px" },
    );
    items.forEach((el) => seen.observe(el));
    return () => seen.disconnect();
  }, []);

  return (
    <section className="b-wrap mt-16 lg:mt-24">
      <h2 className="b-h2 max-w-[18ch]">{title}</h2>
      <div className="mt-10 lg:mt-6 lg:grid lg:grid-cols-2 lg:gap-20">
        <ol ref={list}>
          {steps.map((s, i) => (
            <li
              key={s.title}
              className="border-t border-border py-8 first:border-t-0 first:pt-0 md:grid md:grid-cols-2 md:gap-x-10 lg:flex lg:min-h-[17rem] lg:flex-col lg:justify-center lg:border-t-0 lg:py-8 lg:first:pt-8"
            >
              <div>
                <span aria-hidden className="text-[20px] font-medium text-[var(--gold-text)]">
                  {i + 1}
                </span>
                <h3
                  className={
                    "b-h3 mt-3 max-w-[18ch] transition-colors duration-300 " +
                    (i === at ? "" : "lg:text-muted-foreground")
                  }
                >
                  {s.title}
                </h3>
              </div>
              <p className="mt-4 md:mt-[2.625rem] lg:mt-4 max-w-[46ch] text-[17px] leading-[1.65] text-muted-foreground">
                {s.body}
              </p>
              {s.onPhone && (
                <div className="mt-8 md:col-span-2 lg:hidden">
                  {s.stage === undefined ? (
                    chat
                  ) : (
                    <Example>
                      <DealCard stage={s.stage} className="w-full max-w-[420px]" />
                    </Example>
                  )}
                </div>
              )}
            </li>
          ))}
        </ol>
        <div aria-hidden className="hidden lg:block">
          <div className="sticky top-[max(7rem,calc(50svh-15rem))] grid h-[30rem] rounded-[20px] bg-surface-2">
            <Layer on={at === 0}>{chat}</Layer>
            <Layer on={at > 0}>
              <DealCard stage={steps[at].stage ?? 2} className="w-full max-w-[420px]" />
            </Layer>
          </div>
        </div>
      </div>
    </section>
  );
}

function Example({ children }: { children: ReactNode }) {
  return (
    <div className="grid place-items-center rounded-[16px] bg-surface-2 px-4 py-8 sm:p-14">
      {children}
    </div>
  );
}

function Layer({ on, children }: { on: boolean; children: ReactNode }) {
  return (
    <div
      className={
        "col-start-1 row-start-1 grid place-items-center px-6 transition-opacity duration-500 " +
        (on ? "opacity-100" : "opacity-0")
      }
    >
      {children}
    </div>
  );
}
