// html5-qrcode ships this file (it reads QR codes with it) without types. We only draw with it.
declare module "html5-qrcode/third_party/zxing-js.umd.js" {
  interface Matrix {
    getWidth(): number;
    getHeight(): number;
    get(x: number, y: number): number;
  }
  export const QRCodeDecoderErrorCorrectionLevel: { M: unknown };
  export const QRCodeEncoder: { encode(text: string, level: unknown): { getMatrix(): Matrix } };
}
