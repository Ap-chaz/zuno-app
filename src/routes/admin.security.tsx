import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { KeyRound, Smartphone } from "lucide-react";
import { toast } from "sonner";
import { ErrorState, ListSkeleton } from "@/components/common/StateViews";
import { AdminGate } from "@/components/zuno/AdminGate";
import { BackupCodes } from "@/components/zuno/BackupCodes";
import { AdminPage, AskDialog, type Ask } from "@/components/zuno/dash/admin";
import { Circle, wideSoft } from "@/components/zuno/dash/ui";
import { errorMessage } from "@/lib/api/client";
import { authService } from "@/services/auth.service";

export const Route = createFileRoute("/admin/security")({
  head: () => ({ meta: [{ title: "Sign-in security — ZUNO Admin" }] }),
  component: () => (
    <AdminGate>
      <Security />
    </AdminGate>
  ),
});

const codeField = [{ name: "code", label: "Code from your app, or a backup code" }];
const checkCode = (v: Record<string, string>) =>
  v.code.trim().length < 6 ? "Enter the 6 digits from your app." : undefined;

function Security() {
  const client = useQueryClient();
  const key = ["admin", "two-factor"];
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: key,
    queryFn: () => authService.twoFactorState(),
  });
  const [ask, setAsk] = useState<Ask | null>(null);
  const [codes, setCodes] = useState<string[]>();

  const replace = async (code: string) => {
    try {
      setCodes(await authService.newBackupCodes(code));
      await client.invalidateQueries({ queryKey: key });
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };
  const move = async (code: string) => {
    try {
      await authService.removeTwoFactor(code);
      await authService.logout();
      window.location.assign("/auth/login");
    } catch (e) {
      toast.error(errorMessage(e));
    }
  };

  return (
    <AdminPage
      title="Sign-in security"
      intro="Signing in to the admin panel takes your password and a code from your phone."
    >
      {isLoading ? (
        <ListSkeleton rows={2} />
      ) : isError || !data ? (
        <ErrorState description="Couldn't load this page." onRetry={() => refetch()} />
      ) : (
        <div className="max-w-[620px] space-y-4">
          <Card
            icon={Smartphone}
            title="Authenticator app is on"
            text="Getting a new phone? Remove this one, then set up the new one when you sign in."
            action="Move to a new phone"
            onClick={() =>
              setAsk({
                title: "Move to a new phone?",
                text: "You'll be signed out everywhere. Sign in again to set up the new phone.",
                confirm: "Remove this phone",
                danger: true,
                fields: codeField,
                check: checkCode,
                run: (v) => void move(v.code.trim()),
              })
            }
          />
          <Card
            icon={KeyRound}
            title={`${data.backupCodesLeft} backup ${data.backupCodesLeft === 1 ? "code" : "codes"} left`}
            text="They get you in if you lose your phone. Each one works once."
            action="Get new backup codes"
            onClick={() =>
              setAsk({
                title: "Get new backup codes?",
                text: "Your old backup codes will stop working.",
                confirm: "Get new codes",
                fields: codeField,
                check: checkCode,
                run: (v) => void replace(v.code.trim()),
              })
            }
          >
            {codes && (
              <div className="mt-5">
                <p className="mb-3 text-[14px] font-semibold">
                  Save these now. You won't see them again.
                </p>
                <BackupCodes codes={codes} />
              </div>
            )}
          </Card>
        </div>
      )}
      <AskDialog ask={ask} onClose={() => setAsk(null)} />
    </AdminPage>
  );
}

function Card({
  icon,
  title,
  text,
  action,
  onClick,
  children,
}: {
  icon: React.ComponentProps<typeof Circle>["icon"];
  title: string;
  text: string;
  action: string;
  onClick: () => void;
  children?: React.ReactNode;
}) {
  return (
    <section className="rounded-[16px] border border-border p-4 sm:p-6">
      <div className="flex gap-4">
        <Circle icon={icon} />
        <div className="min-w-0">
          <h2 className="text-[16px] font-semibold tracking-[-0.015em]">{title}</h2>
          <p className="mt-1 text-[14px] text-muted-foreground">{text}</p>
        </div>
      </div>
      {children}
      <button type="button" onClick={onClick} className={wideSoft + " mt-5"}>
        {action}
      </button>
    </section>
  );
}
