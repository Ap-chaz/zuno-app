import { jsPDF } from "jspdf";
import { toast } from "sonner";
import { SUPPORT_EMAIL } from "@/lib/support";
import zunoLogo from "@/assets/zuno-logo-new.png";

/**
 * Shared receipt builder used by both the buyer receipt (app.transaction.$id)
 * and the seller payout receipt (seller.deliveries). Renders a single receipt
 * design onto an offscreen canvas, then exports it as a real PDF file via
 * jsPDF — so "Download" always produces an actual downloaded file, never the
 * browser print dialog, and looks the same on every screen size.
 */

export interface ReceiptRow {
  label: string;
  value: string;
}

export interface ReceiptData {
  id: string;
  kind: "payment" | "payout";
  dateLabel: string;
  greetingName?: string;
  rows: ReceiptRow[];
  totalLabel: string;
  totalValue: string;
  note?: string;
}

const INK = "#141a29";
const MUTED = "#6b7280";
const BORDER = "#e3e4e8";
const GOLD = "#f0a01e";

const SCALE = 3;
const CARD_W = 400 * SCALE;
const PAD = 32 * SCALE;
const INNER = CARD_W - PAD * 2;
const BOX_PAD = 18 * SCALE;

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  // Break words that are wider than the column on their own (long IDs, ISO
  // timestamps, references) so they never run past the card edge.
  const words: string[] = [];
  for (const word of text.split(" ")) {
    if (ctx.measureText(word).width <= maxWidth) {
      words.push(word);
      continue;
    }
    let chunk = "";
    for (const ch of word) {
      if (chunk && ctx.measureText(chunk + ch).width > maxWidth) {
        words.push(chunk);
        chunk = ch;
      } else {
        chunk += ch;
      }
    }
    if (chunk) words.push(chunk);
  }
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);
  return lines;
}

const FONT = "'Plus Jakarta Sans', 'Segoe UI', -apple-system, sans-serif";

const font = (weight: number, size: number) => `${weight} ${size * SCALE}px ${FONT}`;

/** Draws the receipt and returns its height, so it can be measured first and then drawn. */
function draw(ctx: CanvasRenderingContext2D, data: ReceiptData, logo: HTMLImageElement | null) {
  const text = (value: string, x: number, y: number, style: string, color = INK, right = false) => {
    ctx.font = style;
    ctx.fillStyle = color;
    ctx.fillText(value, right ? x - ctx.measureText(value).width : x, y);
  };
  const line = (x1: number, x2: number, y: number) => {
    ctx.strokeStyle = BORDER;
    ctx.lineWidth = SCALE;
    ctx.beginPath();
    ctx.moveTo(x1, y);
    ctx.lineTo(x2, y);
    ctx.stroke();
  };
  const right = CARD_W - PAD;

  // Logo on the left, what this is on the right.
  let y = 32 * SCALE;
  if (logo) {
    // The file has empty space around the mark; cut it off so it lines up with the text.
    ctx.drawImage(logo, 44, 42, 104, 96, PAD, y, 52 * SCALE, 48 * SCALE);
  } else {
    text("ZUNO", PAD, y + 32 * SCALE, font(800, 24));
  }
  text(
    data.kind === "payment" ? "Payment receipt" : "Payout receipt",
    right,
    y + 20 * SCALE,
    font(600, 13),
    INK,
    true,
  );
  text(data.dateLabel, right, y + 38 * SCALE, font(500, 11), MUTED, true);
  y += 92 * SCALE;

  // The amount.
  text(data.totalLabel, PAD, y, font(500, 12), MUTED);
  y += 36 * SCALE;
  text(data.totalValue, PAD, y, font(700, 32));
  y += 24 * SCALE;
  const done = data.kind === "payment" ? "Payment received" : "Deal finished";
  ctx.fillStyle = GOLD;
  ctx.beginPath();
  ctx.arc(PAD + 7 * SCALE, y - 4 * SCALE, 7 * SCALE, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6 * SCALE;
  ctx.lineCap = ctx.lineJoin = "round";
  ctx.beginPath();
  ctx.moveTo(PAD + 4 * SCALE, y - 4 * SCALE);
  ctx.lineTo(PAD + 6.2 * SCALE, y - 1.8 * SCALE);
  ctx.lineTo(PAD + 10 * SCALE, y - 6.4 * SCALE);
  ctx.stroke();
  text(done, PAD + 21 * SCALE, y, font(600, 12));
  y += 26 * SCALE;

  // The details, one neat row each inside an outlined panel.
  const top = y;
  const rows = [
    ...(data.greetingName ? [{ label: "Paid by", value: data.greetingName }] : []),
    ...data.rows,
    { label: "Deal number", value: data.id },
  ];
  y += 8 * SCALE;
  rows.forEach((row, i) => {
    ctx.font = font(500, 12);
    const labelW = ctx.measureText(row.label).width;
    ctx.font = font(600, 12);
    const lines = wrapText(ctx, row.value, INNER - BOX_PAD * 2 - labelW - 16 * SCALE);
    if (i > 0) line(PAD + BOX_PAD, right - BOX_PAD, y);
    y += 22 * SCALE;
    text(row.label, PAD + BOX_PAD, y, font(500, 12), MUTED);
    lines.forEach((l, n) => {
      if (n > 0) y += 17 * SCALE;
      text(l, right - BOX_PAD, y, font(600, 12), INK, true);
    });
    y += 14 * SCALE;
  });
  y += 8 * SCALE;
  ctx.strokeStyle = BORDER;
  ctx.lineWidth = SCALE;
  ctx.beginPath();
  ctx.roundRect(PAD, top, INNER, y - top, 16 * SCALE);
  ctx.stroke();

  if (data.note) {
    y += 26 * SCALE;
    ctx.font = font(500, 11);
    for (const l of wrapText(ctx, data.note, INNER)) {
      text(l, PAD, y, font(500, 11), MUTED);
      y += 17 * SCALE;
    }
    y -= 17 * SCALE;
  }

  y += 26 * SCALE;
  line(PAD, right, y);
  y += 24 * SCALE;
  text(SUPPORT_EMAIL, PAD, y, font(500, 11), MUTED);
  text("escrowzuno.co.ke", right, y, font(500, 11), MUTED, true);
  return Math.ceil(y + 28 * SCALE);
}

async function renderCanvas(data: ReceiptData): Promise<HTMLCanvasElement> {
  const logo = await loadImage(zunoLogo);
  await Promise.all([500, 600, 700].map((w) => document.fonts.load(font(w, 12)))).catch(() => {});

  const height = draw(document.createElement("canvas").getContext("2d")!, data, logo);
  const canvas = document.createElement("canvas");
  canvas.width = CARD_W;
  canvas.height = height;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, CARD_W, height);
  draw(ctx, data, logo);
  return canvas;
}

