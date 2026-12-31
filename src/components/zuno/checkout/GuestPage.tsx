import type { ReactNode } from "react";
import { ArrowLeft, BadgeCheck, X } from "lucide-react";
import { Logo } from "@/components/zuno/Logo";
import { SUPPORT_EMAIL, SUPPORT_MAILTO } from "@/lib/support";

const round =
  "grid h-11 w-11 place-items-center rounded-full bg-surface-2 transition-opacity hover:opacity-80";

/** The frame around pages for shoppers who have no ZUNO account. */
export function GuestPage({
  title,
  back,
  onClose,
  test,
  children,
}: {
  title: string;
  /** Address of the store, for the back arrow. */
  back?: string | null;
  /** Given when the page sits in a window on the store's own site. */
  onClose?: () => void;
  test?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      data-app-shell
      className="min-h-dvh overflow-x-hidden bg-background text-foreground"
    >
      <div className="mx-auto max-w-[520px] px-5 pb-10 pt-5 sm:px-6">
        <header className="flex min-h-11 items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {back && (
              <a href={back} aria-label="Back to the store" className={round}>
                <ArrowLeft className="h-5 w-5" aria-hidden />
              </a>
            )}
            <Logo size={24} />
          </div>
          {onClose && (
            <button type="button" onClick={onClose} aria-label="Close" className={round}>
              <X className="h-5 w-5" aria-hidden />
            </button>
          )}
        </header>
        <main>
          <h1 className="mt-6 text-[22px] leading-tight tracking-[-0.03em]">{title}</h1>
          {test && (
            <p className="mt-2 text-[14px] text-muted-foreground">
              This is a test. No money moves and no phone rings.
            </p>
          )}
          <div className="mt-5">{children}</div>
        </main>
        <footer className="mt-10 text-[13px] text-muted-foreground">
          Need help?{" "}
          <a
            href={SUPPORT_MAILTO}
            className="font-medium text-foreground underline underline-offset-4"
          >
            {SUPPORT_EMAIL}
          </a>
        </footer>
      </div>
    </div>
  );
}

export function SellerName({ seller }: { seller: { name: string; verified: boolean } }) {
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-1.5">
      <span className="min-w-0 break-words">{seller.name}</span>
      {seller.verified && (
        <BadgeCheck
          className="h-4 w-4 shrink-0 text-gold"
          aria-label="Identity checked by ZUNO"
        />
      )}
    </span>
  );
}

export const panel = "rounded-[16px] border border-border p-5";
