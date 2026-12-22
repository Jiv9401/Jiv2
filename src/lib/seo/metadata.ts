import type { Collection, Product, SiteSettings } from "@/types/database";

const FALLBACK_SITE_ORIGIN = "https://jivfashion.com";

export const DEFAULT_SEO_KEYWORDS: string[] = [
  "JIV FASHION",
  "JIV FASHION sarees",
  "Jiv Fashion designer sarees",
  "jivfashion.com",
  "JIV FASHION India",
  "handloom silk sarees",
  "pure Banarasi silk saree",
  "Kanjeevaram bridal saree",
  "kadhua zari silk saree",
  "handwoven organza saree",
  "Silk Mark certified sarees",
  "luxury Indian bridal sarees",
  "Varanasi weavers saree online",
  "heirloom Indian sarees",
];

/**
 * Resolves the canonical origin URL for metadata, sitemaps, and JSON-LD.
 * Prioritizes explicit site URL env vars and the canonical jivfashion.com domain.
 */
export function getSiteOrigin(): string {
  const candidates = [
    process.env.NEXT_PUBLIC_SITE_URL,
    process.env.SITE_URL,
    FALLBACK_SITE_ORIGIN,
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : null,
  ];

  for (const raw of candidates) {
    const trimmed = raw?.trim();
    if (!trimmed) continue;
    try {
      const normalized = /^https?:\/\//i.test(trimmed)
        ? trimmed
        : `https://${trimmed}`;
      return new URL(normalized).origin;
    } catch {
      continue;
    }
  }

  return FALLBACK_SITE_ORIGIN;
}

export function buildAbsoluteUrl(pathOrUrl: string): string {
  const origin = getSiteOrigin();
  const trimmed = pathOrUrl.trim();
  if (!trimmed || trimmed === "/") {
    return origin;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return `${origin}${trimmed.startsWith("/") ? "" : "/"}${trimmed}`;
}

function collectSocialUrls(settings: SiteSettings): string[] {
  const social = settings.store_config?.footer_social;
  if (!social) return [];
  return [social.instagram, social.facebook, social.youtube]
    .map((url) => url?.trim())
    .filter((url): url is string => Boolean(url && /^https?:\/\//i.test(url)));
}

export function buildOrganizationJsonLd(settings: SiteSettings) {
  const origin = getSiteOrigin();
  const store = settings.store_config;
  const profile = store?.store_profile;
  const sameAs = collectSocialUrls(settings);
  const logoUrl = buildAbsoluteUrl(
    profile?.logo_url?.trim() || "/images/jiv-fashion-logo.png"
  );
  const supportEmail =
    profile?.support_email?.trim() ||
    settings.exchange_policy?.support_email ||
    "concierge@jivfashion.com";
  const supportPhone =
    profile?.support_phone?.trim() ||
    store?.whatsapp?.business_phone ||
    settings.exchange_policy?.support_whatsapp ||
    undefined;

  return {
    "@context": "https://schema.org",
    "@type": ["Organization", "ClothingStore"],
    "@id": `${origin}/#organization`,
    name: profile?.brand_name?.trim() || "JIV FASHION",
    alternateName: [
      "Jiv Fashion",
      "JIV FASHION Designer Sarees",
      "JIV FASHION Sarees",
      "jivfashion.com",
    ],
    legalName: profile?.legal_name?.trim() || "JIV FASHION Atelier Pvt. Ltd.",
    url: origin,
    mainEntityOfPage: origin,
    description:
      store?.seo?.meta_description ||
      profile?.brand_description?.trim() ||
      "JIV FASHION (jivfashion.com) — Luxury Indian designer silk sarees, Banarasi, Kanjeevaram, Organza, and Bridal Couture.",
    email: supportEmail,
    telephone: supportPhone,
    areaServed: "IN",
    ...(supportPhone || supportEmail
      ? {
          contactPoint: {
            "@type": "ContactPoint",
            contactType: "customer service",
            ...(supportPhone ? { telephone: supportPhone } : {}),
            ...(supportEmail ? { email: supportEmail } : {}),
            areaServed: "IN",
            availableLanguage: ["English", "Hindi"],
          },
        }
      : {}),
    ...(profile?.address_line?.trim()
      ? {
          address: {
            "@type": "PostalAddress",
            streetAddress: profile.address_line.trim(),
            addressLocality: profile.city_state?.trim() || undefined,
            postalCode: profile.pincode?.trim() || undefined,
            addressCountry: "IN",
          },
        }
      : {}),
    logo: {
      "@type": "ImageObject",
      url: logoUrl,
    },
    image: logoUrl,
    ...(sameAs.length > 0 ? { sameAs } : {}),
  };
}

export function buildWebSiteJsonLd() {
  const origin = getSiteOrigin();
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": `${origin}/#website`,
    name: "JIV FASHION",
    alternateName: [
      "Jiv Fashion",
      "jivfashion.com",
      "JIV FASHION Designer Sarees",
    ],
    url: origin,
    publisher: {
      "@id": `${origin}/#organization`,
    },
    inLanguage: "en-IN",
    potentialAction: {
      "@type": "SearchAction",
      target: {
        "@type": "EntryPoint",
        urlTemplate: `${origin}/collections?q={search_term_string}`,
      },
      "query-input": "required name=search_term_string",
    },
  };
}

export function buildBreadcrumbJsonLd(
  items: Array<{ name: string; path: string }>
) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: items.map((item, idx) => ({
      "@type": "ListItem",
      position: idx + 1,
      name: item.name,
      item: buildAbsoluteUrl(item.path),
    })),
  };
}

