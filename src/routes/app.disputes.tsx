import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  CircleHelp,
  Loader2,
  Lock,
  PackageX,
  Paperclip,
  ShieldAlert,
  TriangleAlert,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import {
  Circle,
  Field,
  Heading,
  inputClass,
  ListRow,
  Notice,
  Page,
  Tag,
  textLink,
  wideGold,
} from "@/components/zuno/dash/ui";
import { isOpenDispute } from "@/components/zuno/dash/deals";
import { ListSkeleton } from "@/components/common/StateViews";
import { useCreateDispute, useDisputes } from "@/hooks/queries/useDisputes";
import { useTransactions } from "@/hooks/queries/useTransactions";
import { disputesService } from "@/services/disputes.service";
import { displayDate } from "@/lib/api/mappers";
import { errorMessage } from "@/lib/api/client";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface DisputeReason {
  title: string;
  desc: string;
  icon: LucideIcon;
}
const BUYER_REASONS: DisputeReason[] = [
  {
    title: "Item not received",
    desc: "The seller hasn't delivered in the time agreed",
    icon: PackageX,
  },
  {
    title: "Item not as described",
    desc: "It's different from what you agreed",
    icon: ShieldAlert,
  },
  { title: "Damaged on arrival", desc: "It came broken or doesn't work", icon: TriangleAlert },
  { title: "Other issue", desc: "Tell us what happened", icon: CircleHelp },
];

/** Statuses the API accepts a dispute for. */
const DISPUTABLE = ["Funded", "Protected", "In transit", "Inspection"];

export const Route = createFileRoute("/app/disputes")({
  head: () => ({ meta: [{ title: "Disputes — ZUNO" }] }),
  validateSearch: (s: Record<string, unknown>): { tx?: string } => ({
    tx: typeof s.tx === "string" ? s.tx : undefined,
  }),
  component: BuyerDisputes,
});

function BuyerDisputes() {
  const { tx } = Route.useSearch();
  return (
    <Disputes
      helpTo="/help"
      threadBase="/app/dispute"
      emptyOrdersLabel="No paid orders to report"
      reasons={BUYER_REASONS}
      presetTx={tx}
    />
  );
}

export function Disputes({
  helpTo,
  threadBase,
  emptyOrdersLabel,
  reasons,
  presetTx,
}: {
  helpTo: string;
  threadBase: string;
  emptyOrdersLabel: string;
  reasons: DisputeReason[];
  presetTx?: string;
}) {
  const { data: disputes, isLoading } = useDisputes();
  const { data: txs } = useTransactions();
  const orderOptions = (txs ?? [])
    .filter((t) => DISPUTABLE.includes(t.status))
    .map((t) => ({ id: t.id, label: `${t.item} · ${t.buyerName ?? t.seller}` }));
  const [openReason, setOpenReason] = useState<string | null>(null);
  const [transactionId, setTransactionId] = useState(presetTx ?? "");
  const [description, setDescription] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const createDispute = useCreateDispute();

  const resetForm = () => {
    setOpenReason(null);
    setTransactionId("");
    setDescription("");
    setFile(null);
  };

  const handleSubmit = async () => {
    if (!transactionId || !openReason) return toast.error("Select the order.");
    if (description.trim().length < 20)
      return toast.error("Describe what happened in at least 20 characters.");
    setBusy(true);
    try {
      const d = await createDispute.mutateAsync({ transactionId, reason: openReason, description });
      if (file) {
        try {
          await disputesService.uploadEvidence(d.id, file, "photo");
        } catch {
          toast.error(
            "Dispute filed, but the evidence upload failed. Add it from the dispute page.",
          );
        }
      }
      toast.success("Dispute filed. Our team will review it.");
      resetForm();
    } catch (e) {
      toast.error(errorMessage(e, "Couldn't file the dispute."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page title="Disputes">
      <Notice icon={Lock}>
        When you report a problem, the money stays in the vault until it's settled.
      </Notice>

      {isLoading ? (
        <div className="mt-8">
          <ListSkeleton rows={1} />
        </div>
      ) : (
        !!disputes?.length && (
          <>
            <Heading>Your disputes</Heading>
            <ul className="mt-2">
              {disputes.map((d) => {
                const deal = txs?.find((t) => t.id === d.transactionId);
                const open = isOpenDispute(d);
                return (
                  <li key={d.id}>
                    <Link
                      to={`${threadBase}/$id` as never}
                      params={{ id: d.id } as never}
                      className="-mx-3 grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3.5 rounded-[16px] px-3 py-4 transition-colors hover:bg-surface-2/70 sm:gap-4"
                    >
                      <Circle icon={TriangleAlert} tone={open ? "red" : "plain"} />
                      <span className="min-w-0">
                        <span className="block truncate text-[15px] font-semibold">
                          {deal?.item ?? `Deal ${d.transactionId}`}
                        </span>
                        <span className="block text-[13px] leading-snug text-muted-foreground">
                          <span className="inline-block first-letter:uppercase">{d.reason}</span>
                          {d.createdAt && ` · ${displayDate(d.createdAt)}`}
                        </span>
                      </span>
                      <Tag tone={open ? "red" : "plain"}>
                        {d.status === "under_review" ? "With ZUNO" : open ? "Open" : "Settled"}
                      </Tag>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </>
        )
      )}

      <Heading>What went wrong?</Heading>
      <ul className="mt-2">
        {reasons.map((r) => (
          <ListRow
            key={r.title}
            icon={r.icon}
            label={r.title}
            note={r.desc}
            onClick={() => setOpenReason(r.title)}
          />
        ))}
      </ul>

      <Dialog open={openReason !== null} onOpenChange={(open) => !open && setOpenReason(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{openReason}</DialogTitle>
            <DialogDescription>Choose the deal and tell us what happened.</DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <Select value={transactionId} onValueChange={setTransactionId}>
              <SelectTrigger aria-label="Deal" className={inputClass + " h-auto"}>
                <SelectValue placeholder="Choose a deal" />
              </SelectTrigger>
              <SelectContent>
                {orderOptions.length === 0 ? (
                  <div className="px-3 py-2 text-[14px] text-muted-foreground">
                    {emptyOrdersLabel}
                  </div>
                ) : (
                  orderOptions.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {o.label}
                    </SelectItem>
                  ))
                )}
              </SelectContent>
            </Select>
            <Field label="What happened?" hint="At least 20 characters">
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={4}
                className={inputClass}
              />
            </Field>
            <label className="flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-full bg-surface-2 px-5 text-[14px] font-semibold focus-within:ring-2 focus-within:ring-ring hover:opacity-80">
              <Paperclip className="h-4 w-4 shrink-0" aria-hidden />
              <span className="truncate">{file ? file.name : "Add a photo or PDF (optional)"}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                className="sr-only"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>
          <DialogFooter>
            <button type="button" onClick={handleSubmit} disabled={busy} className={wideGold}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              Send report
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <p className="mt-10 text-[14px] text-muted-foreground">
        Need help first?{" "}
        <Link to={helpTo as never} className={textLink + " text-foreground"}>
          Contact support
        </Link>
      </p>
    </Page>
  );
}
