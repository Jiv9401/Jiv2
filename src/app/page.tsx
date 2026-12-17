import type { Metadata } from "next";
import {
  getPublicCollections,
  getPublicProducts,
  getPublicSiteSettings,
} from "@/lib/data/public-catalog";
import { ScrollProgressBar } from "@/components/storefront/ScrollProgressBar";
import { SeasonalBanner } from "@/components/storefront/SeasonalBanner";
import { StorefrontHeader } from "@/components/storefront/StorefrontHeader";
import { HomeSectionsRenderer } from "@/components/storefront/HomeSectionsRenderer";
import { ThemeSync } from "@/components/storefront/ThemeSync";
import { StorefrontFooter } from "@/components/storefront/StorefrontFooter";
import { JsonLd } from "@/components/seo/JsonLd";
import {
  buildOrganizationJsonLd,
  buildWebSiteJsonLd,
  DEFAULT_SEO_KEYWORDS,
} from "@/lib/seo/metadata";

export async function generateMetadata(): Promise<Metadata> {
  const [settings, products] = await Promise.all([
    getPublicSiteSettings(),
    getPublicProducts(),
  ]);
  const seo = settings.store_config?.seo;
  const title =
    seo?.meta_title ||
    "JIV FASHION — Luxury Handloom & Heritage Indian Sarees";
  const description =
    seo?.meta_description ||
    "Modern Indian heritage handloom sarees crafted in Varanasi, Kanchipuram, and Paithan. Silk Mark certified Banarasi, Kanjeevaram, Organza, and Bridal drapes.";
  const fallbackImage =
    products.find((p) => p.variants[0]?.primary_image)?.variants[0]
      ?.primary_image || undefined;
  const ogImage = seo?.og_image_url?.trim() || fallbackImage;

  return {
    title: {
      absolute: title,
    },
    description,
    keywords: DEFAULT_SEO_KEYWORDS,
    alternates: {
      canonical: "/",
    },
    robots:
      seo?.robots_index === false
        ? { index: false, follow: false }
        : { index: true, follow: true },
    openGraph: {
      type: "website",
      locale: "en_IN",
      url: "/",
      siteName: "JIV FASHION",
      title,
      description,
      ...(ogImage ? { images: [{ url: ogImage, alt: title }] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      ...(ogImage ? { images: [ogImage] } : {}),
    },
  };
}

export default async function HomePage() {
  const [settings, collections, products] = await Promise.all([
    getPublicSiteSettings(),
    getPublicCollections(),
    getPublicProducts(),
  ]);

  return (
    <div className="flex min-h-screen flex-col bg-[#FCF9F3] text-[#2D2020]">
      <JsonLd
        data={[buildOrganizationJsonLd(settings), buildWebSiteJsonLd()]}
      />
      <ScrollProgressBar />
      <ThemeSync themeId={settings.active_theme_id} />
      <SeasonalBanner announcementText={settings.announcement_text} />
      <StorefrontHeader />
      <main className="flex-1">
        <HomeSectionsRenderer
          initialSettings={settings}
          collections={collections}
          products={products}
        />
      </main>
      <StorefrontFooter />
    </div>
  );
}
