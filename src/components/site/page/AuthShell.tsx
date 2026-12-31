import { useSyncExternalStore, type InputHTMLAttributes, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { ChevronLeft, Loader2 } from "lucide-react";
import { Logo } from "@/components/zuno/Logo";

/* Sign in, sign up, password reset and verification share this frame:
   the form on the left, one real photo on the right on larger screens. */
export function AuthShell({
  title,
  intro,
  back,
  photo,
  photoPosition = "50% 50%",
  width = "wide",
  children,
}: {
  title: string;
  intro?: ReactNode;
  back?: string;
  /** Leave out for long forms, which then sit alone in the middle. */
  photo?: string;
  photoPosition?: string;
  /** Without a photo: "narrow" suits a few fields, "wide" a long form. */
  width?: "narrow" | "wide";
  children: ReactNode;
}) {
  return (
    <div
      className={
        "zuno-public zuno-site zuno-b grid min-h-dvh bg-background text-foreground " +
        (photo ? "lg:grid-cols-2" : "")
      }
    >
      <div className="flex flex-col px-6 pb-10 sm:px-10">
        <header className="flex h-20 items-center justify-between">
          <Link to="/" aria-label="ZUNO home" className="-ml-2">
            <Logo size={40} />
          </Link>
          {back && (
            <Link
              to={back}
              className="inline-flex h-11 items-center gap-1 text-[15px] font-medium text-muted-foreground hover:text-foreground"
            >
              <ChevronLeft className="h-4 w-4" /> Back
            </Link>
          )}
        </header>
        <main
          className={
            "mx-auto w-full pt-8 lg:my-auto lg:pb-16 lg:pt-4 " +
            (photo || width === "narrow" ? "max-w-[420px]" : "max-w-[640px]")
          }
        >
          <h1 className="text-[26px] leading-[1.2] tracking-[-0.03em] sm:text-[28px]">{title}</h1>
          {intro && <div className="mt-2 text-[15px] text-muted-foreground">{intro}</div>}
          <div className="mt-7">{children}</div>
        </main>
      </div>
      {photo && (
        <div className="hidden p-4 pl-0 lg:block">
          <div className="sticky top-4 h-[calc(100dvh-2rem)] overflow-hidden rounded-[24px] bg-[var(--room-navy)] text-white">
            <img
              src={photo}
              alt=""
              className="absolute inset-0 h-full w-full object-cover"
              style={{ objectPosition: photoPosition }}
            />
            <div
              aria-hidden
              className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent"
            />
            <p className="absolute inset-x-10 bottom-10 max-w-[18ch] text-[24px] font-semibold leading-[1.25] tracking-[-0.025em]">
              We hold the money until it arrives.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export const inputBox = (error?: boolean) =>
  "flex h-12 items-center gap-3 rounded-[12px] border bg-background px-3.5 transition-[border-color,box-shadow] focus-within:border-foreground focus-within:ring-1 focus-within:ring-foreground " +
  (error ? "border-destructive" : "border-foreground/20");

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  hint?: string;
  trailing?: ReactNode;
  /** A small link on the label's line, such as "Forgot password?". */
  aside?: ReactNode;
}

/** A labelled input. Works with react-hook-form's register(). */
export function TextField({ label, error, hint, trailing, aside, ...input }: TextFieldProps) {
  return (
    <div className="relative">
      <label className="block">
        <span className="mb-1.5 block text-[14px] font-medium">{label}</span>
        <span className={inputBox(Boolean(error))}>
          <input
            {...input}
            aria-invalid={Boolean(error)}
            className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted-foreground/70 sm:text-[15px]"
          />
          {trailing}
        </span>
      </label>
      {aside && <div className="absolute right-0 top-0 text-[14px] leading-[1.5]">{aside}</div>}
      {error ? (
        <p role="alert" className="mt-1.5 text-[13px] text-destructive">
          {error}
        </p>
      ) : (
        hint && <p className="mt-1.5 text-[13px] text-muted-foreground">{hint}</p>
      )}
    </div>
  );
}

const noSubscribe = () => () => {};

/**
 * Stays off until the page's code is running. Pressed earlier, the browser would
 * submit the form itself, and a password could end up in the web address.
 */
export function SubmitButton({
  busy,
  children,
  onClick,
  type = "submit",
}: {
  busy: boolean;
  children: ReactNode;
  onClick?: () => void;
  type?: "submit" | "button";
}) {
  const ready = useSyncExternalStore(
    noSubscribe,
    () => true,
    () => false,
  );
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={busy || !ready}
      className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-primary text-[15px] font-semibold text-[var(--room-navy)] transition-opacity hover:opacity-90 disabled:opacity-60"
    >
      {busy && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}
