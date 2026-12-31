import { Copy, Download } from "lucide-react";
import { toast } from "sonner";

const button =
  "inline-flex h-10 items-center justify-center gap-2 rounded-full bg-surface-2 px-4 text-[14px] font-medium transition-opacity hover:opacity-75";

/** Shown once: only scrambled copies are kept on the server. */
export function BackupCodes({ codes }: { codes: string[] }) {
  const text = codes.join("\n");
  const save = () => {
    const url = URL.createObjectURL(
      new Blob([`ZUNO admin backup codes\nEach code works once.\n\n${text}\n`], {
        type: "text/plain",
      }),
    );
    Object.assign(document.createElement("a"), {
      href: url,
      download: "zuno-backup-codes.txt",
    }).click();
    URL.revokeObjectURL(url);
  };
  return (
    <div>
      <ul className="grid grid-cols-2 gap-x-4 gap-y-2.5 rounded-[14px] border border-border p-4 [font-family:ui-monospace,Menlo,Consolas,monospace] text-[14px] tabular-nums">
        {codes.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ul>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          className={button}
          onClick={() =>
            navigator.clipboard.writeText(text).then(
              () => toast.success("Copied."),
              () => toast.error("Couldn't copy. Download them instead."),
            )
          }
        >
          <Copy className="h-4 w-4" aria-hidden /> Copy
        </button>
        <button type="button" className={button} onClick={save}>
          <Download className="h-4 w-4" aria-hidden /> Download
        </button>
      </div>
    </div>
  );
}
