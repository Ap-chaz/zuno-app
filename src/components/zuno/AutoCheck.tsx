import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Check, Clock, IdCard, Loader2, ScanFace, Sun, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { AuthShell, SubmitButton } from "@/components/site/page/AuthShell";
import { Checkbox } from "@/components/ui/checkbox";
import { useAuth } from "@/hooks/useAuth";
import { ApiError, errorMessage } from "@/lib/api/client";
import { safePath } from "@/lib/safe-path";
import { consumeKycIntent, setKycIntent } from "@/lib/zuno-kyc";
import { homeFor } from "@/lib/zuno-role";
import { authService, type KycCheck } from "@/services/auth.service";

const ASK_EVERY_MS = 3500;
const ASK_TIMES = 15;

const needed: { icon: LucideIcon; title: string; text: string }[] = [
  { icon: IdCard, title: "Your ID", text: "The real card or passport, not a photo of it" },
  { icon: ScanFace, title: "Your face", text: "A quick selfie to match with your ID" },
  {
    icon: Sun,
    title: "No glare",
    text: "Turn off the flash and make sure your face on the card is clear",
  },
];

/**
 * The automatic ID and selfie check, done on Didit's page. The result always comes from our own
 * server, never from the address Didit sends people back to.
 */
export function AutoCheck({
  redirect,
  returned,
  onByHand,
}: {
  redirect: string | null;
  returned: boolean;
  onByHand: () => void;
}) {
  const navigate = useNavigate();
  const { user, refresh } = useAuth();
  const [result, setResult] = useState<KycCheck>();
  const [asked, setAsked] = useState(0);
  const [agree, setAgree] = useState(false);
  const [starting, setStarting] = useState(false);
  const byHand = useRef(onByHand);
  byHand.current = onByHand;

  const settled = result && (result.status === "verified" || result.status === "pending");
  // Back from Didit, but the answer isn't in yet
  const waiting = returned && !settled && (!result?.check || result.check.state === "OPEN");

  useEffect(() => {
    let current = true;
    const look = async () => {
      try {
        const now = await authService.kycStatus();
        if (!current) return;
        // Someone already checked or waiting still sees their result when automatic checks are off
        if (!now.automatic && now.status !== "verified" && now.status !== "pending")
          return byHand.current();
        setResult(now);
      } catch {
        // The next try may work. If the very first one fails, the photo form still does.
        if (current && asked === 0 && !returned) return byHand.current();
      }
      if (current) setAsked((n) => n + 1);
    };
    if (asked === 0) void look();
    else if (waiting && asked < ASK_TIMES) {
      const timer = setTimeout(look, ASK_EVERY_MS);
      return () => {
        current = false;
        clearTimeout(timer);
      };
    }
    return () => {
      current = false;
    };
  }, [asked, waiting, returned]);

  const verified = result?.status === "verified";
  useEffect(() => {
    if (verified) void refresh().catch(() => {});
  }, [verified, refresh]);

  const begin = async () => {
    if (!agree) return toast.error("Tick the box to agree first.");
    setStarting(true);
    try {
      if (redirect) setKycIntent(redirect); // they come back here on a fresh page
      window.location.assign(await authService.startKycCheck());
    } catch (e) {
      setStarting(false);
      if (e instanceof ApiError && e.code === "SEND_PHOTOS") {
        toast.info(e.message);
        onByHand();
      } else toast.error(errorMessage(e));
    }
  };

  const home = homeFor(user?.role);
  const goOn = () =>
    navigate({ to: (redirect || safePath(consumeKycIntent()) || home) as never, replace: true });

  if (!result && !returned) return null;

  if (waiting)
    return asked < ASK_TIMES ? (
      <Outcome icon={Loader2} spin title="Checking your ID" text="This takes a few seconds." />
    ) : (
      <Outcome
        icon={Clock}
        title="Still checking"
        text="It's taking longer than usual. You can carry on: we'll tell you in your notifications."
        action="Continue"
        onAction={goOn}
      />
    );
  if (verified)
    return (
      <Outcome
        icon={Check}
        gold
        title="You're verified"
        text="Your ID check passed. You can now buy and sell with protected payments."
        action="Continue"
        onAction={goOn}
      />
    );
  if (result?.status === "pending")
    return (
      <Outcome
        icon={Clock}
        title="Our team is checking your ID"
        text="This usually takes under 24 hours. We'll tell you in your notifications."
        action="Continue"
        onAction={goOn}
      />
    );

  const problem =
    result?.check?.state === "DECLINED" ? result.check.reason : result?.rejectionReason;
  return (
    <AuthShell
      title="Verify your identity"
      intro="So buyers and sellers know who they are dealing with. It takes about two minutes."
      back={redirect ?? home}
      width="narrow"
    >
      {problem && (
        <div role="status" className="mb-6 rounded-[14px] bg-surface-2 p-4 text-[14px]">
          <p className="font-semibold">Your last check didn't go through</p>
          <p className="mt-1 text-muted-foreground">{problem}</p>
        </div>
      )}
      <ul className="space-y-4">
        {needed.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex items-center gap-4">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-surface-2">
              <Icon className="h-5 w-5" aria-hidden />
            </span>
            <span>
              <span className="block text-[15px] font-semibold">{title}</span>
              <span className="block text-[14px] text-muted-foreground">{text}</span>
            </span>
          </li>
        ))}
      </ul>
      <label className="mt-7 flex items-start gap-2.5 text-[13px] leading-[1.5] text-muted-foreground">
        <Checkbox
          checked={agree}
          onCheckedChange={(v) => setAgree(v === true)}
          className="mt-px h-[18px] w-[18px] rounded-[5px] border-foreground/50 data-[state=checked]:border-foreground data-[state=checked]:bg-foreground data-[state=checked]:text-background"
        />
        <span>
          I agree that ZUNO's partner Didit checks my ID and my face, and that my photos may be
          handled outside Kenya for this.{" "}
          <a
            href="/privacy"
            target="_blank"
            rel="noreferrer"
            className="text-foreground underline underline-offset-4"
          >
            How we use them
          </a>
        </span>
      </label>
      <div className="mt-6">
        <SubmitButton type="button" busy={starting} onClick={begin}>
          Start the check
        </SubmitButton>
      </div>
      <p className="mt-6 text-center text-[14px] text-muted-foreground">
        Rather not?{" "}
        <button
          type="button"
          onClick={onByHand}
          className="font-medium text-foreground underline underline-offset-4 hover:opacity-70"
        >
          Send photos to our team
        </button>
      </p>
    </AuthShell>
  );
}

function Outcome({
  icon: Icon,
  title,
  text,
  action,
  onAction,
  gold,
  spin,
}: {
  icon: LucideIcon;
  title: string;
  text: string;
  action?: string;
  onAction?: () => void;
  gold?: boolean;
  spin?: boolean;
}) {
  return (
    <AuthShell title={title} intro={text} width="narrow">
      <div role="status" aria-label={title} className="-mt-1">
        <span
          className={
            "grid h-14 w-14 place-items-center rounded-full " +
            (gold ? "bg-primary text-gold-foreground" : "bg-surface-2")
          }
        >
          <Icon className={"h-6 w-6 " + (spin ? "animate-spin" : "")} aria-hidden />
        </span>
      </div>
      {action && onAction && (
        <div className="mt-7">
          <SubmitButton type="button" busy={false} onClick={onAction}>
            {action}
          </SubmitButton>
        </div>
      )}
    </AuthShell>
  );
}
