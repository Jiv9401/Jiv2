import { NextRequest, NextResponse, connection } from "next/server";
import { getProducts, getSiteSettings } from "@/lib/data/store";
import { sanitizeSafeUrl, stripControlChars } from "@/lib/security/sanitize";

function escapeXml(input: string): string {
  return stripControlChars(input)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function resolveSiteOrigin(request: NextRequest): string {
  const configuredRaw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configuredRaw) {
    const safeConfigured = sanitizeSafeUrl(configuredRaw, {
      allowRelative: false,
      allowHttpInDev: true,
    });
    if (safeConfigured) {
      return new URL(safeConfigured).origin.replace(/\/+$/, "");
    }
  }

  // Never trust unvalidated Host headers in production
  if (process.env.NODE_ENV === "production") {
    return "https://jivfashion.com";
  }

  const requestOrigin = new URL(request.url).origin;
  const safeRequestOrigin = sanitizeSafeUrl(requestOrigin, {
    allowRelative: false,
    allowHttpInDev: true,
  });
  return (
    safeRequestOrigin
      ? new URL(safeRequestOrigin).origin
      : "https://jivfashion.com"
  ).replace(/\/+$/, "");
}

function toAbsoluteUrl(urlOrPath: string, origin: string): string {
  const cleaned = stripControlChars(urlOrPath ?? "").trim();
  if (!cleaned) return "";

  const safe = sanitizeSafeUrl(cleaned, {
    allowRelative: true,
    allowHttpInDev: false,
  });
  if (!safe) return "";

  if (safe.startsWith("/")) {
    const combined = `${origin}${safe}`;
    return (
      sanitizeSafeUrl(combined, {
        allowRelative: false,
        allowHttpInDev: true,
      }) ?? ""
    );
  }

  return safe;
}

export async function GET(request: NextRequest) {
  await connection();
  try {
    const settings = await getSiteSettings();
    if (!settings.store_config.marketing.google_shopping_enabled) {
      return NextResponse.json(
        { error: "Google Shopping feed is currently disabled in Store Settings." },
        { status: 404 }
      );
    }

    const products = await getProducts({
      includeInactive: false,
      includeInternal: false,
    });

    const siteOrigin = resolveSiteOrigin(request);
    const itemsXml: string[] = [];

    for (const product of products) {
      const variants = product.variants ?? [];
      for (const variant of variants) {
        const rawLink = `${siteOrigin}/sarees/${encodeURIComponent(
          product.slug
        )}?variant=${encodeURIComponent(variant.sku)}`;
        const link =
          sanitizeSafeUrl(rawLink, {
            allowRelative: false,
            allowHttpInDev: true,
          }) ?? "";
        const imageLink = toAbsoluteUrl(variant.primary_image, siteOrigin);
        const secondaryImageLink = toAbsoluteUrl(
          variant.secondary_image,
          siteOrigin
        );
        const title = `${product.title} — ${variant.color_name}`;
        const description =
          product.description || product.subtitle || product.title;
        const availability =
          (variant.stock_qty ?? 0) > 0 ? "in_stock" : "out_of_stock";

        const hasSalePrice =
          typeof variant.compare_at_price_inr === "number" &&
          variant.compare_at_price_inr > variant.price_inr;

        const priceLine = hasSalePrice
          ? `<g:price>${variant.compare_at_price_inr!.toFixed(2)} INR</g:price>\n      <g:sale_price>${variant.price_inr.toFixed(2)} INR</g:sale_price>`
          : `<g:price>${variant.price_inr.toFixed(2)} INR</g:price>`;

        const additionalImgLine =
          secondaryImageLink && secondaryImageLink !== imageLink
            ? `\n      <g:additional_image_link>${escapeXml(secondaryImageLink)}</g:additional_image_link>`
            : "";

        itemsXml.push(`    <item>
      <g:id>${escapeXml(variant.sku)}</g:id>
      <g:item_group_id>${escapeXml(product.id)}</g:item_group_id>
      <g:title>${escapeXml(title)}</g:title>
      <g:description>${escapeXml(description)}</g:description>
      <g:link>${escapeXml(link)}</g:link>
      <g:image_link>${escapeXml(imageLink)}</g:image_link>${additionalImgLine}
      <g:condition>new</g:condition>
      <g:availability>${availability}</g:availability>
      ${priceLine}
      <g:brand>JIV FASHION</g:brand>
      <g:color>${escapeXml(variant.color_name)}</g:color>
      <g:material>${escapeXml(product.fabric)}</g:material>
      <g:product_type>${escapeXml(
        `Apparel & Accessories > Clothing > Traditional & Ceremonial Clothing > Sarees${
          product.collection_name ? ` > ${product.collection_name}` : ""
        }`
      )}</g:product_type>
      <g:google_product_category>1594</g:google_product_category>
      <g:identifier_exists>false</g:identifier_exists>
    </item>`);
      }
    }

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>${escapeXml("JIV FASHION — Luxury Handloom Sarees")}</title>
    <link>${escapeXml(siteOrigin)}</link>
    <description>${escapeXml(
      settings.store_config.seo.meta_description ||
        "Heirloom Banarasi, Kanjeevaram & Bridal Couture Sarees"
    )}</description>
${itemsXml.join("\n")}
  </channel>
</rss>`;

    return new NextResponse(xml, {
      status: 200,
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("[feeds/google-shopping] Feed generation failed:", err);
    return NextResponse.json(
      { error: "Failed to generate Google Shopping feed." },
      { status: 500 }
    );
  }
}
