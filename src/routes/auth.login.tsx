import { useEffect, useState } from "react";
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

const link = "font-medium text-foreground underline underline-offset-4 hover:opacity-70";

type LoginSearch = { redirect?: string };

const loginSchema = z.object({
  identifier: z.string().trim().min(3, "Enter your phone number or email"),
  password: z.string().min(1, "Enter your password"),
});
type LoginForm = z.infer<typeof loginSchema>;

export const Route = createFileRoute("/auth/login")({
  head: () => ({ meta: [{ title: "Sign in — ZUNO" }] }),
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
  const [problem, setProblem] = useState<string>();
  // Only on a device where it was set up in Settings. Read after loading: the server can't know.
  const [canUseBiometrics, setCanUseBiometrics] = useState(false);
  useEffect(() => setCanUseBiometrics(hasRegisteredBiometric()), []);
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
    setProblem(undefined);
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
      setProblem(
        err instanceof ApiError && err.status === 401
          ? "That phone number, email or password isn't right."
          : err instanceof Error
            ? err.message
            : "Couldn't sign you in. Check your details and try again.",
      );
    }
  };

  const handleBiometrics = async () => {
    setIsVerifyingBiometric(true);
    try {
      const verified = await verifyBiometric();
      if (!verified) {
        toast.error("Biometric verification was cancelled.");
        return;
      }
      const restored = restoreSession();
      if (!restored) {
        toast.error("Nothing is saved on this device. Sign in with your password.");
        return;
      }
      // The saved sign-in may have run out, or been ended by a new password.
      const stillValid = await authService
        .me()
        .catch((e) => !(e instanceof ApiError && e.status === 401));
      if (!stillValid) {
        authService.clearBiometricSession();
        toast.error("Your saved sign-in has ended. Sign in with your password.");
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
    <AuthShell
      title="Welcome back"
      intro={
        <>
          New to ZUNO?{" "}
          <Link to="/auth/signup" className={link}>
            Create an account
          </Link>
        </>
      }
      back="/"
      photo={photo}
      photoPosition="60% 30%"
    >
      <form
        method="post"
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="flex flex-col gap-4"
      >
        {redirect?.startsWith("/app/new-escrow") && (
          <p className="rounded-[12px] bg-surface-2 px-3.5 py-3 text-[14px] text-muted-foreground">
            Sign in with your <span className="font-medium text-foreground">buyer account</span> to
            carry on with your deal.
          </p>
        )}
        <TextField
          label="Phone number or email"
          autoComplete="username"
          autoCapitalize="none"
          error={errors.identifier?.message}
          {...register("identifier")}
        />
        <TextField
          label="Password"
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          error={errors.password?.message}
          aside={
            <Link to="/auth/forgot" className={link}>
              Forgot password?
            </Link>
          }
          trailing={
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="-mr-1.5 grid h-9 w-9 place-items-center text-muted-foreground hover:text-foreground"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          }
          {...register("password")}
        />
        {problem && (
          <p
            role="alert"
            className="rounded-[12px] bg-destructive/10 px-3.5 py-3 text-[14px] text-destructive"
          >
            {problem}
          </p>
        )}
        <div className="mt-2 flex flex-col gap-2.5">
          <SubmitButton busy={isSubmitting}>Sign in</SubmitButton>
          {canUseBiometrics && (
            <button
              type="button"
              onClick={handleBiometrics}
              disabled={isVerifyingBiometric}
              className="flex h-12 items-center justify-center gap-2 rounded-full border border-foreground/20 text-[15px] font-medium transition-colors hover:border-foreground/50 disabled:opacity-60"
            >
              {isVerifyingBiometric ? (
                <Loader2 className="h-[18px] w-[18px] animate-spin" aria-hidden />
              ) : (
                <Fingerprint className="h-[18px] w-[18px]" aria-hidden />
              )}
              Use fingerprint or face
            </button>
          )}
        </div>
      </form>
    </AuthShell>
  );
}
