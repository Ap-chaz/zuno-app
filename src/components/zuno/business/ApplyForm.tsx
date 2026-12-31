import { useState } from "react";
import { FileCheck2, Loader2, Paperclip } from "lucide-react";
import { toast } from "sonner";
import { Field, inputClass, wideGold } from "@/components/zuno/dash/ui";
import { useApplyForBusiness } from "@/hooks/queries/useBusiness";
import { errorMessage } from "@/lib/api/client";
import { BUSINESS_CATEGORIES, type BusinessStatus } from "@/services/business.service";

const MAX_FILE = 7 * 1024 * 1024;

/** The papers a seller sends to become a verified business. */
export function ApplyForm({ old }: { old: BusinessStatus["business"] }) {
  const send = useApplyForBusiness();
  const [form, setForm] = useState({
    name: old.name,
    registrationNumber: old.registrationNumber,
    kraPin: old.kraPin,
    category: old.category,
    location: old.location,
  });
  const [file, setFile] = useState<File>();
  const [problem, setProblem] = useState<{ field: string; text: string }>();

  const box = (name: keyof typeof form) => ({
    value: form[name],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
      setProblem(undefined);
      setForm((f) => ({ ...f, [name]: e.target.value }));
    },
    "aria-invalid": problem?.field === name || undefined,
    className: inputClass + (problem?.field === name ? " border-destructive" : ""),
  });
  const hint = (name: string, normal?: string) =>
    problem?.field === name ? (
      <span role="alert" className="font-medium text-destructive">
        {problem.text}
      </span>
    ) : (
      normal
    );

  const check = () => {
    const wrong = (field: string, text: string) => ({ field, text });
    if (form.name.trim().length < 2) return wrong("name", "Enter the business name");
    if (form.registrationNumber.trim().length < 4)
      return wrong("registrationNumber", "Enter the number on the certificate");
    if (!/^[AP]\d{9}[A-Z]$/i.test(form.kraPin.replace(/\s/g, "")))
      return wrong("kraPin", "A KRA PIN looks like P051234567X");
    if (!form.category) return wrong("category", "Choose one");
    if (form.location.trim().length < 3) return wrong("location", "Enter where the business is");
    if (!file) return wrong("certificate", "Add your certificate");
    if (file.size > MAX_FILE && !file.type.startsWith("image/"))
      return wrong("certificate", "That file is too big. Use one under 7 MB, or a photo");
  };

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const wrong = check();
        setProblem(wrong);
        if (wrong || !file) return;
        send.mutate(
          { ...form, certificate: file },
          {
            onSuccess: () => toast.success("Sent. We'll check it and let you know."),
            onError: (err) => toast.error(errorMessage(err)),
          },
        );
      }}
      className="mt-6 grid max-w-[640px] gap-5 sm:grid-cols-2"
    >
      <div className="sm:col-span-2">
        <Field label="Business name" hint={hint("name", "As it is on the certificate")}>
          <input {...box("name")} autoComplete="organization" />
        </Field>
      </div>
      <Field label="Registration number" hint={hint("registrationNumber")}>
        <input {...box("registrationNumber")} placeholder="PVT-ABC123" autoCapitalize="characters" />
      </Field>
      <Field label="KRA PIN" hint={hint("kraPin")}>
        <input {...box("kraPin")} placeholder="P051234567X" autoCapitalize="characters" />
      </Field>
      <Field label="What do you sell?" hint={hint("category")}>
        <select {...box("category")}>
          <option value="" disabled>
            Choose one
          </option>
          {BUSINESS_CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </Field>
      <Field label="Where is it?" hint={hint("location")}>
        <input {...box("location")} placeholder="Moi Avenue, Nairobi" />
      </Field>
      <div className="sm:col-span-2">
        <p className="mb-2 text-[14px] font-medium">Registration certificate</p>
        <label
          className={
            "flex min-h-14 cursor-pointer items-center gap-3 rounded-[12px] border border-dashed px-4 py-3 text-[15px] transition-colors focus-within:border-foreground hover:bg-surface-2/70 " +
            (problem?.field === "certificate" ? "border-destructive" : "border-foreground/25")
          }
        >
          {file ? (
            <FileCheck2 className="h-5 w-5 shrink-0" aria-hidden />
          ) : (
            <Paperclip className="h-5 w-5 shrink-0" aria-hidden />
          )}
          <span className="min-w-0 truncate">{file?.name ?? "Add a photo or PDF"}</span>
          <input
            type="file"
            aria-label="Registration certificate"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            className="sr-only"
            onChange={(e) => {
              setProblem(undefined);
              setFile(e.target.files?.[0] ?? file);
            }}
          />
        </label>
        <p className="mt-1.5 text-[13px] text-muted-foreground">
          {hint("certificate", "Only the ZUNO team sees it, never buyers.")}
        </p>
      </div>
      <button
        type="submit"
        disabled={send.isPending}
        className={wideGold + " sm:col-span-2 sm:w-auto sm:justify-self-start sm:px-8"}
      >
        {send.isPending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} Send for
        checking
      </button>
    </form>
  );
}
