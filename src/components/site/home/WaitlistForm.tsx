import { useState, type FormEvent } from "react";
import { waitlistService } from "@/services/waitlist.service";

type Status = "idle" | "sending" | "joined" | "failed";

export function WaitlistForm({ tone = "dark" }: { tone?: "dark" | "light" }) {
  const light = tone === "light";
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<Status>("idle");

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (status === "sending" || !email.trim()) return;
    setStatus("sending");
    try {
      await waitlistService.join(email);
      setStatus("joined");
    } catch {
      setStatus("failed");
    }
  }

  if (status === "joined") {
    return (
      <p
        role="status"
        className={"mt-8 font-semibold " + (light ? "text-foreground" : "text-white")}
      >
        You&apos;re on the list — we&apos;ll email you when your spot opens up.
      </p>
    );
  }

  return (
    <form onSubmit={onSubmit} className={"mt-8 max-w-[440px] " + (light ? "" : "mx-auto")}>
      <div className="flex flex-col gap-3 sm:flex-row">
        <label htmlFor="waitlist-email" className="sr-only">
          Email address
        </label>
        <input
          id="waitlist-email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (status === "failed") setStatus("idle");
          }}
          aria-invalid={status === "failed"}
          aria-describedby={status === "failed" ? "waitlist-error" : undefined}
          placeholder="Email"
          className={
            "h-14 w-full border px-6 text-base font-medium outline-none sm:flex-1 " +
            (light
              ? "rounded-[14px] border-border bg-background text-foreground placeholder:text-muted-foreground focus:border-foreground"
              : "rounded-full border-white/20 bg-white/10 text-white placeholder:text-white/70 focus:border-primary focus:bg-white/15 sm:h-12")
          }
        />
        <button
          type="submit"
          disabled={status === "sending"}
          className={
            "h-14 shrink-0 px-6 text-base transition-transform hover:opacity-90 active:scale-[0.98] disabled:opacity-60 " +
            (light
              ? "rounded-[14px] bg-foreground font-medium text-background"
              : "rounded-full bg-primary font-semibold text-primary-foreground sm:h-12 sm:text-[15px]")
          }
        >
          {status === "sending" ? "Joining…" : "Join the list"}
        </button>
      </div>
      {status === "failed" && (
        <p
          id="waitlist-error"
          role="alert"
          className={"mt-4 text-sm " + (light ? "text-foreground" : "text-white")}
        >
          We couldn&apos;t add you just now, so your email wasn&apos;t saved. Try again, or create
          an account below.
        </p>
      )}
    </form>
  );
}
