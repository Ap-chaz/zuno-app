import { useNavigate } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { setKycIntent } from "@/lib/zuno-kyc";

/**
 * Controlled "verify your identity" dialog for gating a single action
 * (e.g. marking an order shipped) without blocking the whole page the way
 * <KycGate> does.
 */
export function KycRequiredDialog({
  open,
  onOpenChange,
  title = "Verify your identity first",
  description = "Identity verification (KYC) is required before you can do this on ZUNO. It only takes a few minutes and you only do it once.",
  cancelLabel = "Not now",
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title?: string;
  description?: string;
  cancelLabel?: string;
}) {
  const navigate = useNavigate();

  const handleVerify = () => {
    const intent =
      typeof window !== "undefined" ? window.location.pathname + window.location.search : "/seller";
    setKycIntent(intent);
    navigate({ to: "/auth/kyc", search: { redirect: intent } as never });
  };

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-w-md">
        <AlertDialogHeader>
          <div className="mx-auto mb-2 grid h-12 w-12 place-items-center rounded-full bg-primary text-gold-foreground sm:mx-0">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <AlertDialogTitle className="text-xl">{title}</AlertDialogTitle>
          <AlertDialogDescription className="text-[14px] leading-relaxed">
            {description}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel className="rounded-full">{cancelLabel}</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleVerify}
            className="rounded-full bg-primary text-gold-foreground hover:bg-primary hover:opacity-85"
          >
            Verify now
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
