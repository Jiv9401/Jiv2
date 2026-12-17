import type { MetadataRoute } from "next";
import {
  getPublicCollections,
  getPublicProducts,
} from "@/lib/data/public-catalog";
import { buildAbsoluteUrl } from "@/lib/seo/metadata";

function parseSafeDate(raw: string | undefined, fallback: Date): Date {
  if (!raw) return fallback;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? fallback : parsed;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [collections, products] = await Promise.all([
    getPublicCollections(),
    getPublicProducts(),
  ]);

  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    {
      url: buildAbsoluteUrl("/"),
      lastModified: now,
      changeFrequency: "daily",
      priority: 1.0,
    },
    {
      url: buildAbsoluteUrl("/collections"),
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: buildAbsoluteUrl("/exchange-and-returns"),
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: buildAbsoluteUrl("/track-order"),
      lastModified: now,
      changeFrequency: "weekly",
      priority: 0.5,
    },
  ];

  const collectionRoutes: MetadataRoute.Sitemap = collections.map(
    (collection) => ({
      url: buildAbsoluteUrl(`/collections/${collection.slug}`),
      lastModified: parseSafeDate(collection.created_at, now),
      changeFrequency: "weekly",
      priority: 0.85,
    })
  );

  const productRoutes: MetadataRoute.Sitemap = products.map((product) => ({
    url: buildAbsoluteUrl(`/sarees/${product.slug}`),
    lastModified: parseSafeDate(product.updated_at || product.created_at, now),
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  return [...staticRoutes, ...collectionRoutes, ...productRoutes];
}
