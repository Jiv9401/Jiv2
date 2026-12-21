import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { SEED_COLLECTIONS } from "@/data/seed";
import {
  getPublicCollections,
  getPublicSiteSettings,
} from "@/lib/data/public-catalog";
import {
  getCollections,
  getProducts,
  getSiteSettings,
} from "@/lib/data/store";
import type { Collection, SiteSettings } from "@/types/database";
import { SeasonalBanner } from "@/components/storefront/SeasonalBanner";
import { StorefrontHeader } from "@/components/storefront/StorefrontHeader";
import { StorefrontFooter } from "@/components/storefront/StorefrontFooter";
import { CollectionGalleryClient } from "@/components/storefront/CollectionGalleryClient";
import { ThemeSync } from "@/components/storefront/ThemeSync";
import { JsonLd } from "@/components/seo/JsonLd";
import {
  buildBreadcrumbJsonLd,
  buildCollectionJsonLd,
} from "@/lib/seo/metadata";

interface CollectionSlugPageProps {
  params: Promise<{ slug: string }>;
}

const COLLECTION_SLUG_REGEX = /^[a-zA-Z0-9_-]{1,100}$/;

function parseValidCollectionSlug(rawSlug: string): string | null {
  const cleaned = rawSlug.trim().toLowerCase();
  return COLLECTION_SLUG_REGEX.test(cleaned) ? cleaned : null;
}

function resolveVirtualCollectionFromConfig(
  slug: string,
  collections: Collection[],
  settings?: SiteSettings | null
): Collection | undefined {
  const normalized = slug.toLowerCase();
  const dbMatch = collections.find((c) => c.slug.toLowerCase() === normalized);
  if (dbMatch) return dbMatch;

  const seedMatch = SEED_COLLECTIONS.find(
    (c) => c.slug.toLowerCase() === normalized
  );
  if (seedMatch) return seedMatch;

  const posterMatch = settings?.store_config?.popular_categories?.find(
    (poster) =>
      poster.href
        ?.trim()
        .replace(/\/+$/, "")
        .toLowerCase() === `/collections/${normalized}`
  );
  if (posterMatch) {
    return {
      id: `col-${normalized}`,
      slug: normalized,
      name: posterMatch.title || normalized,
      subtitle: posterMatch.subtitle || "Curated Heritage Edit",
      description: `Explore curated ${posterMatch.title || normalized} handloom sarees crafted for modern Indian heritage dressing.`,
      hero_image:
        posterMatch.imageUrl ||
        "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1400&q=85",
      display_order: 20,
      is_featured: true,
      created_at: new Date().toISOString(),
    };
  }

  const menuMatch = settings?.store_config?.header_menu?.find(
    (item) =>
      item.href
        ?.trim()
        .replace(/\/+$/, "")
        .toLowerCase() === `/collections/${normalized}`
  );
  if (menuMatch) {
    return {
      id: `col-${normalized}`,
      slug: normalized,
      name: menuMatch.label || normalized,
      subtitle: "Curated Handloom Edit",
      description: `Explore curated ${menuMatch.label || normalized} sarees in the JIV FASHION archive.`,
      hero_image:
        "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1400&q=85",
      display_order: 20,
      is_featured: true,
      created_at: new Date().toISOString(),
    };
  }

  const reelMatch = settings?.store_config?.reels?.find(
    (reel) => reel.collectionSlug?.trim().toLowerCase() === normalized
  );
  if (reelMatch) {
    return {
      id: `col-${normalized}`,
      slug: normalized,
      name: reelMatch.title || normalized,
      subtitle: reelMatch.subtitle || "Curated Drape Reel Edit",
      description: `Explore ${reelMatch.title || normalized} sarees curated by JIV FASHION.`,
      hero_image:
        reelMatch.imageUrl ||
        "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1400&q=85",
      display_order: 20,
      is_featured: true,
      created_at: new Date().toISOString(),
    };
  }

  return undefined;
}

