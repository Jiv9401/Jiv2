import { Suspense } from "react";
import type { Metadata } from "next";
import { getPublicSiteSettings } from "@/lib/data/public-catalog";
import { SeasonalBanner } from "@/components/storefront/SeasonalBanner";
import { StorefrontHeader } from "@/components/storefront/StorefrontHeader";
import { StorefrontFooter } from "@/components/storefront/StorefrontFooter";
import { ThemeSync } from "@/components/storefront/ThemeSync";
import { OrderConfirmedClient } from "@/components/storefront/OrderConfirmedClient";

import {
  getShippingPartnerLabel,
  resolvePartnerTrackingUrl,
} from "@/lib/shipping/partner-links";

export const metadata: Metadata = {
  title: "Order Confirmed",
  description:
    "Your JIV FASHION handloom saree order is confirmed. Track insured courier dispatch and share your atelier review.",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function OrderConfirmedPage() {
  const settings = await getPublicSiteSettings();
  const primaryProvider =
    settings.store_config?.couriers?.primary_provider ?? "shipmozo";
  const defaultPartnerLabel = getShippingPartnerLabel(primaryProvider);
  const defaultPartnerPortalUrl = resolvePartnerTrackingUrl({
    provider: primaryProvider,
    couriersConfig: settings.store_config?.couriers,
  });

  return (
    <div className="flex min-h-screen flex-col bg-[#FCF9F3] text-[#2D2020]">
      <ThemeSync themeId={settings.active_theme_id} />
      <SeasonalBanner announcementText={settings.announcement_text} />
      <StorefrontHeader />
      <main className="flex-1">
        <Suspense
          fallback={
            <div className="w-full">
              <div className="h-64 w-full bg-[#31121B]" />
              <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
                <div className="h-72 animate-pulse bg-[#F3EADD]" />
              </div>
            </div>
          }
        >
          <OrderConfirmedClient
            whatsappBusinessPhone={
              settings.store_config?.whatsapp?.business_phone ?? "+91 98200 11223"
            }
            defaultPartnerLabel={defaultPartnerLabel}
            defaultPartnerPortalUrl={defaultPartnerPortalUrl}
          />
        </Suspense>
      </main>
      <StorefrontFooter />
    </div>
  );
}
