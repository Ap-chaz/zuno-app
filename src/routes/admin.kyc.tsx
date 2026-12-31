import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { BadgeCheck, ImageOff } from "lucide-react";
import { toast } from "sonner";
import { EmptyState, ErrorState, ListSkeleton } from "@/components/common/StateViews";
import { AdminGate } from "@/components/zuno/AdminGate";
import { AdminPage, AskDialog, type Ask } from "@/components/zuno/dash/admin";
import { Lines, textLink, wideGold, wideRed } from "@/components/zuno/dash/ui";
import { useAdminKyc, useKycPhotos, useReviewKyc } from "@/hooks/queries/useAdmin";
import { errorMessage } from "@/lib/api/client";
import type { AdminKycItem } from "@/services/admin.service";

export const Route = createFileRoute("/admin/kyc")({
  head: () => ({ meta: [{ title: "Identity checks — ZUNO Admin" }] }),
  component: () => (
    <AdminGate>
      <AdminKyc />
    </AdminGate>
  ),
});

function AdminKyc() {
  const { data: queue, isLoading, isError, refetch } = useAdminKyc();
  return (
    <AdminPage
      title="Identity checks"
      intro="Compare the ID photos and selfie with the details. Approving a seller makes them Tier 1. Anyone you turn down can send theirs again."
    >
      {isLoading ? (
        <ListSkeleton rows={3} />
      ) : isError ? (
        <ErrorState description="Couldn't load the identity checks." onRetry={() => refetch()} />
      ) : queue?.length ? (
        <ul className="space-y-4">
          {queue.map((k) => (
            <KycCard key={k.id} item={k} />
          ))}
        </ul>
      ) : (
        <EmptyState icon={BadgeCheck} title="Nobody is waiting" />
      )}
    </AdminPage>
  );
}

function KycCard({ item: k }: { item: AdminKycItem }) {
  const review = useReviewKyc();
  const [ask, setAsk] = useState<Ask | null>(null);
  const looked = useKycPhotos(k.id, k.automatic);
  const photos = k.automatic ? looked.data : k;

  const submit = (decision: "APPROVED" | "REJECTED", reason = "") =>
    review.mutate(
      {
        id: k.id,
        decision,
        notes: decision === "APPROVED" ? "Documents verified." : reason,
        reason,
      },
      {
        onSuccess: () =>
          toast.success(decision === "APPROVED" ? `${k.fullName} approved.` : "Turned down."),
        onError: (e) => toast.error(errorMessage(e)),
      },
    );

  const rows: [string, string][] = [
    ["Phone", k.phone],
    ["ID number", k.nationalId || "Not read"],
  ];
  if (k.email) rows.push(["Email", k.email]);
  if (k.dob) rows.push(["Date of birth", k.dob]);
  if (k.businessName)
    rows.push(["Business", k.businessName + (k.businessType ? ` (${k.businessType})` : "")]);
  if (k.kraPin) rows.push(["KRA PIN", k.kraPin]);

  return (
    <li className="rounded-[16px] border border-border p-4 sm:p-6">
      <h2 className="text-[16px] font-semibold tracking-[-0.015em]">{k.fullName}</h2>
      <div className="mt-2">
        <Lines rows={rows} />
      </div>
      {k.automatic && (
        <div className="mt-4 rounded-[12px] bg-surface-2 p-4 text-[14px]">
          <p className="font-semibold">The automatic check needs you to decide</p>
          {k.problems.length > 0 && (
            <ul className="mt-1.5 list-disc space-y-1 pl-5 text-muted-foreground">
              {k.problems.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
          )}
        </div>
      )}
      {looked.isError ? (
        <p className="mt-4 text-[14px] text-muted-foreground">
          The photos couldn't be loaded.{" "}
          <button type="button" onClick={() => looked.refetch()} className={textLink}>
            Try again
          </button>
        </p>
      ) : (
        <div className="mt-4 grid grid-cols-3 gap-2.5 sm:gap-3">
          <Photo label="ID front" url={photos?.idFrontUrl} />
          <Photo label="ID back" url={photos?.idBackUrl} />
          <Photo label="Selfie" url={photos?.selfieUrl} />
        </div>
      )}
      <div className="mt-6 grid grid-cols-2 gap-2.5">
        <button
          type="button"
          disabled={review.isPending}
          onClick={() =>
            setAsk({
              title: `Turn down ${k.fullName}?`,
              text: "They'll see your reason and can send their documents again.",
              confirm: "Turn down",
              danger: true,
              fields: [{ name: "reason", label: "What should they fix?", multiline: true }],
              check: (v) =>
                v.reason.trim().length < 10
                  ? "Tell them what to fix, in at least 10 characters."
                  : undefined,
              run: (v) => submit("REJECTED", v.reason.trim()),
            })
          }
          className={wideRed}
        >
          Turn down
        </button>
        <button
          type="button"
          disabled={review.isPending || (k.automatic && !photos)}
          onClick={() => submit("APPROVED")}
          className={wideGold}
        >
          {review.isPending ? "Saving…" : "Approve"}
        </button>
      </div>
      <AskDialog ask={ask} onClose={() => setAsk(null)} />
    </li>
  );
}

function Photo({ label, url }: { label: string; url?: string }) {
  const caption = (
    <span className="mt-1.5 block text-[13px] text-muted-foreground">
      {url ? label : `No ${label}`}
    </span>
  );
  const frame = "aspect-[4/3] w-full rounded-[12px] bg-surface-2";
  return url ? (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      aria-label={`Open ${label} full size`}
      className="block transition-opacity hover:opacity-80"
    >
      <img src={url} alt="" className={frame + " object-cover"} loading="lazy" />
      {caption}
    </a>
  ) : (
    <div>
      <span className={frame + " grid place-items-center text-muted-foreground"}>
        <ImageOff className="h-5 w-5" aria-hidden />
      </span>
      {caption}
    </div>
  );
}
