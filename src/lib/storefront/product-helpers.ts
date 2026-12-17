import type { Product, ProductVariant } from "@/types/database";

const FALLBACK_DRAPE_IMAGE =
  "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1100&q=85";

export function buildFallbackVariant(product: Product): ProductVariant {
  return {
    id: `${product.id}-default`,
    product_id: product.id,
    sku: product.slug.toUpperCase(),
    color_name: "Heritage Edition",
    color_hex: "#461D28",
    price_inr: product.base_price_inr,
    compare_at_price_inr: product.compare_at_price_inr,
    stock_qty: 1,
    primary_image: FALLBACK_DRAPE_IMAGE,
    secondary_image: FALLBACK_DRAPE_IMAGE,
    detail_images: [],
    preview_video_url: null,
    is_default: true,
  };
}

export function getDiscountPercent(
  priceInr: number,
  compareAtInr: number | null
): number | null {
  if (!compareAtInr || compareAtInr <= priceInr) return null;
  return Math.round(((compareAtInr - priceInr) / compareAtInr) * 100);
}
