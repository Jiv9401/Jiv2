import { Suspense } from "react";
import type { Metadata } from "next";
import { getPublicSiteSettings } from "@/lib/data/public-catalog";
import { SeasonalBanner } from "@/components/storefront/SeasonalBanner";
import { StorefrontHeader } from "@/components/storefront/StorefrontHeader";
import { StorefrontFooter } from "@/components/storefront/StorefrontFooter";
import { ThemeSync } from "@/components/storefront/ThemeSync";
import { CheckoutClient } from "@/components/storefront/CheckoutClient";

export const metadata: Metadata = {
  title: "Atelier Checkout",
  description:
    "Complete your JIV FASHION heirloom handloom saree order with insured pan-India delivery, HSN 5007 GST invoicing, and Razorpay secured payment.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function CheckoutPage() {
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
              <div className="h-36 w-full bg-[#31121B]" />
              <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                  <div className="h-96 animate-pulse bg-[#F3EADD] lg:col-span-7" />
                  <div className="h-80 animate-pulse bg-[#F3EADD] lg:col-span-5" />
                </div>
              </div>
            </div>
          }
        >
          <CheckoutClient
            freeShippingThresholdInr={settings.free_shipping_threshold_inr}
            fallPicoFeeInr={settings.fall_pico_fee_inr}
            blouseStitchingFeeInr={settings.blouse_stitching_fee_inr}
          />
        </Suspense>
      </main>
      <StorefrontFooter />
    </div>
  );
}
