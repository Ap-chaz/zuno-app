import { useEffect, useRef, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { AuthShell, SubmitButton } from "@/components/site/page/AuthShell";
import photo from "@/assets/pages/rider.webp";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { safePath } from "@/lib/safe-path";
import { homeFor } from "@/lib/zuno-role";
import { useAuth } from "@/hooks/useAuth";
import { authService } from "@/services/auth.service";

const RESEND_SECONDS = 45;
const OTP_LENGTH = 6;

export const Route = createFileRoute("/auth/verify")({
  head: () => ({ meta: [{ title: "Verify — ZUNO" }] }),
  component: Verify,
});

function Verify() {
  const navigate = useNavigate();
  const { verifyOtp, resendOtp } = useAuth();
  const [phone, setPhone] = useState<string | null>(null);
  const [email, setEmail] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [isVerifying, setIsVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(RESEND_SECONDS);
  const checking = useRef(false);
  const sending = useRef(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    setPhone(authService.getPendingPhone());
    setEmail(authService.getPendingEmail());
  }, []);

  useEffect(() => {
    intervalRef.current = setInterval(() => {
      setSecondsLeft((s) => (s > 0 ? s - 1 : 0));
    }, 1000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, []);

  const handleResend = async () => {
    if (secondsLeft > 0 || sending.current) return;
    sending.current = true;
    try {
      await resendOtp();
      setSecondsLeft(RESEND_SECONDS);
      toast.success("A new code has been sent.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't send a new code.");
    } finally {
      sending.current = false;
    }
  };

  const handleVerify = async () => {
    if (checking.current) return; // each wrong try counts, so a double tap must not use two
    if (code.length !== OTP_LENGTH) {
      setError(`Enter the full ${OTP_LENGTH}-digit code`);
      return;
    }
    setError(null);
    setIsVerifying(true);
    checking.current = true;
    let verifiedUser;
    try {
      verifiedUser = await verifyOtp(code);
    } catch (err) {
      checking.current = false;
      setIsVerifying(false);
      if (authService.needsTwoFactor(err)) {
        navigate({ to: "/auth/two-factor" });
        return;
      }
      setCode("");
      setError(err instanceof Error ? err.message : "That code didn't work. Try again.");
      return;
    }
    setIsVerifying(false);

    let pendingRedirect: string | null = null;
    try {
      pendingRedirect = safePath(sessionStorage.getItem("zuno_post_auth_redirect"));
      sessionStorage.removeItem("zuno_post_auth_redirect");
    } catch {
      // sessionStorage unavailable — fall through to role-based redirect.
    }
    if (pendingRedirect) {
      navigate({ to: pendingRedirect });
      return;
    }
    navigate({ to: homeFor(verifiedUser.role) });
  };

  return (
    <AuthShell
      title="Enter your code"
      intro={
        <>
          We sent a 6-digit code to{" "}
          <span className="font-medium text-foreground">{email || phone || "your email"}</span>.
        </>
      }
      back="/auth/signup"
      photo={photo}
      photoPosition="35% 50%"
    >
      <InputOTP
        maxLength={OTP_LENGTH}
        value={code}
        onChange={(value) => {
          setCode(value);
          if (error) setError(null);
        }}
        aria-label="6-digit code"
        containerClassName="justify-between"
      >
        <InputOTPGroup className="w-full justify-between gap-2">
          {Array.from({ length: OTP_LENGTH }).map((_, i) => (
            <InputOTPSlot
              key={i}
              index={i}
              className="h-16 flex-1 rounded-[14px] border border-border bg-background text-[22px] font-semibold ring-foreground first:rounded-l-[14px] last:rounded-r-[14px]"
            />
          ))}
        </InputOTPGroup>
      </InputOTP>
      {error && (
        <p role="alert" className="mt-3 text-[14px] text-destructive">
          {error}
        </p>
      )}

      <div className="mt-6">
        <SubmitButton type="button" busy={isVerifying} onClick={handleVerify}>
          Verify
        </SubmitButton>
      </div>

      <p className="mt-6 text-center text-muted-foreground">
        {secondsLeft > 0 ? (
          <>
            You can ask for a new code in{" "}
            <span className="font-medium tabular-nums text-foreground">
              00:{secondsLeft.toString().padStart(2, "0")}
            </span>
          </>
        ) : (
          <button
            type="button"
            onClick={handleResend}
            className="font-medium text-foreground underline underline-offset-4 hover:opacity-70"
          >
            Send a new code
          </button>
        )}
      </p>
    </AuthShell>
  );
}
