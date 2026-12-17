import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { getSiteSettings } from "@/lib/data/store";
import { SeasonalBanner } from "@/components/storefront/SeasonalBanner";
import { StorefrontHeader } from "@/components/storefront/StorefrontHeader";
import { StorefrontFooter } from "@/components/storefront/StorefrontFooter";
import { ThemeSync } from "@/components/storefront/ThemeSync";
import { ExchangeReturnPolicyView } from "@/components/storefront/ExchangeReturnPolicyView";

export const metadata: Metadata = {
  title: "Exchange & Return Policy",
  description:
    "Review JIV FASHION's transparent return and exchange windows, reverse pickup terms, bespoke fall/pico exclusions, and direct concierge support.",
  alternates: {
    canonical: "/exchange-and-returns",
  },
  openGraph: {
    type: "website",
    url: "/exchange-and-returns",
    title: "Exchange & Return Policy | JIV FASHION",
    description:
      "Transparent return and exchange windows, insured reverse pickup, and bespoke atelier guidance.",
  },
  twitter: {
    card: "summary_large_image",
    title: "Exchange & Return Policy | JIV FASHION",
    description:
      "Transparent return and exchange windows, insured reverse pickup, and bespoke atelier guidance.",
  },
};

function PolicyLoadingFallback() {
  return (
    <div className="bg-[#FCF9F3]">
      <div className="border-b border-[#E7DED2] bg-[#461D28] px-6 py-16 lg:px-10">
        <div className="mx-auto max-w-7xl space-y-4">
          <div className="h-5 w-40 animate-pulse bg-[#FCF9F3]/15" />
          <div className="h-12 w-80 animate-pulse bg-[#FCF9F3]/20" />
          <div className="h-4 w-full max-w-xl animate-pulse bg-[#FCF9F3]/15" />
        </div>
      </div>
      <div className="mx-auto max-w-7xl px-6 py-12 lg:px-10">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, idx) => (
            <div
              key={idx}
              className="h-40 animate-pulse border border-[#E7DED2] bg-white"
            />
          ))}
        </div>
      </div>
    </div>
  );
}

async function ExchangeReturnLiveShell() {
  await connection();
  const settings = await getSiteSettings();

  return (
    <div className="flex min-h-screen flex-col bg-[#FCF9F3] text-[#2D2020]">
      <ThemeSync themeId={settings.active_theme_id} />
      <SeasonalBanner announcementText={settings.announcement_text} />
      <StorefrontHeader />
      <main className="flex-1">
        <ExchangeReturnPolicyView
          policy={settings.exchange_policy}
          freeShippingThresholdInr={settings.free_shipping_threshold_inr}
        />
      </main>
      <StorefrontFooter />
    </div>
  );
}

export default function ExchangeAndReturnsPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen flex-col bg-[#FCF9F3] text-[#2D2020]">
          <StorefrontHeader />
          <main className="flex-1">
            <PolicyLoadingFallback />
          </main>
          <StorefrontFooter />
        </div>
      }
    >
      <ExchangeReturnLiveShell />
    </Suspense>
  );
}
