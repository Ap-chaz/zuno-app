export type ChatLine = { from: "me" | "them"; text: string };

/* A torn-off piece of the chat where the deal went wrong. Decorative:
   the tile's own title and body carry the meaning. */
export function ChatScrap({ lines, note }: { lines: ChatLine[]; note: string }) {
  return (
    <div aria-hidden className="flex h-[150px] flex-col justify-start gap-2">
      {lines.map((l) => (
        <span
          key={l.text}
          className={
            "w-fit max-w-[85%] rounded-[18px] px-4 py-2 text-[15px] leading-snug " +
            (l.from === "me"
              ? "self-end rounded-br-[4px] bg-foreground text-background"
              : "self-start rounded-bl-[4px] bg-surface text-foreground")
          }
        >
          {l.text}
        </span>
      ))}
      <span className="self-end font-mono text-[12px] text-muted-foreground">{note}</span>
    </div>
  );
}