export async function generateStaticParams() {
  const collections = await getPublicCollections();
  const slugs = collections.map((collection) => ({ slug: collection.slug }));
  if (slugs.length > 0) {
    return slugs;
  }
  return SEED_COLLECTIONS.map((collection) => ({ slug: collection.slug }));
}

export async function generateMetadata({
  params,
}: CollectionSlugPageProps): Promise<Metadata> {
  const { slug } = await params;
  const validSlug = parseValidCollectionSlug(slug);
  if (!validSlug) {
    return {
      title: "Collection Not Found | JIV FASHION",
    };
  }
  const [collections, settings] = await Promise.all([
    getPublicCollections(),
    getPublicSiteSettings().catch(() => null),
  ]);
  const collection = resolveVirtualCollectionFromConfig(
    validSlug,
    collections,
    settings
  );

  if (!collection) {
    return {
      title: "Collection Not Found",
      robots: { index: false, follow: false },
    };
  }

  const canonicalPath = `/collections/${collection.slug}`;

  return {
    title: collection.name,
    description: collection.description,
    alternates: {
      canonical: canonicalPath,
    },
    openGraph: {
      type: "website",
      url: canonicalPath,
      title: `${collection.name} | JIV FASHION`,
      description: collection.description,
      ...(collection.hero_image
        ? { images: [{ url: collection.hero_image, alt: collection.name }] }
        : {}),
    },
    twitter: {
      card: "summary_large_image",
      title: `${collection.name} | JIV FASHION`,
      description: collection.description,
      ...(collection.hero_image ? { images: [collection.hero_image] } : {}),
    },
  };
}

async function CollectionBySlugLiveShell({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  await connection();
  const [settings, collections, { slug }] = await Promise.all([
    getSiteSettings(),
    getCollections(),
    params,
  ]);
  const validSlug = parseValidCollectionSlug(slug);
  const resolvedProducts = validSlug
    ? await getProducts({ collectionSlug: validSlug })
    : [];
  let collection = validSlug
    ? resolveVirtualCollectionFromConfig(validSlug, collections, settings)
    : undefined;

  if (!collection && validSlug && resolvedProducts.length > 0) {
    const first = resolvedProducts[0];
    collection = {
      id: first.collection_id,
      slug: validSlug,
      name:
        first.collection_name ||
        validSlug
          .split("-")
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(" "),
      subtitle: "Curated Handloom Edit",
      description: "Curated JIV FASHION handloom sarees.",
      hero_image:
        first.variants[0]?.primary_image ||
        "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1400&q=85",
      display_order: 20,
      is_featured: true,
      created_at: new Date().toISOString(),
    };
  }

  if (!collection || !validSlug) {
    notFound();
  }

  const products = resolvedProducts;
  const collectionPath = `/collections/${collection.slug}`;

  return (
    <div className="flex min-h-screen flex-col bg-[#FCF9F3] text-[#2D2020]">
      <ThemeSync themeId={settings.active_theme_id} />
      <SeasonalBanner announcementText={settings.announcement_text} />
      <StorefrontHeader />
      <main className="flex-1">
        <JsonLd
          data={[
            buildCollectionJsonLd({
              name: collection.name,
              description: collection.description,
              path: collectionPath,
              collection,
              products,
            }),
            buildBreadcrumbJsonLd([
              { name: "Home", path: "/" },
              { name: "Collections", path: "/collections" },
              { name: collection.name, path: collectionPath },
            ]),
          ]}
        />
        <CollectionGalleryClient
          key={collection.slug}
          title={collection.name}
          subtitle={collection.subtitle}
          description={collection.description}
          products={products}
          activeSlug={collection.slug}
        />
      </main>
      <StorefrontFooter />
    </div>
  );
}

export default function CollectionSlugPage({
  params,
}: CollectionSlugPageProps) {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen flex-col bg-[#FCF9F3] text-[#2D2020]">
          <StorefrontHeader />
          <main className="flex-1">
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
          </main>
          <StorefrontFooter />
        </div>
      }
    >
      <CollectionBySlugLiveShell params={params} />
    </Suspense>
  );
}
