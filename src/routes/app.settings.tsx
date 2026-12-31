import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  Check,
  Eye,
  Fingerprint,
  Globe,
  KeyRound,
  Loader2,
  Moon,
  Smartphone,
  type LucideIcon,
} from "lucide-react";
import { toast } from "sonner";
import { Circle, ListRow, Page, RowGroup, Tag } from "@/components/zuno/dash/ui";
import { useTheme } from "@/components/zuno/ThemeToggle";
import { useAuth } from "@/hooks/useAuth";
import { authService } from "@/services/auth.service";
import { useLanguage } from "@/hooks/useLanguage";
import { useHideBalances } from "@/hooks/useHideBalances";
import { LANGUAGES } from "@/lib/i18n/translations";
import {
  clearBiometric,
  hasRegisteredBiometric,
  isBiometricSupported,
  registerBiometric,
} from "@/lib/webauthn";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

export const Route = createFileRoute("/app/settings")({
  head: () => ({ meta: [{ title: "Settings — ZUNO" }] }),
  component: () => <SettingsPage backTo="/app/account" />,
});

export function SettingsPage({ backTo = "/app/account" }: { backTo?: string }) {
  const { theme, toggle } = useTheme();
  const { user } = useAuth();
  const { language, setLanguage, t } = useLanguage();
  const [biometric, setBiometric] = useState(false);
  const [isRegistering, setIsRegistering] = useState(false);
  const { hidden: hideBalances, setHidden: setHideBalances } = useHideBalances();
  const [langOpen, setLangOpen] = useState(false);

  useEffect(() => {
    setBiometric(hasRegisteredBiometric());
  }, []);

  const handleBiometricToggle = async () => {
    if (biometric) {
      clearBiometric();
      authService.clearBiometricSession();
      setBiometric(false);
      toast.success("Biometric login turned off.");
      return;
    }
    if (!isBiometricSupported()) {
      toast.error("This device or browser doesn't support biometric login.");
      return;
    }
    setIsRegistering(true);
    try {
      const ok = await registerBiometric(user?.id ?? "zuno_user", user?.name ?? "ZUNO User");
      if (ok) {
        const currentSession = authService.getStoredSession();
        if (currentSession) authService.saveBiometricSession(currentSession);
        setBiometric(true);
        toast.success("Biometric login enabled on this device.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Couldn't set up biometric login.");
    } finally {
      setIsRegistering(false);
    }
  };

  const currentLanguageLabel = LANGUAGES.find((l) => l.code === language)?.nativeLabel ?? "English";

  return (
    <Page title={t("settings_title")} back={backTo}>
      <RowGroup title={t("settings_security")}>
        <Toggle
          icon={isRegistering ? Loader2 : Fingerprint}
          label={t("settings_biometric_login")}
          on={biometric}
          onChange={handleBiometricToggle}
          disabled={isRegistering}
          iconClassName={isRegistering ? "animate-spin" : undefined}
        />
        <Toggle
          icon={Eye}
          label={t("settings_hide_balances")}
          on={hideBalances}
          onChange={() => setHideBalances(!hideBalances)}
        />
        <ListRow icon={KeyRound} label={t("settings_change_password")} to="/auth/forgot" />
      </RowGroup>

      <RowGroup title={t("settings_payments")}>
        <li className="flex items-center gap-4 py-3">
          <Circle icon={Smartphone} />
          <span className="min-w-0 flex-1">
            <span className="block text-[15px] font-semibold leading-snug">M-Pesa</span>
            {user?.phone && (
              <span className="block text-[13px] text-muted-foreground">{user.phone}</span>
            )}
          </span>
        </li>
      </RowGroup>

      <RowGroup title={t("settings_preferences")}>
        <Toggle
          icon={Moon}
          label={t("settings_dark_mode")}
          on={theme === "dark"}
          onChange={toggle}
        />
        <ListRow
          icon={Globe}
          label={t("settings_language")}
          end={<Tag>{currentLanguageLabel}</Tag>}
          onClick={() => setLangOpen(true)}
        />
      </RowGroup>

      <Dialog open={langOpen} onOpenChange={setLangOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("settings_language")}</DialogTitle>
          </DialogHeader>
          <ul className="space-y-2">
            {LANGUAGES.map((l) => (
              <li key={l.code}>
                <button
                  type="button"
                  aria-pressed={language === l.code}
                  onClick={() => {
                    setLanguage(l.code);
                    setLangOpen(false);
                    toast.success(`Language set to ${l.nativeLabel}`);
                  }}
                  className={
                    "flex min-h-12 w-full items-center justify-between rounded-[12px] px-4 text-[15px] font-semibold transition-colors hover:bg-surface-2 " +
                    (language === l.code ? "bg-surface-2" : "")
                  }
                >
                  {l.nativeLabel}
                  {language === l.code && <Check className="h-5 w-5" aria-hidden />}
                </button>
              </li>
            ))}
          </ul>
          <p className="text-[13px] text-muted-foreground">
            The menu, Home, Settings and Account are translated so far.
          </p>
        </DialogContent>
      </Dialog>
    </Page>
  );
}

function Toggle({
  icon,
  label,
  on,
  onChange,
  disabled,
  iconClassName,
}: {
  icon: LucideIcon;
  label: string;
  on: boolean;
  onChange: () => void;
  disabled?: boolean;
  iconClassName?: string;
}) {
  return (
    <li className="flex items-center gap-4 py-3">
      <Circle icon={icon} className={iconClassName} />
      <span className="min-w-0 flex-1 text-[15px] font-semibold leading-snug">{label}</span>
      <button
        type="button"
        onClick={onChange}
        disabled={disabled}
        role="switch"
        aria-checked={on}
        aria-label={label}
        className={
          "relative flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors after:absolute after:-inset-2 disabled:opacity-60 " +
          (on ? "bg-primary" : "bg-foreground/20")
        }
      >
        <span
          className={
            "h-6 w-6 rounded-full bg-white transition-transform " + (on ? "translate-x-5" : "")
          }
        />
      </button>
    </li>
  );
}