export function buildCollectionJsonLd(params: {
  name: string;
  description: string;
  path: string;
  collection?: Collection;
  products: Product[];
}) {
  const pageUrl = buildAbsoluteUrl(params.path);
  return {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: params.name,
    description: params.description,
    url: pageUrl,
    ...(params.collection?.hero_image
      ? { image: buildAbsoluteUrl(params.collection.hero_image) }
      : {}),
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: params.products.length,
      itemListElement: params.products.slice(0, 24).map((product, index) => ({
        "@type": "ListItem",
        position: index + 1,
        url: buildAbsoluteUrl(`/sarees/${product.slug}`),
        name: product.title,
      })),
    },
  };
}

export function buildProductJsonLd(product: Product) {
  const productUrl = buildAbsoluteUrl(`/sarees/${product.slug}`);
  const variants = product.variants ?? [];
  const defaultVariant =
    variants.find((variant) => variant.is_default) ?? variants[0];

  const imageSet = new Set<string>();
  for (const variant of variants) {
    if (variant.primary_image) {
      imageSet.add(buildAbsoluteUrl(variant.primary_image));
    }
    if (variant.secondary_image) {
      imageSet.add(buildAbsoluteUrl(variant.secondary_image));
    }
    for (const detail of variant.detail_images ?? []) {
      if (detail) imageSet.add(buildAbsoluteUrl(detail));
    }
  }

  const totalStock = variants.reduce(
    (sum, variant) => sum + Math.max(0, variant.stock_qty || 0),
    0
  );
  const availability =
    totalStock > 0
      ? "https://schema.org/InStock"
      : "https://schema.org/OutOfStock";

  const prices = variants
    .map((variant) => variant.price_inr || product.base_price_inr)
    .filter((price) => Number.isFinite(price) && price > 0);
  const lowPrice =
    prices.length > 0 ? Math.min(...prices) : product.base_price_inr;
  const highPrice =
    prices.length > 0 ? Math.max(...prices) : product.base_price_inr;

  const offer =
    prices.length > 1 && lowPrice !== highPrice
      ? {
          "@type": "AggregateOffer",
          url: productUrl,
          priceCurrency: "INR",
          lowPrice: String(lowPrice),
          highPrice: String(highPrice),
          offerCount: variants.length,
          availability,
        }
      : {
          "@type": "Offer",
          url: productUrl,
          priceCurrency: "INR",
          price: String(lowPrice),
          availability,
          itemCondition: "https://schema.org/NewCondition",
          seller: {
            "@type": "Organization",
            name: "JIV FASHION",
          },
        };

  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.title,
    description: `${product.subtitle}. ${product.description}`.slice(0, 500),
    sku: defaultVariant?.sku || product.slug.toUpperCase(),
    mpn: defaultVariant?.sku || undefined,
    image: Array.from(imageSet),
    category: product.collection_name || "Handloom Silk Sarees",
    material: product.fabric,
    color: defaultVariant?.color_name || undefined,
    url: productUrl,
    brand: {
      "@type": "Brand",
      name: "JIV FASHION",
    },
    offers: offer,
    ...(product.review_count > 0 && product.rating_avg > 0
      ? {
          aggregateRating: {
            "@type": "AggregateRating",
            ratingValue: product.rating_avg.toFixed(1),
            reviewCount: product.review_count,
            bestRating: "5",
            worstRating: "1",
          },
        }
      : {}),
  };
}
