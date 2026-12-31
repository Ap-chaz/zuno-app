import { Children, isValidElement, type ReactElement, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Page } from "@/components/site/page/parts";

const POLICIES = [
  { to: "/terms", label: "Terms of service" },
  { to: "/privacy", label: "Privacy" },
  { to: "/dispute-policy", label: "Dispute policy" },
  { to: "/refund-policy", label: "Refund policy" },
  { to: "/returns-policy", label: "Returns policy" },
  { to: "/shipping-policy", label: "Shipping policy" },
  { to: "/acceptable-use", label: "Acceptable use" },
] as const;

const slug = (heading: string) => "section-" + parseInt(heading, 10);

/** Every policy page. The contents list is built from the h2 headings. */
export function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  updated: string;
  children: ReactNode;
}) {
  const parts = Children.toArray(children);
  const isHeading = (n: ReactNode): n is ReactElement<{ children: string }> =>
    isValidElement(n) && n.type === "h2";
  const headings = parts.filter(isHeading).map((h) => h.props.children);

  return (
    <Page>
      <header className="b-wrap pb-10 pt-14 lg:pb-14 lg:pt-24">
        <h1 className="p-title">{title}</h1>
        <p className="mt-5 text-muted-foreground">Last updated: {updated}</p>
      </header>
      <div className="b-wrap grid gap-12 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-24">
        <aside className="order-2 lg:order-1">
          <nav aria-label="Policies" className="border-t border-border pt-6 lg:sticky lg:top-24">
            <ul className="space-y-1">
              {POLICIES.map((p) => (
                <li key={p.to}>
                  <Link
                    to={p.to}
                    className="block rounded-[10px] px-3 py-2 text-[15px] text-muted-foreground transition-colors hover:text-foreground lg:-ml-3"
                    activeProps={{
                      className: "bg-surface-2 font-medium !text-foreground",
                      "aria-current": "page",
                    }}
                  >
                    {p.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        </aside>
        <article className="order-1 max-w-[68ch] border-t border-border pt-8 lg:order-2">
          {headings.length > 0 && (
            <details className="p-faq mb-10 rounded-[14px] bg-surface-2 px-5">
              <summary className="cursor-pointer list-none py-4 font-medium">On this page</summary>
              <ol className="space-y-2 pb-5">
                {headings.map((h) => (
                  <li key={h}>
                    <a
                      href={"#" + slug(h)}
                      className="text-muted-foreground underline decoration-1 underline-offset-4 hover:text-foreground"
                    >
                      {h}
                    </a>
                  </li>
                ))}
              </ol>
            </details>
          )}
          <div className="p-prose">
            {parts.map((n) =>
              isHeading(n) ? (
                <h2 key={n.key} id={slug(n.props.children)}>
                  {n.props.children}
                </h2>
              ) : (
                n
              ),
            )}
          </div>
        </article>
      </div>
    </Page>
  );
}
