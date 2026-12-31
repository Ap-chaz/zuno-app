import { useState, type CSSProperties } from "react";
import { calculateFlatFee } from "@/lib/fees";

const STEPS = [500, 1000, 2500, 5000, 12000, 25000, 50000, 100000, 250000, 500000, 1000000];
const kes = (n: number) => `KES ${n.toLocaleString("en-KE")}`;

export function FeeSlider() {
  const [i, setI] = useState(4);
  const f = calculateFlatFee(STEPS[i]);
  const rows = [
    ["Buyer's half of the fee", kes(f.buyerFeeShare)],
    ["Seller's half of the fee", kes(f.sellerFeeShare)],
    ["Buyer pays", kes(f.buyerDeposit)],
    ["Seller receives", kes(f.sellerPayout)],
  ];
  return (
    <div className="rounded-[28px] bg-white p-6 text-[var(--room-navy)] sm:p-10">
      <label htmlFor="c-price" className="text-[16px] text-muted-foreground">
        Agreed price
      </label>
      <output
        htmlFor="c-price"
        className="mt-1 block text-[clamp(2.25rem,8vw,3.5rem)] font-medium leading-tight tracking-[-0.03em] tabular-nums"
      >
        {kes(f.itemPrice)}
      </output>
      <input
        id="c-price"
        type="range"
        min={0}
        max={STEPS.length - 1}
        step={1}
        value={i}
        aria-valuetext={kes(f.itemPrice)}
        onChange={(e) => setI(Number(e.target.value))}
        className="c-range mt-6 w-full"
        style={{ "--fill": `${(i / (STEPS.length - 1)) * 100}%` } as CSSProperties}
      />
      <dl className="mt-8">
        {rows.map(([k, v], r) => (
          <div
            key={k}
            className={
              "flex justify-between gap-4 border-t border-border py-4 text-[17px] " +
              (r > 1 ? "font-semibold" : "")
            }
          >
            <dt>{k}</dt>
            <dd className="tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
