import { Suspense } from "react";
import type { Metadata } from "next";
import {
  getPublicProducts,
  getPublicSiteSettings,
} from "@/lib/data/public-catalog";
import { SeasonalBanner } from "@/components/storefront/SeasonalBanner";
import { StorefrontHeader } from "@/components/storefront/StorefrontHeader";
import { StorefrontFooter } from "@/components/storefront/StorefrontFooter";
import { ThemeSync } from "@/components/storefront/ThemeSync";
import { WishlistPageClient } from "@/components/storefront/WishlistPageClient";

export const metadata: Metadata = {
  title: "Saved Heirloom Drapes",
  description:
    "Revisit your curated shortlist of handwoven Kadhua Banarasi, Temple Kanjeevaram, and Hand-Painted Organza sarees.",
  robots: {
    index: false,
    follow: false,
  },
};

async function WishlistContent() {
  const products = await getPublicProducts();
  return <WishlistPageClient products={products} />;
}

export default async function WishlistPage() {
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
              <div className="mx-auto w-full max-w-7xl px-6 py-12 md:px-10">
                <div className="h-8 w-56 animate-pulse bg-[#F3EADD]" />
                <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  <div className="h-96 animate-pulse bg-[#F3EADD]" />
                  <div className="h-96 animate-pulse bg-[#F3EADD]" />
                  <div className="h-96 animate-pulse bg-[#F3EADD]" />
                </div>
              </div>
            </div>
          }
        >
          <WishlistContent />
        </Suspense>
      </main>
      <StorefrontFooter />
    </div>
  );
}
