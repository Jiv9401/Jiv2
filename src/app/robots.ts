import type { MetadataRoute } from "next";
import { buildAbsoluteUrl } from "@/lib/seo/metadata";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/collections",
          "/collections/*",
          "/sarees/*",
          "/exchange-and-returns",
          "/track-order",
        ],
        disallow: [
          "/admin",
          "/admin/*",
          "/api/*",
          "/checkout",
          "/order-confirmed",
          "/account",
          "/wishlist",
        ],
      },
    ],
    sitemap: buildAbsoluteUrl("/sitemap.xml"),
  };
}
