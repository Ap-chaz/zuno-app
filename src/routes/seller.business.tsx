import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { BadgeCheck, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { ErrorState, ListSkeleton } from "@/components/common/StateViews";
import { BusinessPage } from "@/components/zuno/business/Takings";
import {
  Field,
  Heading,
  inputClass,
  Lines,
  Notice,
  textLink,
  wideGold,
} from "@/components/zuno/dash/ui";
import { useBusiness, useSaveBusiness } from "@/hooks/queries/useBusiness";
import { errorMessage } from "@/lib/api/client";
import { BUSINESS_CATEGORIES, type BusinessStatus, NETWORKS } from "@/services/business.service";

export const Route = createFileRoute("/seller/business")({
  head: () => ({ meta: [{ title: "Your business — ZUNO Seller" }] }),
  component: () => (
    <BusinessPage title="Your business">
      <Details />
    </BusinessPage>
  ),
});

function Details() {
  const { data, isLoading, isError, refetch } = useBusiness();
  if (isLoading) return <ListSkeleton rows={3} />;
  if (isError || !data)
    return <ErrorState description="Couldn't load your business." onRetry={() => refetch()} />;
  const b = data.business;
  return (
    <div className="max-w-[640px]">
      <Notice icon={data.listed ? BadgeCheck : EyeOff}>
        {data.listed
          ? "Verified, and shown to buyers on Verified Sellers."
          : "Verified, but hidden from Verified Sellers for now. Contact support to find out why."}
      </Notice>
      <div className="mt-6">
        <Lines
          rows={[
            ["Name", b.name],
            ["Registration number", b.registrationNumber || "Not on file"],
            ["KRA PIN", b.kraPin || "Not on file"],
          ]}
        />
      </div>
      <p className="mt-2 text-[13px] text-muted-foreground">
        We checked these against your papers.{" "}
        <Link to="/seller/help" className={textLink}>
          Ask us
        </Link>{" "}
        to change them. Buyers see only the name.
      </p>
      <Heading>What buyers read</Heading>
      {/* Starts again after saving, to show the handles as the server tidied them */}
      <About key={JSON.stringify(b)} b={b} />
    </div>
  );
}

const LABELS = {
  instagram: "Instagram",
  facebook: "Facebook",
  tiktok: "TikTok",
  whatsapp: "WhatsApp number",
};

function About({ b }: { b: BusinessStatus["business"] }) {
  const save = useSaveBusiness();
  const [form, setForm] = useState({ category: b.category, location: b.location, about: b.about });
  const [social, setSocial] = useState(b.social);
  const [problem, setProblem] = useState<string>();
  const set =
    (k: keyof typeof form) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
      setProblem(undefined);
      setForm((f) => ({ ...f, [k]: e.target.value }));
    };
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        if (!form.category) return setProblem("Choose what you sell.");
        if (form.location.trim().length < 3) return setProblem("Enter where the business is.");
        save.mutate({ ...form, social }, {
          onSuccess: () => toast.success("Saved."),
          onError: (err) => setProblem(errorMessage(err)),
        });
      }}
      className="mt-4 grid gap-5 sm:grid-cols-2"
    >
      <Field label="What do you sell?">
        <select value={form.category} onChange={set("category")} className={inputClass}>
          <option value="" disabled>
            Choose one
          </option>
          {BUSINESS_CATEGORIES.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
      </Field>
      <Field label="Where is it?">
        <input value={form.location} maxLength={120} onChange={set("location")} className={inputClass} />
      </Field>
      <div className="sm:col-span-2">
        <Field label="About your business" hint={`${form.about.length} of 600 letters`}>
          <textarea
            rows={4}
            maxLength={600}
            value={form.about}
            onChange={set("about")}
            className={inputClass}
          />
        </Field>
      </div>
      <fieldset className="grid gap-5 sm:col-span-2 sm:grid-cols-2">
        <legend className="mb-4 mt-4">
          <span className="block text-[18px] font-semibold tracking-[-0.025em]">Social media</span>
          <span className="mt-1 block text-[14px] text-muted-foreground">
            Buyers can open these from your page. Leave out any you don't use.
          </span>
        </legend>
        {NETWORKS.map((n) => (
          <Field key={n} label={LABELS[n]}>
            <input
              value={social[n]}
              placeholder={n === "whatsapp" ? "0712 345 678" : "@yourshop"}
              inputMode={n === "whatsapp" ? "tel" : undefined}
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              onChange={(e) => {
                setProblem(undefined);
                setSocial((s) => ({ ...s, [n]: e.target.value }));
              }}
              className={inputClass}
            />
          </Field>
        ))}
      </fieldset>
      {problem && (
        <p role="alert" className="text-[14px] font-medium text-destructive sm:col-span-2">
          {problem}
        </p>
      )}
      <button
        type="submit"
        disabled={save.isPending}
        className={wideGold + " sm:w-auto sm:justify-self-start sm:px-8"}
      >
        {save.isPending ? "Saving…" : "Save"}
      </button>
    </form>
  );
}
