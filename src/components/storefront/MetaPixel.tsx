"use client";

import Script from "next/script";
import { useStorefrontConfig } from "@/components/storefront/StorefrontConfigProvider";

const META_PIXEL_ID_REGEX = /^\d{8,20}$/;

/**
 * Loads Meta Pixel dynamically only when enabled in Admin -> Marketing & Pixel
 * with a strictly numeric Pixel ID.
 */
export function MetaPixel() {
  const { config } = useStorefrontConfig();
  const { meta_pixel_enabled, meta_pixel_id } = config.marketing;
  const cleanId = meta_pixel_id?.trim() ?? "";

  if (!config.loaded || !meta_pixel_enabled || !META_PIXEL_ID_REGEX.test(cleanId)) {
    return null;
  }

  return (
    <Script
      id={`jiv-meta-pixel-${cleanId}`}
      strategy="afterInteractive"
      dangerouslySetInnerHTML={{
        __html: `!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${cleanId}');fbq('track','PageView');`,
      }}
    />
  );
}
