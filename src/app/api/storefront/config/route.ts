import { NextResponse, connection } from "next/server";
import { getSiteSettings } from "@/lib/data/store";
import { sanitizeHref, sanitizePlainText } from "@/lib/security/sanitize";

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

    return NextResponse.json(
      {
        whatsapp: {
          order_on_whatsapp_enabled:
            store_config.whatsapp.order_on_whatsapp_enabled,
          business_phone: store_config.whatsapp.business_phone,
        },
        payments: store_config.payments,
        home_sections: store_config.home_sections,
        popular_categories: store_config.popular_categories,
        header_menu: sanitizedHeaderMenu,
        footer_social: sanitizedFooterSocial,
        languages: store_config.languages,
        free_shipping_threshold_inr: settings.free_shipping_threshold_inr,
        fall_pico_fee_inr: settings.fall_pico_fee_inr,
        blouse_stitching_fee_inr: settings.blouse_stitching_fee_inr,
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
