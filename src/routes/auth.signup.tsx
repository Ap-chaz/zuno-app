import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Eye, EyeOff, ShoppingBag, Store } from "lucide-react";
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
  // Needed: the code that confirms the account goes to this address
  email: z.string().trim().email("Enter a valid email address"),
  password: z
    .string()
    .min(8, "Use at least 8 characters")
    .regex(/[A-Za-z]/, "Add at least one letter")
    .regex(/\d/, "Add at least one number"),
  agree: z.literal(true, {
    errorMap: () => ({ message: "You must accept the Terms and Privacy Policy" }),
  }),
});

type SignupForm = z.infer<typeof signupSchema>;

export const Route = createFileRoute("/auth/signup")({
  head: () => ({ meta: [{ title: "Sign up — ZUNO" }] }),
  component: Signup,
});

const roles = [
  { value: "buyer", title: "Buy", icon: ShoppingBag },
  { value: "seller", title: "Sell", icon: Store },
] as const;

const link = "font-medium text-foreground underline underline-offset-4 hover:opacity-70";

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
    <AuthShell
      title="Create your account"
      intro={
        <>
          Already have one?{" "}
          <Link to="/auth/login" className={link}>
            Sign in
          </Link>
        </>
      }
      back="/"
      photo={photo}
    >
      <form
        method="post"
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        className="flex flex-col gap-4"
      >
        <fieldset>
          <legend className="mb-1.5 text-[14px] font-medium">I want to</legend>
          <div className="grid grid-cols-2 gap-2.5">
            {roles.map(({ value, title, icon: Icon }) => (
              <label
                key={value}
                className="flex h-12 cursor-pointer items-center gap-2.5 rounded-[12px] border border-foreground/20 px-3.5 text-[15px] font-medium text-muted-foreground transition-colors hover:border-foreground/50 has-[:checked]:border-foreground has-[:checked]:text-foreground has-[:checked]:ring-1 has-[:checked]:ring-foreground has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring"
              >
                <input
                  type="radio"
                  name="account-type"
                  value={value}
                  checked={role === value}
                  onChange={() => setRole(value)}
                  className="sr-only"
                />
                <Icon className="h-[18px] w-[18px]" aria-hidden />
                {title}
              </label>
            ))}
          </div>
        </fieldset>

        <TextField
          label="Full name"
          hint="As it is on your ID"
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
          placeholder="you@example.com"
          hint="We'll send a code here to confirm it's you"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...register("email")}
        />
        <TextField
          label="Password"
          hint="At least 8 characters, with a letter and a number"
          type={showPassword ? "text" : "password"}
          autoComplete="new-password"
          error={errors.password?.message}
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

        <div>
          <label className="flex items-start gap-2.5 text-[13px] leading-[1.5] text-muted-foreground">
            <Checkbox
              checked={agree === true}
              onCheckedChange={(checked) =>
                setValue("agree", (checked === true) as true, { shouldValidate: true })
              }
              className="mt-px h-[18px] w-[18px] rounded-[5px] border-foreground/50 data-[state=checked]:border-foreground data-[state=checked]:bg-foreground data-[state=checked]:text-background"
            />
            <span>
              I agree to the{" "}
              <Link
                to="/terms"
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className={link}
              >
                Terms
              </Link>{" "}
              and{" "}
              <Link
                to="/privacy"
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => e.stopPropagation()}
                className={link}
              >
                Privacy Policy
              </Link>
            </span>
          </label>
          {errors.agree && (
            <p role="alert" className="mt-1.5 text-[13px] text-destructive">
              {errors.agree.message}
            </p>
          )}
        </div>

        <div className="mt-2">
          <SubmitButton busy={isSubmitting}>Create account</SubmitButton>
        </div>
      </form>
    </AuthShell>
  );
}
