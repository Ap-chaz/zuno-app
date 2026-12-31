import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { AuthShell, SubmitButton, TextField } from "@/components/site/page/AuthShell";
import photo from "@/assets/pages/taping-parcel.webp";
import { Checkbox } from "@/components/ui/checkbox";
import { useAuth } from "@/hooks/useAuth";
import type { ZunoRole } from "@/types/models";

const signupSchema = z.object({
  name: z.string().trim().min(2, "Enter your full name"),
  phone: z
    .string()
    .trim()
    .min(9, "Enter a valid phone number")
    .regex(/^[+0-9\s-]+$/, "Digits only, please"),
  email: z.string().trim().email("Enter a valid email address").or(z.literal("")),
  password: z.string().min(8, "Use at least 8 characters"),
  agree: z.literal(true, {
    errorMap: () => ({ message: "You must accept the Terms and Privacy Policy" }),
  }),
});

type SignupForm = z.infer<typeof signupSchema>;

export const Route = createFileRoute("/auth/signup")({
  head: () => ({ meta: [{ title: "Sign up — ZUNO" }] }),
  component: Signup,
});

function Signup() {
  const navigate = useNavigate();
  const { signup } = useAuth();
  const [showPassword, setShowPassword] = useState(false);
  const [role, setRole] = useState<Exclude<ZunoRole, "admin">>("buyer");
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<SignupForm>({
    resolver: zodResolver(signupSchema),
    defaultValues: { name: "", phone: "", email: "", password: "" },
  });
  const agree = watch("agree");

  const onSubmit = async (values: SignupForm) => {
    try {
      await signup({
        name: values.name,
        email: values.email,
        phone: values.phone,
        password: values.password,
        role,
      });
      navigate({ to: "/auth/verify" });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't create your account. Try again.");
    }
  };

  return (
    <AuthShell title="Create your account" back="/" photo={photo}>
      <form
        method="post"
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="flex flex-col gap-5"
      >
        <div
          className="grid grid-cols-2 gap-1 rounded-full bg-surface-2 p-1"
          role="radiogroup"
          aria-label="Account type"
        >
          {(["buyer", "seller"] as const).map((r) => (
            <button
              key={r}
              type="button"
              role="radio"
              aria-checked={role === r}
              onClick={() => setRole(r)}
              className={`h-12 rounded-full text-[16px] font-medium transition-colors ${
                role === r
                  ? "bg-foreground text-background"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              {r === "buyer" ? "I'm a buyer" : "I'm a seller"}
            </button>
          ))}
        </div>

        <TextField
          label="Full name"
          autoComplete="name"
          error={errors.name?.message}
          {...register("name")}
        />
        <TextField
          label="Phone number"
          placeholder="0712 345 678"
          type="tel"
          autoComplete="tel"
          error={errors.phone?.message}
          {...register("phone")}
        />
        <TextField
          label="Email"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...register("email")}
        />
        <TextField
          label="Password"
          placeholder="At least 8 characters"
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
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

        <label className="flex items-start gap-3 text-[15px] leading-[1.5] text-muted-foreground">
          <Checkbox
            checked={agree === true}
            onCheckedChange={(checked) =>
              setValue("agree", (checked === true) as true, { shouldValidate: true })
            }
            className="mt-0.5 h-5 w-5 rounded-[5px] border-foreground data-[state=checked]:bg-foreground data-[state=checked]:text-background"
          />
          <span>
            By creating an account, you agree to our{" "}
            <Link
              to="/terms"
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="font-medium text-foreground underline underline-offset-4 hover:opacity-70"
            >
              Terms of Service
            </Link>{" "}
            and{" "}
            <Link
              to="/privacy"
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className="font-medium text-foreground underline underline-offset-4 hover:opacity-70"
            >
              Privacy Policy
            </Link>
          </span>
        </label>
        {errors.agree && (
          <p className="-mt-2 text-[14px] text-destructive">{errors.agree.message}</p>
        )}

        <SubmitButton busy={isSubmitting}>Continue</SubmitButton>

        <p className="mt-2 text-center text-muted-foreground">
          Already have an account?{" "}
          <Link
            to="/auth/login"
            className="font-medium text-foreground underline underline-offset-4 hover:opacity-70"
          >
            Sign in
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
