/* Label above every section title: a page number in ZUNO's ledger. */
export function ChapterMark({ n, title }: { n: number; title: string }) {
  return (
    <p className="label-mono flex gap-3">
      <span className="opacity-50">{String(n).padStart(2, "0")}</span>
      {title}
    </p>
  );
}
