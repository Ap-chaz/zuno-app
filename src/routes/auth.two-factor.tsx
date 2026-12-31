import { useEffect, useRef, useState, type FormEvent } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { toast } from "sonner";
import { AuthShell, SubmitButton, TextField } from "@/components/site/page/AuthShell";
import { BackupCodes } from "@/components/zuno/BackupCodes";
import { QrCode } from "@/components/zuno/QrCode";
import { ApiError, errorMessage } from "@/lib/api/client";
import { authService, type TwoFactorStep } from "@/services/auth.service";

// Admins only: the step after the password. See app/routes/two_factor.py on the server.
export const Route = createFileRoute("/auth/two-factor")({
  head: () => ({
    meta: [{ title: "Your code — ZUNO" }, { name: "robots", content: "noindex" }],
  }),
  component: TwoFactor,
});

const linkButton = "font-medium text-foreground underline underline-offset-4 hover:opacity-70";

function TwoFactor() {
  const navigate = useNavigate();
  const [step, setStep] = useState<TwoFactorStep | null>(null);
  const [setup, setSetup] = useState<{ secret: string; address: string; setup: string }>();
  const [code, setCode] = useState("");
  const [useBackup, setUseBackup] = useState(false);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [backupCodes, setBackupCodes] = useState<string[]>();
  const asked = useRef(false);

  const startAgain = (message?: string) => {
    if (message) toast.error(message);
    navigate({ to: "/auth/login", replace: true });
  };

  useEffect(() => {
    if (asked.current) return; // one secret: a second one would not match the code on screen
    asked.current = true;
    const pending = authService.twoFactorStep();
    if (!pending) return startAgain();
    setStep(pending);
    if (pending.mode === "setup") {
      authService
        .twoFactorSetup(pending.ticket)
        .then(setSetup)
        .catch((e) => startAgain(errorMessage(e)));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy || !step) return;
    const typed = code.trim();
    if (useBackup ? typed.length < 10 : !/^\d{6}$/.test(typed)) {
      setError(useBackup ? "Enter one of your backup codes" : "Enter the 6 digits from your app");
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      const codes = await authService.twoFactorFinish({
        ticket: step.ticket,
        code: typed,
        setup: setup?.setup,
      });
      if (codes.length) setBackupCodes(codes);
      else navigate({ to: "/admin", replace: true });
    } catch (err) {
      if (err instanceof ApiError && err.status !== 400 && err.status !== 0)
        return startAgain(err.message);
      setCode("");
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (backupCodes)
    return (
      <AuthShell
        title="Save your backup codes"
        intro="If you lose your phone, one of these gets you in. Each works once. You won't see them again."
        width="narrow"
      >
        <BackupCodes codes={backupCodes} />
        <div className="mt-7">
          <SubmitButton
            type="button"
            busy={false}
            onClick={() => navigate({ to: "/admin", replace: true })}
          >
            I've saved them
          </SubmitButton>
        </div>
      </AuthShell>
    );

  if (!step || (step.mode === "setup" && !setup)) return null;

  return (
    <AuthShell
      title={setup ? "Protect the admin panel" : "Enter your code"}
      intro={
        setup
          ? "From now on you'll sign in with your password and a code from your phone."
          : useBackup
            ? "Type one of the backup codes you saved."
            : "Open your authenticator app and type the 6 digits it shows for ZUNO Admin."
      }
      back="/auth/login"
      width="narrow"
    >
      <form onSubmit={submit} noValidate>
        {setup && (
          <ol className="mb-6 space-y-6 text-[15px]">
            <Step n={1} title="Get an authenticator app">
              Google Authenticator, Microsoft Authenticator or Authy. All are free.
            </Step>
            <Step n={2} title="Scan this with the app">
              <div className="mt-3">
                <QrCode text={setup.address} label="QR code for your authenticator app" />
              </div>
              <p className="mt-3">
                On this phone?{" "}
                <a href={setup.address} className={linkButton}>
                  Open the app
                </a>
                , or type this key:
              </p>
              <p className="mt-1.5 select-all break-all [font-family:ui-monospace,Menlo,Consolas,monospace] text-[13px] text-foreground">
                {setup.secret.match(/.{1,4}/g)?.join(" ")}
              </p>
            </Step>
            <Step n={3} title="Type the 6 digits it shows" />
          </ol>
        )}
        <TextField
          key={useBackup ? "backup" : "code"}
          label={useBackup ? "Backup code" : "6-digit code"}
          value={code}
          autoFocus={!setup}
          autoComplete="one-time-code"
          inputMode={useBackup ? "text" : "numeric"}
          maxLength={useBackup ? 13 : 6}
          placeholder={useBackup ? "XXXXX-XXXXX" : "000000"}
          error={error}
          onChange={(e) => {
            setError(undefined);
            setCode(useBackup ? e.target.value : e.target.value.replace(/\D/g, ""));
          }}
        />
        <div className="mt-5">
          <SubmitButton busy={busy}>{setup ? "Turn it on" : "Sign in"}</SubmitButton>
        </div>
        {!setup && (
          <p className="mt-6 text-center text-[14px] text-muted-foreground">
            {useBackup ? "Have your phone?" : "Lost your phone?"}{" "}
            <button
              type="button"
              onClick={() => {
                setUseBackup((v) => !v);
                setCode("");
                setError(undefined);
              }}
              className={linkButton}
            >
              {useBackup ? "Use your app" : "Use a backup code"}
            </button>
          </p>
        )}
      </form>
    </AuthShell>
  );
}

function Step({
  n,
  title,
  children,
}: {
  n: number;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <li className="flex gap-3.5">
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-surface-2 text-[13px] font-semibold">
        {n}
      </span>
      <div className="min-w-0 pt-0.5">
        <p className="font-semibold">{title}</p>
        {children && <div className="mt-0.5 text-[14px] text-muted-foreground">{children}</div>}
      </div>
    </li>
  );
}
