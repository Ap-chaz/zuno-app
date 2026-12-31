import { Link } from "@tanstack/react-router";

export type Look = "a" | "b" | "c";

const OPTIONS: { label: string; look: Look }[] = [
  { label: "A", look: "a" },
  { label: "B", look: "b" },
  { label: "C", look: "c" },
];

/* Development only: flips the homepage between the design options. */
export function LookSwitcher({ look }: { look?: Look }) {
  return (
    <div
      role="group"
      aria-label="Design option"
      className="fixed bottom-5 left-5 z-40 flex items-center gap-1 rounded-full bg-black p-1 text-sm font-medium text-white ring-1 ring-white/25"
    >
      <span className="pl-3 pr-1">Option</span>
      {OPTIONS.map((o) => (
        <Link
          key={o.label}
          to="/"
          search={{ look: o.look }}
          aria-current={o.look === look ? "true" : undefined}
          className={
            "grid h-9 w-9 place-items-center rounded-full " +
            (o.look === look ? "bg-white text-black" : "hover:bg-white/15")
          }
        >
          {o.label}
        </Link>
      ))}
    </div>
  );
}
