import type { Metadata } from "next";
import Script from "next/script";
import { Playfair_Display, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { SmoothScrollProvider } from "@/components/motion/SmoothScrollProvider";
import { ThemeEngineProvider } from "@/themes/ThemeEngineProvider";
import { StorefrontConfigProvider } from "@/components/storefront/StorefrontConfigProvider";
import { StoreProvider } from "@/components/storefront/StoreProvider";
import { MetaPixel } from "@/components/storefront/MetaPixel";
import { StorefrontTracker } from "@/components/analytics/StorefrontTracker";
import { CartDrawer } from "@/components/storefront/CartDrawer";
import { GlobalQuickViewModal } from "@/components/storefront/GlobalQuickViewModal";

const playfair = Playfair_Display({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  style: ["normal", "italic"],
  variable: "--font-playfair",
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});

import { DEFAULT_SEO_KEYWORDS, getSiteOrigin } from "@/lib/seo/metadata";

const siteOrigin = getSiteOrigin();

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin),
  title: {
    default: "JIV FASHION — Luxury Handloom & Designer Indian Sarees | jivfashion.com",
    template: "%s | JIV FASHION",
  },
  description:
    "Official JIV FASHION storefront (jivfashion.com) — Designer Indian silk sarees, heirloom Banarasi, Temple Kanjeevaram, Organza, and Bridal Couture with Silk Mark certification.",
  applicationName: "JIV FASHION",
  keywords: DEFAULT_SEO_KEYWORDS,
  authors: [{ name: "JIV FASHION", url: siteOrigin }],
  creator: "JIV FASHION",
  publisher: "JIV FASHION",
  alternates: {
    canonical: "/",
  },
  formatDetection: {
    email: false,
    address: false,
    telephone: false,
  },
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: "/",
    siteName: "JIV FASHION",
    title: "JIV FASHION — Luxury Handloom & Designer Indian Sarees",
    description:
      "Official JIV FASHION boutique at jivfashion.com — Silk Mark certified Banarasi, Kanjeevaram, Organza, and Bridal sarees crafted by master weavers.",
    images: [
      {
        url: "/images/jiv-fashion-logo.png",
        alt: "JIV FASHION Designer Sarees",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "JIV FASHION — Luxury Handloom & Designer Indian Sarees",
    description:
      "Official JIV FASHION boutique (jivfashion.com) — Banarasi, Kanjeevaram, Organza, and Bridal sarees crafted by master artisans.",
    images: ["/images/jiv-fashion-logo.png"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${playfair.variable} ${jakarta.variable} h-full`}
    >
      <body className="min-h-full flex flex-col bg-[var(--background)] text-[var(--foreground)] font-sans">
        <Script id="jiv-scroll-top-init" strategy="beforeInteractive">
          {`try{if('scrollRestoration' in window.history&&!window.location.pathname.startsWith('/admin')){window.history.scrollRestoration='manual';if(!window.location.hash){window.scrollTo(0,0);}}}catch(e){}`}
        </Script>
        <SmoothScrollProvider>
          <ThemeEngineProvider initialThemeId="default">
            <StorefrontConfigProvider>
              <StoreProvider>
                {children}
                <CartDrawer />
                <GlobalQuickViewModal />
                <MetaPixel />
                <StorefrontTracker />
              </StoreProvider>
            </StorefrontConfigProvider>
          </ThemeEngineProvider>
        </SmoothScrollProvider>
      </body>
    </html>
  );
}
