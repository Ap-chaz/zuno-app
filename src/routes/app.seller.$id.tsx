import { createFileRoute, Link } from "@tanstack/react-router";
import { VerificationBadge } from "@/components/zuno/VerificationBadge";
import {
  Facebook,
  Globe,
  Instagram,
  MapPin,
  MessageCircle,
  ShieldCheck,
  Tag as TagIcon,
} from "lucide-react";
import {
  Figures,
  Heading,
  Initials,
  Notice,
  Page,
  textLink,
  wideGold,
  swipeRow,
} from "@/components/zuno/dash/ui";
import { CardSkeleton, ErrorState } from "@/components/common/StateViews";
import { useSeller } from "@/hooks/queries/useSellers";

export const Route = createFileRoute("/app/seller/$id")({
  head: () => ({ meta: [{ title: "Seller — ZUNO" }] }),
  component: SellerProfile,
});

// TikTok isn't in lucide; use a small inline glyph.
function TikTokIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
      <path d="M19.5 8.6a6.6 6.6 0 0 1-3.9-1.3v7.4a5.3 5.3 0 1 1-5.3-5.3c.3 0 .6 0 .9.1v2.6a2.7 2.7 0 1 0 1.9 2.6V2h2.5a4 4 0 0 0 3.9 3.9V8.6z" />
    </svg>
  );
}

function SellerProfile() {
  const { id } = Route.useParams();
  const { data: seller, isLoading, isError, refetch } = useSeller(id);

  if (isLoading) {
    return (
      <Page title="Seller" back="/app/sellers">
        <div className="space-y-4">
          <CardSkeleton className="h-24" />
          <CardSkeleton className="h-40" />
        </div>
      </Page>
    );
  }
  if (isError || !seller) {
    return (
      <Page title="Seller" back="/app/sellers">
        <ErrorState
          title="Seller not found"
          description="This profile may have moved or doesn't exist."
          onRetry={() => refetch()}
        />
        <Link to="/app/sellers" className={"mt-5 inline-block text-[14px] " + textLink}>
          Back to all sellers
        </Link>
      </Page>
    );
  }

  const links = seller.links ?? {};
  const linkItems = [
    links.instagram && {
      key: "instagram",
      label: "Instagram",
      url: links.instagram,
      icon: Instagram,
    },
    links.facebook && { key: "facebook", label: "Facebook", url: links.facebook, icon: Facebook },
    links.tiktok && { key: "tiktok", label: "TikTok", url: links.tiktok, icon: TikTokIcon },
    links.whatsapp && {
      key: "whatsapp",
      label: "WhatsApp",
      url: links.whatsapp,
      icon: MessageCircle,
    },
    links.website && { key: "website", label: "Website", url: links.website, icon: Globe },
  ].filter(Boolean) as Array<{ key: string; label: string; url: string; icon: typeof Instagram }>;

  return (
    <Page title="Seller" back="/app/sellers">
      <div className="grid items-start gap-8 lg:grid-cols-[1.2fr_1fr] lg:gap-10">
        <div className="min-w-0">
          <div className="flex items-center gap-4">
            <Initials>{seller.initials}</Initials>
            <div className="min-w-0">
              <h2 className="flex items-center gap-1.5 text-[18px] leading-tight tracking-[-0.025em]">
                <span className="min-w-0 break-words">{seller.name}</span>
                <VerificationBadge seller={seller} className="h-5 w-5 shrink-0" />
              </h2>
              {seller.tagline && (
                <p className="mt-0.5 text-[14px] text-muted-foreground">{seller.tagline}</p>
              )}
            </div>
          </div>
          <div className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-[14px] text-muted-foreground">
            {seller.location && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-4 w-4" aria-hidden /> {seller.location}
              </span>
            )}
            {seller.category && (
              <span className="inline-flex items-center gap-1.5">
                <TagIcon className="h-4 w-4" aria-hidden /> {seller.category}
              </span>
            )}
          </div>
          {seller.description && (
            <p className="mt-5 max-w-[60ch] text-[15px] leading-relaxed">{seller.description}</p>
          )}
          <div className="mt-6">
            <Figures
              items={[
                [seller.reviews > 0 ? seller.rating.toFixed(1) : "New", "Rating"],
                [seller.reviews.toLocaleString(), seller.reviews === 1 ? "Review" : "Reviews"],
                [seller.deals.toLocaleString(), seller.deals === 1 ? "Deal done" : "Deals done"],
              ]}
            />
          </div>
          {linkItems.length > 0 && (
            <>
              <Heading>Find them online</Heading>
              <div className="mt-3">
                <ul className={swipeRow}>
                  {linkItems.map((l) => (
                    <li key={l.key}>
                      <a
                        href={l.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`${seller.name} on ${l.label} (opens in a new tab)`}
                        className="inline-flex min-h-10 items-center gap-1.5 rounded-full bg-surface-2 px-3 text-[14px] font-semibold transition-opacity hover:opacity-75"
                      >
                        <l.icon className="h-4 w-4" aria-hidden="true" /> {l.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </div>
        <div className="space-y-4 lg:rounded-[16px] lg:bg-surface-2 lg:p-6">
          <Notice icon={ShieldCheck}>
            Pay through ZUNO and the money stays in the vault until you've checked your item. Never
            send money to a seller directly.
          </Notice>
          <Link
            to="/app/new-escrow"
            search={{ seller: String(seller.id) } as never}
            className={wideGold}
          >
            Start a deal
          </Link>
        </div>
      </div>
    </Page>
  );
}
