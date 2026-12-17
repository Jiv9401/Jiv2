import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { SEED_COLLECTIONS } from "@/data/seed";
import { getPublicCollections } from "@/lib/data/public-catalog";
import {
  getCollections,
  getProducts,
  getSiteSettings,
} from "@/lib/data/store";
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
  const cleaned = rawSlug.trim();
  return COLLECTION_SLUG_REGEX.test(cleaned) ? cleaned : null;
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
  const collections = await getPublicCollections();
  const collection = collections.find((c) => c.slug === validSlug);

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
  const collection = validSlug
    ? collections.find((c) => c.slug === validSlug)
    : undefined;

  if (!collection || !validSlug) {
    notFound();
  }

  const products = await getProducts({ collectionSlug: validSlug });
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
