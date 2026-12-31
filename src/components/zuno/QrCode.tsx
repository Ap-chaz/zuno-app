import { useEffect, useState } from "react";

/** Draws a QR code on this device. The text is never sent anywhere. */
export function QrCode({ text, label }: { text: string; label: string }) {
  const [drawing, setDrawing] = useState<{ size: number; path: string }>();
  useEffect(() => {
    let current = true;
    import("html5-qrcode/third_party/zxing-js.umd.js").then((module) => {
      if (!current) return;
      const lib = (module as unknown as { default?: typeof module }).default ?? module;
      const matrix = lib.QRCodeEncoder.encode(
        text,
        lib.QRCodeDecoderErrorCorrectionLevel.M,
      ).getMatrix();
      const size = matrix.getWidth();
      let path = "";
      for (let y = 0; y < size; y++)
        for (let x = 0; x < size; x++) if (matrix.get(x, y) === 1) path += `M${x} ${y}h1v1h-1z`;
      setDrawing({ size, path });
    });
    return () => {
      current = false;
    };
  }, [text]);

  // Always dark on white, in dark mode too: some apps can't read it the other way round.
  // Every square is exactly 4 dots wide. Uneven squares are hard for some cameras to read.
  return (
    <div className="grid min-h-[196px] w-fit min-w-[196px] place-items-center rounded-[16px] border border-border bg-white p-4">
      {drawing && (
        <svg
          role="img"
          aria-label={label}
          viewBox={`0 0 ${drawing.size} ${drawing.size}`}
          shapeRendering="crispEdges"
          width={drawing.size * 4}
          height={drawing.size * 4}
        >
          <path d={drawing.path} fill="#000" />
        </svg>
      )}
    </div>
  );
}
