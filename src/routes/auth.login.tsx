import { useState } from "react";
import { createFileRoute, Link, useNavigate, useRouter, useSearch } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff, Fingerprint, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { AuthShell, SubmitButton, TextField } from "@/components/site/page/AuthShell";
import photo from "@/assets/for-buyers-slide-1.jpg";
import { safePath } from "@/lib/safe-path";
import { homeFor } from "@/lib/zuno-role";
import { ApiError } from "@/lib/api/client";
import { authService } from "@/services/auth.service";
import { useAuth } from "@/hooks/useAuth";
import { hasRegisteredBiometric, verifyBiometric } from "@/lib/webauthn";

type LoginSearch = { redirect?: string };

const loginSchema = z.object({
  identifier: z.string().trim().min(3, "Enter your phone number or email"),
  password: z.string().min(1, "Enter your password"),
});
type LoginForm = z.infer<typeof loginSchema>;

export const Route = createFileRoute("/auth/login")({
  head: () => ({ meta: [{ title: "Log in — ZUNO" }] }),
  validateSearch: (s: Record<string, unknown>): LoginSearch => ({
    redirect: typeof s.redirect === "string" ? s.redirect : undefined,
  }),
  component: Login,
});

function Login() {
  const navigate = useNavigate();
  const router = useRouter();
  const { redirect } = useSearch({ from: "/auth/login" });
  const { login, restoreSession } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [isVerifyingBiometric, setIsVerifyingBiometric] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { identifier: "", password: "" },
  });

  const routeAfterLogin = () => {
    // Read the role the server just gave us (state may not have re-rendered yet).
    const role = authService.getStoredSession()?.user.role;
    // Only pages on this site, and never back to a sign-in page.
    const target = safePath(redirect);
    if (target && !target.startsWith("/auth/") && role !== "admin") {
      router.history.push(target);
      return;
    }
    navigate({ to: homeFor(role) });
  };

  const onSubmit = async (values: LoginForm) => {
    try {
      await login({ identifier: values.identifier, password: values.password });
      routeAfterLogin();
    } catch (err) {
      if (authService.needsTwoFactor(err)) {
        navigate({ to: "/auth/two-factor" });
        return;
      }
      if (err instanceof ApiError && err.code === "PHONE_NOT_VERIFIED") {
        // The API just sent a fresh code to the account.
        authService.setPendingPhone(
          (err.data?.phone as string | undefined) ??
            (values.identifier.includes("@") ? null : values.identifier.trim()),
        );
        authService.setPendingEmail(
          (err.data?.email as string | undefined) ??
            (values.identifier.includes("@") ? values.identifier.trim() : null),
        );
        toast.info("Enter the verification code sent to your email to continue.");
        navigate({ to: "/auth/verify" });
        return;
      }
      toast.error(
        err instanceof Error ? err.message : "Couldn't log in. Check your details and try again.",
      );
    }
  };

  const handleBiometrics = async () => {
    if (!hasRegisteredBiometric()) {
      toast.info("Set up biometric login from Settings after you log in with your password first.");
      return;
    }
    setIsVerifyingBiometric(true);
    try {
      const verified = await verifyBiometric();
      if (!verified) {
        toast.error("Biometric verification was cancelled.");
        return;
      }
      const restored = restoreSession();
      if (!restored) {
        toast.error("No saved session on this device — please log in with your password.");
        return;
      }
      // The saved sign-in may have run out, or been ended by a new password.
      const stillValid = await authService
        .me()
        .catch((e) => !(e instanceof ApiError && e.status === 401));
      if (!stillValid) {
        authService.clearBiometricSession();
        toast.error("Your saved sign-in has ended. Log in with your password.");
        return;
      }
      routeAfterLogin();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Biometric verification failed.");
    } finally {
      setIsVerifyingBiometric(false);
    }
  };

  return (
    <AuthShell title="Welcome back" back="/" photo={photo} photoPosition="60% 30%">
      <form method="post" onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col">
        {redirect?.startsWith("/app/new-escrow") && (
          <div className="mb-6 rounded-[14px] bg-surface-2 p-4 text-[15px] text-muted-foreground">
            Log in with your <span className="font-semibold text-foreground">Buyer account</span> to
            continue creating the Protected Deal.
          </div>
        )}
        <TextField
          label="Phone number or email"
          autoComplete="username"
          error={errors.identifier?.message}
          {...register("identifier")}
        />
        <div className="h-4" />
        <TextField
          label="Password"
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          error={errors.password?.message}
          trailing={
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="text-muted-foreground"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          }
          {...register("password")}
        />
        <Link
          to="/auth/forgot"
          className="mb-6 mt-2 self-end py-1 text-[14px] font-medium text-foreground underline underline-offset-4 hover:opacity-70"
        >
          Forgot password?
        </Link>

        <SubmitButton busy={isSubmitting}>Sign in</SubmitButton>

        <div className="my-5 flex items-center gap-3 text-[14px] text-muted-foreground">
          <span className="h-px flex-1 bg-border" /> or <span className="h-px flex-1 bg-border" />
        </div>

        <button
          type="button"
          onClick={handleBiometrics}
          disabled={isVerifyingBiometric}
          className="flex h-12 items-center justify-center gap-2 rounded-full border border-border text-[15px] font-medium transition-colors hover:bg-surface-2 disabled:opacity-60"
        >
          {isVerifyingBiometric ? (
            <Loader2 className="h-5 w-5 animate-spin" />
          ) : (
            <Fingerprint className="h-5 w-5" />
          )}
          Use fingerprint or face
        </button>

        <p className="mt-7 text-center text-[14px] text-muted-foreground">
          New to ZUNO?{" "}
          <Link
            to="/auth/signup"
            className="font-medium text-foreground underline underline-offset-4 hover:opacity-70"
          >
            Create an account
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
