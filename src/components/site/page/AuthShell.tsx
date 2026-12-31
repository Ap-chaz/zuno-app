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
  children,
}: {
  title: string;
  intro?: ReactNode;
  back?: string;
  /** Leave out for long forms, which then sit alone in the middle. */
  photo?: string;
  photoPosition?: string;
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
            (photo ? "max-w-[420px]" : "max-w-[640px]")
          }
        >
          <h1 className="b-h2">{title}</h1>
          {intro && <div className="mt-3 text-muted-foreground">{intro}</div>}
          <div className="mt-8">{children}</div>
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
            <p className="b-h3 absolute inset-x-10 bottom-10 max-w-[16ch] font-semibold">
              We hold the money until it arrives.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

export const inputBox = (error?: boolean) =>
  "flex h-14 items-center gap-3 rounded-[14px] border bg-background px-4 transition-colors focus-within:border-foreground " +
  (error ? "border-destructive" : "border-border");

interface TextFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  error?: string;
  trailing?: ReactNode;
}

/** A labelled input. Works with react-hook-form's register(). */
export function TextField({ label, error, trailing, ...input }: TextFieldProps) {
  return (
    <div>
      <label className="block">
        <span className="mb-2 block text-[15px] font-medium">{label}</span>
        <span className={inputBox(Boolean(error))}>
          <input
            {...input}
            aria-invalid={Boolean(error)}
            className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none placeholder:text-muted-foreground"
          />
          {trailing}
        </span>
      </label>
      {error && (
        <p role="alert" className="mt-1.5 text-[14px] text-destructive">
          {error}
        </p>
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
      className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-primary text-[16px] font-semibold text-[var(--room-navy)] transition-opacity hover:opacity-90 disabled:opacity-60"
    >
      {busy && <Loader2 className="h-4 w-4 animate-spin" />}
      {children}
    </button>
  );
}
