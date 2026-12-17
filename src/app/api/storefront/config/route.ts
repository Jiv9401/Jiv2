import { NextResponse, connection } from "next/server";
import { getSiteSettings } from "@/lib/data/store";
import {
  sanitizeHref,
  sanitizePlainText,
  sanitizeSafeUrl,
} from "@/lib/security/sanitize";

export async function GET() {
  await connection();
  try {
    const settings = await getSiteSettings();
    const { store_config } = settings;

    const sanitizedHeaderMenu = (store_config.header_menu ?? []).map((item) => ({
      ...item,
      label: sanitizePlainText(item.label ?? "", 60),
      href: sanitizeHref(item.href ?? "") ?? "#",
    }));

    const sanitizedFooterSocial = {
      instagram: sanitizeHref(store_config.footer_social?.instagram ?? "") ?? "",
      facebook: sanitizeHref(store_config.footer_social?.facebook ?? "") ?? "",
      youtube: sanitizeHref(store_config.footer_social?.youtube ?? "") ?? "",
      whatsapp: sanitizeHref(store_config.footer_social?.whatsapp ?? "") ?? "",
    };

    const sanitizedPosters = (store_config.popular_categories ?? []).map(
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

    const sanitizedReels = (store_config.reels ?? []).map((reel) => ({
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
        languages: store_config.languages,
        exchange_policy: {
          return_window_days: settings.exchange_policy.return_window_days,
          exchange_window_days: settings.exchange_policy.exchange_window_days,
          free_exchange_note: settings.exchange_policy.free_exchange_note,
          support_email: settings.exchange_policy.support_email,
          support_whatsapp: settings.exchange_policy.support_whatsapp,
        },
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