async function buildPdfBlob(data: ReceiptData): Promise<{ blob: Blob; canvas: HTMLCanvasElement }> {
  const canvas = await renderCanvas(data);
  const imgData = canvas.toDataURL("image/png", 1.0);

  const pxToMm = 25.4 / 96;
  const pdfW = (canvas.width / SCALE) * pxToMm;
  const pdfH = (canvas.height / SCALE) * pxToMm;

  const pdf = new jsPDF({
    unit: "mm",
    format: [pdfW, pdfH],
  });
  pdf.addImage(imgData, "PNG", 0, 0, pdfW, pdfH, undefined, "FAST");
  const blob = pdf.output("blob");
  return { blob, canvas };
}

function filenameFor(data: ReceiptData) {
  return `ZUNO-Receipt-${data.id}.pdf`;
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Instagram, Facebook, TikTok and similar in-app browsers deliberately block
 * `<a download>` — it fails silently with no error to catch. Their one
 * reliable escape hatch is the native OS share sheet, so we detect these
 * webviews and route "download" through Share instead. */
function isInAppBrowser(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Instagram|FBAN|FBAV|FB_IAB|Line\/|MicroMessenger|TikTok|Snapchat/i.test(
    navigator.userAgent || "",
  );
}

async function tryNativeShare(
  blob: Blob,
  filename: string,
  id: string,
): Promise<"shared" | "cancelled" | "unsupported"> {
  const nav = navigator as Navigator & {
    canShare?: (data?: ShareData) => boolean;
    share?: (data: ShareData) => Promise<void>;
  };

  try {
    const file = new File([blob], filename, { type: "application/pdf" });
    if (nav.canShare?.({ files: [file] }) && nav.share) {
      await nav.share({ files: [file], title: filename, text: `ZUNO receipt #${id}` });
      return "shared";
    }
    if (nav.share) {
      await nav.share({ title: filename, text: `ZUNO receipt #${id}` });
      return "shared";
    }
    return "unsupported";
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") return "cancelled";
    return "unsupported";
  }
}

/** Generates the receipt PDF and downloads it directly — no popup window,
 * no print dialog. Works the same on mobile and desktop. Inside in-app
 * browsers (Instagram, Facebook, TikTok…) where downloads are blocked, this
 * falls back to the native share sheet automatically. */
export async function downloadReceipt(data: ReceiptData): Promise<void> {
  try {
    const { blob } = await buildPdfBlob(data);
    const filename = filenameFor(data);

    if (isInAppBrowser()) {
      const result = await tryNativeShare(blob, filename, data.id);
      if (result === "shared" || result === "cancelled") return;
      toast.info(
        'Downloads are blocked inside this app. Tap the ⋯ menu and choose "Open in Browser", then try again.',
      );
      return;
    }

    triggerBlobDownload(blob, filename);
  } catch {
    toast.error("Couldn't generate the receipt. Please try again.");
  }
}

/** Shares the receipt PDF via the native share sheet when available (mobile
 * Safari/Chrome), otherwise falls back to a plain download. */
export async function shareReceipt(data: ReceiptData): Promise<void> {
  try {
    const { blob } = await buildPdfBlob(data);
    const filename = filenameFor(data);
    const result = await tryNativeShare(blob, filename, data.id);
    if (result === "shared" || result === "cancelled") return;

    if (isInAppBrowser()) {
      toast.info(
        'Sharing isn\'t available here. Tap the ⋯ menu and choose "Open in Browser", then try again.',
      );
      return;
    }

    triggerBlobDownload(blob, filename);
    toast.info("Sharing isn't supported on this browser — downloaded the receipt instead.");
  } catch {
    toast.error("Couldn't share the receipt. Please try again.");
  }
}

/** Renders the receipt as a PNG data URL for on-screen preview (used by the
 * receipt view before the user chooses to download or share). */
export async function getReceiptImageDataUrl(data: ReceiptData): Promise<string> {
  const canvas = await renderCanvas(data);
  return canvas.toDataURL("image/png", 1.0);
}
