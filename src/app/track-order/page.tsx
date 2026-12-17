import { Suspense } from "react";
import type { Metadata } from "next";
import { getPublicSiteSettings } from "@/lib/data/public-catalog";
import { SeasonalBanner } from "@/components/storefront/SeasonalBanner";
import { StorefrontHeader } from "@/components/storefront/StorefrontHeader";
import { StorefrontFooter } from "@/components/storefront/StorefrontFooter";
import { ThemeSync } from "@/components/storefront/ThemeSync";
import { TrackOrderClient } from "@/components/storefront/TrackOrderClient";

export const metadata: Metadata = {
  title: "Track Your Order",
  description:
    "Track your JIV FASHION heirloom handloom saree parcel with live courier checkpoints, AWB status, and insured dispatch milestones.",
  alternates: {
    canonical: "/track-order",
  },
  openGraph: {
    type: "website",
    url: "/track-order",
    title: "Track Your Order | JIV FASHION",
    description:
      "Live courier tracking and insured dispatch milestones for your JIV FASHION saree order.",
  },
};

export default async function TrackOrderPage() {
  const settings = await getPublicSiteSettings();

  return (
    <div className="flex min-h-screen flex-col bg-[#FCF9F3] text-[#2D2020]">
      <ThemeSync themeId={settings.active_theme_id} />
      <SeasonalBanner announcementText={settings.announcement_text} />
      <StorefrontHeader />
      <main className="flex-1">
        <Suspense
          fallback={
            <div className="w-full">
              <div className="h-56 w-full bg-[#31121B]" />
              <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
                <div className="h-64 animate-pulse bg-[#F3EADD]" />
              </div>
            </div>
          }
        >
          <TrackOrderClient />
        </Suspense>
      </main>
      <StorefrontFooter />
    </div>
  );
}
