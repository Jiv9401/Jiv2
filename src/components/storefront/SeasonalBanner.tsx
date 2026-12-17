"use client";

import { useState } from "react";
import Link from "next/link";
import { Sparkles, X } from "lucide-react";
import { useStorefrontConfig } from "@/components/storefront/StorefrontConfigProvider";
import { useSeasonalTheme } from "@/themes/ThemeEngineProvider";
import { cn } from "@/lib/utils";

export interface SeasonalBannerProps {
  /** Optional CMS announcement override shown when the default heritage theme is active. */
  announcementText?: string | null;
  /** Optional destination link for the announcement CTA. */
  ctaHref?: string;
  ctaLabel?: string;
  className?: string;
}

export function SeasonalBanner({
  announcementText,
  ctaHref = "/collections",
  ctaLabel = "Explore Edit",
  className,
}: SeasonalBannerProps) {
  const { activeThemeId, activePlugin } = useSeasonalTheme();
  const { config } = useStorefrontConfig();
  const [dismissed, setDismissed] = useState(false);

  if (dismissed) {
    return null;
  }

  const effectiveAnnouncement = config.loaded
    ? config.announcement_text
    : announcementText;

  // When default Heritage Classic theme is active and Admin turned off the announcement bar, hide it.
  if (activeThemeId === "default" && effectiveAnnouncement === null) {
    return null;
  }

  const copy =
    activeThemeId === "default" && effectiveAnnouncement?.trim()
      ? effectiveAnnouncement.trim()
      : activePlugin.bannerCopy;

  const badgeLabel = activePlugin.badgeText?.trim() ?? "";
  const showBadge =
    badgeLabel.length > 0 && badgeLabel.toUpperCase() !== "ATELIER EDITION";

  return (
    <div
      role="region"
      aria-label="Seasonal atelier announcement"
      className={cn(
        "relative z-50 w-full border-b border-[#5B323D] transition-colors duration-500",
        className
      )}
      style={{
        backgroundColor: "var(--seasonal-banner-bg, #461D28)",
        color: "var(--seasonal-banner-fg, #FCF9F3)",
      }}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-center gap-3 px-12 py-2.5 text-center sm:px-14">
        {showBadge ? (
          <span
            className="hidden items-center gap-1.5 border px-2 py-0.5 text-[9px] font-semibold tracking-[0.22em] uppercase sm:inline-flex"
            style={{
              borderColor: "var(--seasonal-accent, #F3D3AD)",
              color: "var(--seasonal-accent, #F3D3AD)",
            }}
          >
            <Sparkles className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
            {badgeLabel}
          </span>
        ) : null}

        <p className="line-clamp-2 text-[11px] font-normal leading-snug tracking-[0.12em] uppercase text-balance sm:line-clamp-none sm:tracking-[0.14em]">
          {copy}
        </p>

        <Link
          href={ctaHref || "/collections"}
          className="hidden shrink-0 border-b border-current/50 pb-0.5 text-[10px] font-semibold tracking-[0.2em] uppercase transition-opacity hover:opacity-80 sm:inline-block"
          style={{ color: "var(--seasonal-accent, #F3D3AD)" }}
        >
          {ctaLabel}
        </Link>

        <button
          type="button"
          onClick={() => setDismissed(true)}
          aria-label="Dismiss announcement"
          className="absolute right-1.5 top-1/2 inline-flex min-h-10 min-w-10 -translate-y-1/2 items-center justify-center opacity-75 transition-opacity hover:opacity-100 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F3D3AD] sm:right-2 cursor-pointer"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
