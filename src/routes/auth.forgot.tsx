import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { AuthShell, SubmitButton, TextField } from "@/components/site/page/AuthShell";
import { authService } from "@/services/auth.service";

export const Route = createFileRoute("/auth/forgot")({
  head: () => ({ meta: [{ title: "Reset password — ZUNO" }] }),
  component: Forgot,
});

function Forgot() {
  const [identifier, setIdentifier] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const navigate = useNavigate();
  // Signed-in users arrive from Settings > Change password, so Back returns there.
  let signedIn = false;
  try {
    signedIn = Boolean(localStorage.getItem("zuno_auth_token"));
  } catch {
    /* storage unavailable */
  }

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (code.trim().length < 4) return toast.error("Enter the code sent to your email.");
    if (password.length < 8) return toast.error("Use a password of at least 8 characters.");
    if (password !== confirmPassword) return toast.error("The two passwords do not match.");
    setIsSubmitting(true);
    try {
      await authService.resetPassword({
        identifier: identifier.trim(),
        code: code.trim(),
        newPassword: password,
      });
      toast.success("Password changed. Log in with your new password.");
      navigate({ to: "/auth/login" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't reset the password.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!identifier.trim()) {
      setError("Enter your email address");
      return;
    }
    setIsSubmitting(true);
    try {
      await authService.requestPasswordReset(identifier);
      setSent(true);
      toast.success("Reset code sent — check your email.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't send the reset code. Try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const eye = (
    <button
      type="button"
      onClick={() => setShowPassword((v) => !v)}
      aria-label={showPassword ? "Hide password" : "Show password"}
      className="text-muted-foreground"
    >
      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
    </button>
  );

  return (
    <AuthShell
      title={sent ? "Choose a new password" : "Reset your password"}
      intro={
        sent ? (
          <>
            We sent a reset code to{" "}
            <span className="font-medium text-foreground">{identifier}</span>.
          </>
        ) : (
          "Enter the email you signed up with and we'll send you a code."
        )
      }
      back={signedIn ? "/app/settings" : "/auth/login"}
    >
      {sent ? (
        <form method="post" onSubmit={handleReset} noValidate className="flex flex-col gap-5">
          <TextField
            label="6-digit code"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
          />
          <TextField
            label="New password"
            placeholder="At least 8 characters"
            type={showPassword ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            trailing={eye}
          />
          <TextField
            label="New password again"
            type={showPassword ? "text" : "password"}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            autoComplete="new-password"
            trailing={eye}
          />
          <SubmitButton busy={isSubmitting}>Change password</SubmitButton>
        </form>
      ) : (
        <form method="post" onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
          <TextField
            label="Email"
            type="email"
            autoComplete="email"
            value={identifier}
            onChange={(e) => {
              setIdentifier(e.target.value);
              if (error) setError(null);
            }}
            error={error ?? undefined}
          />
          <SubmitButton busy={isSubmitting}>Send reset code</SubmitButton>
        </form>
      )}
    </AuthShell>
  );
}
