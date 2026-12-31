import { useState } from "react";
import type { BusinessOverview } from "@/services/business.service";
import { formatCurrency } from "@/services/transactions.service";

const date = (iso: string, options: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", ...options }).format(new Date(iso));

/** What one bar stands for: a day, the week from a day, or a month. */
export function barName(from: string, days: number) {
  if (days === 365) return date(from, { month: "long", year: "numeric" });
  const day = date(from, { day: "numeric", month: "short" });
  return days === 90 ? `Week from ${day}` : day;
}
const shortName = (from: string, days: number) =>
  days === 365
    ? date(from, { month: "short" })
    : days === 7
      ? date(from, { weekday: "short" })
      : date(from, { day: "numeric", month: "short" });

const count = (n: number) => `${n} ${n === 1 ? "sale" : "sales"}`;

/** Takings over time. Point at, tap or arrow through the bars to read one. */
export function SalesChart({
  data,
  mask,
}: {
  data: BusinessOverview;
  mask: (text: string) => string;
}) {
  const [picked, setPicked] = useState<number | null>(null);
  const { series, days } = data;
  const max = Math.max(1, ...series.map((s) => s.earned));
  const at = picked === null ? null : series[Math.min(picked, series.length - 1)];
  // Few enough names that they never touch on a phone
  const every = Math.ceil(series.length / (days === 7 ? 7 : 4));

  const point = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.floor(((e.clientX - box.left) / box.width) * series.length);
    setPicked(Math.max(0, Math.min(series.length - 1, i)));
  };
  const key = (e: React.KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!step) return;
    e.preventDefault();
    setPicked((i) =>
      i === null ? series.length - 1 : Math.max(0, Math.min(series.length - 1, i + step)),
    );
  };

  return (
    <figure>
      <p aria-live="polite" className="min-h-5 text-[13px] text-muted-foreground">
        {at ? (
          <>
            <span className="font-semibold text-foreground">{mask(formatCurrency(at.earned))}</span>
            {` · ${barName(at.from, days)} · ${count(at.sales)}`}
          </>
        ) : (
          `Best ${days === 365 ? "month" : days === 90 ? "week" : "day"}: ${mask(formatCurrency(max === 1 ? 0 : max))}`
        )}
      </p>
      <div
        role="group"
        aria-label="Money earned over time. Use the left and right arrow keys to read each bar."
        tabIndex={0}
        onPointerMove={point}
        onPointerDown={point}
        onPointerLeave={(e) => e.pointerType === "mouse" && setPicked(null)}
        onKeyDown={key}
        onBlur={() => setPicked(null)}
        className="mt-3 flex h-36 touch-pan-y items-end border-b border-foreground/20 outline-offset-4 sm:h-44"
      >
        {series.map((s, i) => (
          <span key={s.from} className="flex h-full min-w-0 flex-1 items-end justify-center px-px">
            <span
              className={
                "w-full max-w-6 rounded-t-[4px] transition-opacity " +
                (s.earned ? "bg-foreground " : "bg-foreground/15 ") +
                (picked !== null && picked !== i ? "opacity-30" : "")
              }
              style={{ height: s.earned ? `${Math.max(3, (s.earned / max) * 100)}%` : "2px" }}
            />
          </span>
        ))}
      </div>
      <div aria-hidden className="mt-2 flex text-[12px] text-muted-foreground">
        {series.map((s, i) => (
          <span key={s.from} className="relative h-4 min-w-0 flex-1">
            {i % every === 0 && (
              <span
                className={
                  "absolute whitespace-nowrap " +
                  (i === 0 && days !== 7 ? "left-0" : "left-1/2 -translate-x-1/2")
                }
              >
                {shortName(s.from, days)}
              </span>
            )}
          </span>
        ))}
      </div>
      {/* A table ignores the sr-only height, so the box around it is what hides it */}
      <div className="sr-only">
        <table>
          <caption>Money earned over time</caption>
          <tbody>
            {series.map((s) => (
              <tr key={s.from}>
                <th scope="row">{barName(s.from, days)}</th>
                <td>{mask(formatCurrency(s.earned))}</td>
                <td>{count(s.sales)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}
