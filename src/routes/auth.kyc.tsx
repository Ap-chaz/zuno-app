import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Upload, Camera, ImageIcon, CheckCircle2, Lock } from "lucide-react";
import { AuthShell, inputBox, SubmitButton } from "@/components/site/page/AuthShell";
import { useAuth } from "@/hooks/useAuth";
import { authService } from "@/services/auth.service";
import { toast } from "sonner";
import { safePath } from "@/lib/safe-path";
import { AutoCheck } from "@/components/zuno/AutoCheck";
import { shrinkPhoto } from "@/lib/shrink-photo";
import { getRole } from "@/lib/zuno-role";
import { consumeKycIntent, loadKycDraft, saveKycDraft } from "@/lib/zuno-kyc";

type KycSearch = { redirect?: string; verificationSessionId?: string };

export const Route = createFileRoute("/auth/kyc")({
  head: () => ({ meta: [{ title: "Verify Your Identity — ZUNO" }] }),
  validateSearch: (search: Record<string, unknown>): KycSearch => ({
    redirect: typeof search.redirect === "string" ? search.redirect : undefined,
    // Didit adds this when it sends someone back. It only means "go and look": it proves nothing.
    verificationSessionId:
      typeof search.verificationSessionId === "string" ? search.verificationSessionId : undefined,
  }),
  component: KycPage,
});

/** The automatic check when it is available, otherwise (or if they prefer) the photo form. */
function KycPage() {
  const { redirect, verificationSessionId } = Route.useSearch();
  const { user, isLoading } = useAuth();
  const [byHand, setByHand] = useState(false);
  if (isLoading) return null;
  if (!user || byHand) return <KycScreen />;
  return (
    <AutoCheck
      redirect={safePath(redirect)}
      returned={Boolean(verificationSessionId)}
      onByHand={() => setByHand(true)}
    />
  );
}

const TOTAL_ITEMS = 9; // 6 detail fields + front/back of ID + selfie

type DocState = { name: string; progress: number; done: boolean; file: File } | null;
type KycForm = {
  fullName: string;
  idNumber: string;
  phone: string;
  email: string;
  country: string;
  dob: string;
};

