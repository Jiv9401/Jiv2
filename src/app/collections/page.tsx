import { Suspense } from "react";
import type { Metadata } from "next";
import { connection } from "next/server";
import { getProducts, getSiteSettings } from "@/lib/data/store";
import { SeasonalBanner } from "@/components/storefront/SeasonalBanner";
import { StorefrontHeader } from "@/components/storefront/StorefrontHeader";
import { StorefrontFooter } from "@/components/storefront/StorefrontFooter";
import { CollectionGalleryClient } from "@/components/storefront/CollectionGalleryClient";
import { ThemeSync } from "@/components/storefront/ThemeSync";
import { JsonLd } from "@/components/seo/JsonLd";
import {
  buildBreadcrumbJsonLd,
  buildCollectionJsonLd,
  DEFAULT_SEO_KEYWORDS,
} from "@/lib/seo/metadata";

const ARCHIVE_DESCRIPTION =
  "Every loom-authenticated saree in the JIV FASHION archive—from 280-hour Varanasi kadhua brocades to korvai Kanjeevarams and featherweight hand-painted organzas.";

export const metadata: Metadata = {
  title: "All Handloom Saree Collections",
  description:
    "Explore heirloom Kadhua Banarasi, Temple Kanjeevaram, Hand-Painted Organza, and Bridal Trousseau drapes crafted by master karigars.",
  keywords: DEFAULT_SEO_KEYWORDS,
  alternates: {
    canonical: "/collections",
  },
  openGraph: {
    type: "website",
    url: "/collections",
    title: "All Handloom Saree Collections | JIV FASHION",
    description: ARCHIVE_DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: "All Handloom Saree Collections | JIV FASHION",
    description: ARCHIVE_DESCRIPTION,
  },
};

function CollectionsLoadingFallback() {
  return (
    <div className="w-full">
      <div className="h-56 w-full bg-[#31121B]" />
      <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 md:px-10 md:py-12">
        <div className="h-10 w-64 max-w-full animate-pulse bg-[#F3EADD]" />
        <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 lg:gap-5">
          <div className="h-96 animate-pulse bg-[#F3EADD]" />
          <div className="h-96 animate-pulse bg-[#F3EADD]" />
          <div className="h-96 animate-pulse bg-[#F3EADD]" />
          <div className="h-96 animate-pulse bg-[#F3EADD]" />
        </div>
      </div>
    </div>
  );
}

async function CollectionsLiveShell({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  await connection();
  const [settings, products, resolvedSearchParams] = await Promise.all([
    getSiteSettings(),
    getProducts(),
    searchParams,
  ]);
  const rawQuery = Array.isArray(resolvedSearchParams.q)
    ? resolvedSearchParams.q[0]
    : resolvedSearchParams.q;

  const searchQuery =
    typeof rawQuery === "string"
      ? rawQuery.replace(/[\u0000-\u001F\u007F]/g, "").trim().slice(0, 120)
      : "";

  return (
    <div className="flex min-h-screen flex-col bg-[#FCF9F3] text-[#2D2020]">
      <JsonLd
        data={[
          buildCollectionJsonLd({
            name: "All Heritage Weaves",
            description: ARCHIVE_DESCRIPTION,
            path: "/collections",
            products,
          }),
          buildBreadcrumbJsonLd([
            { name: "Home", path: "/" },
            { name: "Collections", path: "/collections" },
          ]),
        ]}
      />
      <ThemeSync themeId={settings.active_theme_id} />
      <SeasonalBanner announcementText={settings.announcement_text} />
      <StorefrontHeader />
      <main className="flex-1">
        <CollectionGalleryClient
          key={searchQuery}
          title="All Heritage Weaves"
          subtitle="The Complete Archive"
          description={ARCHIVE_DESCRIPTION}
          products={products}
          initialSearchQuery={searchQuery}
        />
      </main>
      <StorefrontFooter />
    </div>
  );
}

export default function CollectionsPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen flex-col bg-[#FCF9F3] text-[#2D2020]">
          <StorefrontHeader />
          <main className="flex-1">
            <CollectionsLoadingFallback />
          </main>
          <StorefrontFooter />
        </div>
      }
    >
      <CollectionsLiveShell searchParams={searchParams} />
    </Suspense>
  );
}
