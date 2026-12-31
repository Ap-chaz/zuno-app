import { useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Check } from "lucide-react";
import { DEMO_ORDER, DEMO_SESSION } from "@/services/checkout.service";
import { kes } from "./kes";

/** A pretend shop with the real button. The checkout opens in a window, just as it does on a real shop. */
export function CheckoutDemo() {
  const [open, setOpen] = useState(false);
  const [paid, setPaid] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    if (!open) return;
    const hear = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frame.current?.contentWindow) return;
      if (e.data?.source !== "zuno-checkout") return;
      if (e.data.event === "complete") setPaid(true);
      if (e.data.event === "close") setOpen(false);
    };
    window.addEventListener("message", hear);
    return () => window.removeEventListener("message", hear);
  }, [open]);

  return (
    <div className="rounded-[20px] border border-border">
      <p className="border-b border-border px-6 py-4 text-[14px] text-muted-foreground">
        A pretend shop
      </p>
      <div className="p-6 sm:p-8">
        <h3 className="text-[22px] leading-snug tracking-[-0.02em]">{DEMO_ORDER.item}</h3>
        <p className="mt-1 text-[18px] tabular-nums text-muted-foreground">
          {kes(DEMO_ORDER.price)}
        </p>
        <Dialog.Root
          open={open}
          onOpenChange={(next) => {
            if (next) setPaid(false);
            setOpen(next);
          }}
        >
          <Dialog.Trigger className="mt-8 inline-flex min-h-[52px] items-center rounded-full bg-primary px-7 py-2 font-semibold text-[var(--room-navy)] transition-opacity hover:opacity-90">
            Pay safely with ZUNO
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-[90] bg-[rgba(15,20,35,.55)]" />
            <Dialog.Content
              aria-describedby={undefined}
              className="fixed inset-0 z-[91] overflow-hidden bg-background sm:inset-auto sm:left-1/2 sm:top-1/2 sm:h-[min(760px,92vh)] sm:w-[460px] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[20px]"
            >
              <Dialog.Title className="sr-only">Demo checkout</Dialog.Title>
              <iframe
                ref={frame}
                src={`/checkout/${DEMO_SESSION}?embed=1`}
                title="Demo checkout"
                className="h-full w-full border-0"
              />
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
        <p role="status" className="mt-5 min-h-6 text-[15px] text-muted-foreground">
          {paid ? (
            <span className="inline-flex items-center gap-2 font-medium text-foreground">
              <Check aria-hidden className="h-5 w-5 text-[var(--gold-text)]" /> Order paid. The shop
              hears about it straight away.
            </span>
          ) : (
            "Type any name, number and email. Nothing you type is sent."
          )}
        </p>
      </div>
    </div>
  );
}