function KycScreen() {
  const navigate = useNavigate();
  const { redirect } = Route.useSearch();
  const { user, refresh } = useAuth();
  const [form, setForm] = useState<KycForm>({
    fullName: "",
    idNumber: "",
    phone: "",
    email: "",
    country: "Kenya",
    dob: "",
  });
  const [front, setFront] = useState<DocState>(null);
  const [back, setBack] = useState<DocState>(null);
  const [selfie, setSelfie] = useState<DocState>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  // Restore in-progress draft so users don't start over if they leave midway.
  useEffect(() => {
    const draft = loadKycDraft<KycForm>();
    if (draft) setForm((f) => ({ ...f, ...draft }));
  }, []);
  // Pre-fill what we already know from signup so the person doesn't retype it.
  useEffect(() => {
    if (!user) return;
    setForm((f) => ({
      ...f,
      fullName: f.fullName || user.name || "",
      email: f.email || user.email || "",
      phone: f.phone || user.phone || "",
    }));
  }, [user]);
  useEffect(() => {
    saveKycDraft(form);
  }, [form]);

  const set = (k: keyof KycForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  const validate = () => {
    const e: Record<string, string> = {};
    if (!form.fullName.trim()) e.fullName = "Required";
    if (!form.idNumber.trim()) e.idNumber = "Required";
    if (!/^\+?[0-9\s-]{7,}$/.test(form.phone)) e.phone = "Enter a valid phone";
    if (!/^\S+@\S+\.\S+$/.test(form.email)) e.email = "Enter a valid email";
    if (!form.country) e.country = "Required";
    if (!form.dob) e.dob = "Required";
    if (!front?.done) e.front = "Upload front of ID";
    if (!back?.done) e.back = "Upload back of ID";
    if (!selfie?.done) e.selfie = "Take a selfie holding your ID";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const completed = [
    form.fullName.trim(),
    form.idNumber.trim(),
    /^\+?[0-9\s-]{7,}$/.test(form.phone),
    /^\S+@\S+\.\S+$/.test(form.email),
    form.country,
    form.dob,
    front?.done,
    back?.done,
    selfie?.done,
  ].filter(Boolean).length;

  const handleContinue = async () => {
    if (submitting || !validate() || !front?.file || !selfie?.file) return;
    setSubmitting(true);
    try {
      await authService.submitKyc({
        fullName: form.fullName,
        idNumber: form.idNumber,
        dob: form.dob,
        idFront: front.file,
        idBack: back?.file,
        selfie: selfie.file,
      });
      await refresh();
      toast.success("Documents submitted. You'll see the answer in your ZUNO notifications.");
      const target = safePath(redirect) || safePath(consumeKycIntent());
      navigate({ to: target || (getRole() === "seller" ? "/seller" : "/app") } as never);
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : "Couldn't submit your documents. Try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const backPath =
    safePath(redirect) ??
    (user?.role === "seller" || getRole() === "seller"
      ? "/seller/verification"
      : user
        ? "/app/verification"
        : "/");

  return (
    <AuthShell
      title="Verify your identity"
      intro="We check who everyone is, so buyers and sellers know who they are dealing with."
      back={backPath}
    >
      <div className="flex flex-col">
        {/* Progress — reflects how much of this single form is filled in */}
        <div>
          <p className="text-[15px] text-muted-foreground">
            {completed} of {TOTAL_ITEMS} done
          </p>
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-surface-2">
            <div
              className="h-full rounded-full bg-primary transition-all duration-300"
              style={{ width: `${(completed / TOTAL_ITEMS) * 100}%` }}
            />
          </div>
        </div>

        {/* Personal info */}
        <h2 className="mt-10 text-[20px]">Your details</h2>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <Field
            label="Full name"
            value={form.fullName}
            onChange={set("fullName")}
            error={errors.fullName}
          />
          <Field
            label="National ID / Passport number"
            value={form.idNumber}
            onChange={set("idNumber")}
            error={errors.idNumber}
          />
          <Field
            label="Phone number"
            type="tel"
            value={form.phone}
            onChange={set("phone")}
            error={errors.phone}
          />
          <Field
            label="Email address"
            type="email"
            value={form.email}
            onChange={set("email")}
            error={errors.email}
          />
          <SelectField
            label="Country"
            value={form.country}
            onChange={set("country")}
            error={errors.country}
          >
            <option value="Kenya">Kenya</option>
            <option value="Uganda">Uganda</option>
            <option value="Tanzania">Tanzania</option>
            <option value="Rwanda">Rwanda</option>
            <option value="Nigeria">Nigeria</option>
            <option value="Ghana">Ghana</option>
            <option value="South Africa">South Africa</option>
          </SelectField>
          <Field
            label="Date of birth"
            type="date"
            value={form.dob}
            onChange={set("dob")}
            error={errors.dob}
          />
        </div>

        {/* Documents */}
        <h2 className="mt-10 text-[20px]">Your documents</h2>
        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <DocUpload label="Front of ID" state={front} setState={setFront} error={errors.front} />
          <DocUpload label="Back of ID" state={back} setState={setBack} error={errors.back} />
          <DocUpload
            label="Selfie holding your ID"
            state={selfie}
            setState={setSelfie}
            error={errors.selfie}
          />
        </div>

        {/* Notice */}
        <p className="mb-6 mt-8 flex gap-3 rounded-[14px] bg-surface-2 p-5 text-[15px] text-muted-foreground">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-foreground" />
          Your documents are encrypted and stored securely. Checking them may take a few minutes.
        </p>

        {/* CTA */}
        <SubmitButton type="button" busy={submitting} onClick={handleContinue}>
          {submitting ? "Submitting…" : "Continue"}
        </SubmitButton>

        {!user && (
          <p className="mt-6 text-center text-muted-foreground">
            Already have an account?{" "}
            <Link
              to="/auth/login"
              className="font-medium text-foreground underline underline-offset-4 hover:opacity-70"
            >
              Sign in
            </Link>
          </p>
        )}
      </div>
    </AuthShell>
  );
}

function Field({
  label,
  type = "text",
  value,
  onChange,
  error,
}: {
  label: string;
  type?: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  error?: string;
}) {
  return (
    <div>
      <label className="block">
        <span className="mb-2 block text-[15px] font-medium">{label}</span>
        <span className={inputBox(Boolean(error))}>
          <input
            type={type}
            value={value}
            onChange={onChange}
            aria-invalid={Boolean(error)}
            className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none"
          />
        </span>
      </label>
      {error && <p className="mt-1 text-[14px] text-destructive">{error}</p>}
    </div>
  );
}

function SelectField({
  label,
  value,
  onChange,
  error,
  children,
}: {
  label: string;
  value: string;
  onChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label className="block">
        <span className="mb-2 block text-[15px] font-medium">{label}</span>
        <span className={inputBox(Boolean(error))}>
          <select
            value={value}
            onChange={onChange}
            className="h-full min-w-0 flex-1 bg-transparent text-[16px] outline-none"
          >
            {children}
          </select>
        </span>
      </label>
      {error && <p className="mt-1 text-[14px] text-destructive">{error}</p>}
    </div>
  );
}

function DocUpload({
  label,
  state,
  setState,
  error,
}: {
  label: string;
  state: DocState;
  setState: (s: DocState) => void;
  error?: string;
}) {
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  const handleFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 25 * 1024 * 1024 || !f.type.startsWith("image/")) {
      toast.error("Choose a JPG or PNG photo under 25MB.");
      return;
    }
    try {
      setState({ name: f.name, progress: 100, done: true, file: await shrinkPhoto(f) });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Choose another photo.");
    }
  };

  return (
    <div>
      <div
        className={`rounded-[14px] border border-dashed p-5 transition-colors ${state?.done ? "border-success/50 bg-success/5" : error ? "border-destructive/60 bg-destructive/5" : "border-border bg-surface-2"}`}
      >
        <div className="flex items-center justify-between">
          <p className="text-[15px] font-medium">{label}</p>
          {state?.done && <CheckCircle2 className="h-4 w-4 text-success" />}
        </div>
        <p className="mt-1 truncate text-[15px] text-muted-foreground">
          {state?.name ?? "No file selected"}
        </p>
        {state && !state.done && (
          <div className="mt-2 h-1 overflow-hidden rounded-full bg-background">
            <div
              className="h-full rounded-full bg-primary transition-all"
              style={{ width: `${state.progress}%` }}
            />
          </div>
        )}
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => cameraRef.current?.click()}
            className="flex h-11 items-center justify-center gap-1.5 rounded-full border border-border bg-background text-[14px] font-medium hover:border-foreground"
          >
            <Camera className="h-4 w-4" /> Camera
          </button>
          <button
            type="button"
            onClick={() => galleryRef.current?.click()}
            className="flex h-11 items-center justify-center gap-1.5 rounded-full border border-border bg-background text-[14px] font-medium hover:border-foreground"
          >
            <ImageIcon className="h-4 w-4" /> Gallery
          </button>
        </div>
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
        <input
          ref={galleryRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
        {!state && (
          <p className="mt-2 flex items-center gap-1.5 text-[14px] text-muted-foreground">
            <Upload className="h-3 w-3" /> JPG or PNG photo
          </p>
        )}
      </div>
      {error && <p className="mt-1 text-[14px] text-destructive">{error}</p>}
    </div>
  );
}
