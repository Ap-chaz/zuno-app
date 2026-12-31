/** Whole shillings where possible: "KES 5,063". The space never breaks. */
export const kes = (n: number) =>
  "KES\u00a0" + n.toLocaleString("en-KE", { maximumFractionDigits: 2 });
