import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { CircleAlert } from "lucide-react";
import { toast } from "sonner";
import { Notice, Page, wideGold } from "@/components/zuno/dash/ui";

export const Route = createFileRoute("/app/scan")({
  head: () => ({ meta: [{ title: "Scan QR — ZUNO" }] }),
  component: ScanQR,
});

function ScanQR() {
  const navigate = useNavigate();
  const containerId = "zuno-qr-reader";
  const scannerRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(null);
  const [status, setStatus] = useState<
    "idle" | "starting" | "scanning" | "denied" | "error" | "success"
  >("idle");
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [result, setResult] = useState<string>("");

  useEffect(() => {
    let cancelled = false;

    async function start() {
      setStatus("starting");
      try {
        const mod = await import("html5-qrcode");
        const Html5Qrcode = mod.Html5Qrcode;
        if (cancelled) return;

        // Request camera permission by enumerating devices via getUserMedia first
        try {
          const stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: "environment" },
          });
          stream.getTracks().forEach((t) => t.stop());
        } catch (permErr) {
          const name = (permErr as DOMException)?.name || "";
          if (name === "NotAllowedError" || name === "PermissionDeniedError") {
            setStatus("denied");
            return;
          }
          throw permErr;
        }

        const scanner = new Html5Qrcode(containerId, { verbose: false });
        scannerRef.current = scanner as unknown as { stop: () => Promise<void>; clear: () => void };

        await scanner.start(
          { facingMode: "environment" },
          { fps: 10, qrbox: { width: 240, height: 240 } },
          async (decodedText: string) => {
            if (cancelled) return;
            setResult(decodedText);
            setStatus("success");
            try {
              await scanner.stop();
              scanner.clear();
            } catch {
              /* noop */
            }
            toast.success("QR code scanned");
            // Route based on payload
            setTimeout(() => {
              // Only ever navigate inside ZUNO. Anything else is refused (no open redirects).
              const seller = decodedText.match(/^zuno:seller:([A-Za-z0-9_-]+)$/);
              const pay = decodedText.match(/^zuno:pay:([A-Za-z0-9_-]+)$/);
              let internal: string | null = null;
              try {
                const u = new URL(decodedText);
                if (u.origin === window.location.origin) internal = u.pathname + u.search;
              } catch {
                /* not a URL */
              }
              if (seller) {
                navigate({ to: "/app/seller/$id", params: { id: seller[1] } });
              } else if (pay) {
                navigate({ to: "/pay/$transactionId", params: { transactionId: pay[1] } });
              } else if (internal && /^\/(pay|app\/seller)\//.test(internal)) {
                window.location.assign(internal);
              } else {
                toast.error("That QR code isn't a ZUNO code.");
                setStatus("error");
                setErrorMsg(
                  "That QR code isn't a ZUNO code. Only ZUNO seller and payment codes are accepted.",
                );
              }
            }, 800);
          },
          () => {
            /* ignore per-frame decode errors */
          },
        );
        if (!cancelled) setStatus("scanning");
      } catch (err) {
        console.error(err);
        if (!cancelled) {
          setErrorMsg((err as Error)?.message || "Unable to start camera");
          setStatus("error");
        }
      }
    }

    start();

    return () => {
      cancelled = true;
      const s = scannerRef.current;
      if (s) {
        s.stop()
          .then(() => s.clear())
          .catch(() => {
            try {
              s.clear();
            } catch {
              /* noop */
            }
          });
      }
    };
  }, [navigate]);

  return (
    <Page title="Scan a code" back="/app">
      <div className="max-w-[560px]">
        <div className="overflow-hidden rounded-[16px] bg-black">
          <div id={containerId} className="min-h-[360px] w-full" />
        </div>
        <div className="mt-5 text-[15px]" role="status">
          {status === "starting" && <p className="text-muted-foreground">Opening the camera…</p>}
          {status === "scanning" && <p>Point your camera at a ZUNO code.</p>}
          {status === "success" && <p className="break-words font-semibold">Scanned: {result}</p>}
          {status === "denied" && (
            <>
              <Notice icon={CircleAlert} tone="red">
                ZUNO can't use your camera. Allow it in your phone or browser settings, then try
                again.
              </Notice>
              <button
                type="button"
                onClick={() => window.location.reload()}
                className={wideGold + " mt-4"}
              >
                Try again
              </button>
            </>
          )}
          {status === "error" && (
            <Notice icon={CircleAlert} tone="red">
              {errorMsg}
            </Notice>
          )}
        </div>
      </div>
    </Page>
  );
}
