import { Suspense } from "react";
import type { Metadata } from "next";
import { getPublicSiteSettings } from "@/lib/data/public-catalog";
import { SeasonalBanner } from "@/components/storefront/SeasonalBanner";
import { StorefrontHeader } from "@/components/storefront/StorefrontHeader";
import { StorefrontFooter } from "@/components/storefront/StorefrontFooter";
import { ThemeSync } from "@/components/storefront/ThemeSync";
import { CustomerAccountClient } from "@/components/storefront/CustomerAccountClient";

export const metadata: Metadata = {
  title: "My Account & Orders",
  description:
    "Sign in with your mobile number to view your current & previous JIV FASHION heirloom saree orders, GST tax invoices, live tracking, and saved shipping address.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function AccountPage() {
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
              <div className="h-48 w-full bg-[#31121B]" />
              <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
                <div className="h-72 animate-pulse border border-[#E7DED2] bg-[#F3EADD]" />
              </div>
            </div>
          }
        >
          <CustomerAccountClient />
        </Suspense>
      </main>
      <StorefrontFooter />
    </div>
  );
}
