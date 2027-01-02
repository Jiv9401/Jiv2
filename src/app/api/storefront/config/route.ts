import { NextResponse, connection } from "next/server";
import { getPublicCollections } from "@/lib/data/public-catalog";
import { getSiteSettings } from "@/lib/data/store";
import {
  sanitizeHref,
  sanitizePlainText,
  sanitizeSafeUrl,
} from "@/lib/security/sanitize";

const FALLBACK_POSTER_IMAGE =
  "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1000&q=85";

function extractCollectionSlugFromHref(href: string): string | null {
  const match = href
    .trim()
    .toLowerCase()
    .match(/^\/collections\/([^/?#]+)/);
  return match?.[1] ?? null;
}

export async function GET() {
  await connection();
  try {
    const [settings, collections] = await Promise.all([
      getSiteSettings(),
      getPublicCollections(),
    ]);
    const { store_config } = settings;
    const activeSlugs = new Set(
      collections.map((col) => col.slug.trim().toLowerCase())
    );
    const hasCollections = activeSlugs.size > 0;
    const isAllowedHref = (href: string) => {
      if (!hasCollections) return true;
      const slug = extractCollectionSlugFromHref(href);
      return !slug || activeSlugs.has(slug);
    };

    const sanitizedHeaderMenu = (store_config.header_menu ?? [])
      .map((item) => ({
        ...item,
        label: sanitizePlainText(item.label ?? "", 60),
        href: sanitizeHref(item.href ?? "") ?? "#",
      }))
      .filter((item) => isAllowedHref(item.href));

    const sanitizedFooterSocial = {
      instagram: sanitizeHref(store_config.footer_social?.instagram ?? "") ?? "",
      facebook: sanitizeHref(store_config.footer_social?.facebook ?? "") ?? "",
      youtube: sanitizeHref(store_config.footer_social?.youtube ?? "") ?? "",
      whatsapp: sanitizeHref(store_config.footer_social?.whatsapp ?? "") ?? "",
    };

    const configuredPosters = (store_config.popular_categories ?? []).map(
      (poster) => ({
        ...poster,
        title: sanitizePlainText(poster.title ?? "", 80),
        subtitle: sanitizePlainText(poster.subtitle ?? "", 120),
        href: sanitizeHref(poster.href ?? "/collections") ?? "/collections",
        imageUrl:
          sanitizeSafeUrl(poster.imageUrl ?? "", {
            allowRelative: true,
            allowHttpInDev: false,
          }) ?? "",
      })
    );

    const configuredPosterSlugs = new Set(
      configuredPosters
        .map((poster) => extractCollectionSlugFromHref(poster.href))
        .filter((slug): slug is string => Boolean(slug))
    );

    const sanitizedPosters = configuredPosters.filter((poster) =>
      isAllowedHref(poster.href)
    );

    for (const col of collections) {
      const slug = col.slug.trim().toLowerCase();
      if (!configuredPosterSlugs.has(slug)) {
        sanitizedPosters.push({
          id: `cat-${slug}`,
          title: sanitizePlainText(col.name, 80),
          subtitle: sanitizePlainText(
            col.subtitle || "Curated Handloom Edit",
            120
          ),
          frameTint: "#F3EADD",
          href: `/collections/${slug}`,
          imageUrl:
            sanitizeSafeUrl(col.hero_image || FALLBACK_POSTER_IMAGE, {
              allowRelative: true,
              allowHttpInDev: false,
            }) ?? FALLBACK_POSTER_IMAGE,
          enabled: true,
          order: col.display_order ?? sanitizedPosters.length + 1,
        });
      }
    }

    const sanitizedReels = (store_config.reels ?? [])
      .filter((reel) => {
        if (!hasCollections) return true;
        const slug = reel.collectionSlug?.trim().toLowerCase();
        return !slug || activeSlugs.has(slug);
      })
      .map((reel) => ({
        ...reel,
        title: sanitizePlainText(reel.title ?? "", 120),
        subtitle: sanitizePlainText(reel.subtitle ?? "", 200),
        imageUrl:
          sanitizeSafeUrl(reel.imageUrl ?? "", {
            allowRelative: true,
            allowHttpInDev: false,
          }) ?? "",
        videoUrl: reel.videoUrl
          ? sanitizeSafeUrl(reel.videoUrl, {
              allowRelative: true,
              allowHttpInDev: false,
            })
          : null,
      }));

    return NextResponse.json(
      {
        collections: collections.map((col) => ({
          id: col.id,
          slug: col.slug,
          name: sanitizePlainText(col.name, 80),
          subtitle: col.subtitle ? sanitizePlainText(col.subtitle, 160) : null,
          hero_image: col.hero_image
            ? sanitizeSafeUrl(col.hero_image, {
                allowRelative: true,
                allowHttpInDev: false,
              })
            : null,
          display_order: col.display_order ?? 0,
        })),
        active_theme_id: settings.active_theme_id,
        announcement_text: settings.announcement_text,
        hero_headline: settings.hero_headline,
        hero_subheadline: settings.hero_subheadline,
        hero_media_url: settings.hero_media_url,
        whatsapp: {
          order_on_whatsapp_enabled:
            store_config.whatsapp.order_on_whatsapp_enabled,
          business_phone: store_config.whatsapp.business_phone,
        },
        marketing: {
          meta_pixel_enabled: store_config.marketing.meta_pixel_enabled,
          meta_pixel_id: store_config.marketing.meta_pixel_id,
          google_shopping_enabled:
            store_config.marketing.google_shopping_enabled,
        },
        payments: store_config.payments,
        home_sections: store_config.home_sections,
        popular_categories: sanitizedPosters,
        reels: sanitizedReels,
        header_menu: sanitizedHeaderMenu,
        footer_social: sanitizedFooterSocial,
        store_profile: store_config.store_profile,
        home_showcase: store_config.home_showcase,
        languages: store_config.languages,
        exchange_policy: settings.exchange_policy,
        free_shipping_threshold_inr: settings.free_shipping_threshold_inr,
        fall_pico_fee_inr: settings.fall_pico_fee_inr,
        blouse_stitching_fee_inr: settings.blouse_stitching_fee_inr,
        updated_at: settings.updated_at,
      },
      {
        headers: {
          "Cache-Control": "no-store",
        },
      }
    );
  } catch (err) {
    console.error("[storefront/config] Failed to load config:", err);
    return NextResponse.json(
      { error: "Failed to load storefront configuration." },
      { status: 500 }
    );
  }
}
