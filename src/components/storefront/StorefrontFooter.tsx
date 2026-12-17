"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowUpRight, Check, Globe, Mail, MapPin, Phone } from "lucide-react";
import { useSeasonalTheme } from "@/themes/ThemeEngineProvider";
import { useStorefrontConfig } from "@/components/storefront/StorefrontConfigProvider";
import { safeClientHref } from "@/lib/security/client-url";

const COLLECTION_LINKS = [
  { label: "Collections", href: "/collections" },
  { label: "Bridal Trousseau", href: "/collections/bridal" },
  { label: "Kadhua Banarasi", href: "/collections/banarasi" },
  { label: "Temple Kanjeevaram", href: "/collections/kanjeevaram" },
  { label: "Hand-Painted Organza", href: "/collections/organza" },
];

const ATELIER_SERVICES = [
  { label: "My Account & Orders", href: "/account" },
  { label: "Track Order", href: "/track-order" },
  { label: "Exchange & Return", href: "/exchange-and-returns" },
  { label: "Bespoke Bridal Appointment", href: "/collections/bridal" },
  { label: "Fall, Pico & Blouse Tailoring", href: "/collections" },
];

const LANGUAGE_LABELS: Record<string, string> = {
  en: "English",
  hi: "हिन्दी",
  mr: "मराठी",
  ta: "தமிழ்",
};

export function StorefrontFooter() {
  const { activePlugin } = useSeasonalTheme();
  const { config, activeLocale, setActiveLocale } = useStorefrontConfig();

  useEffect(() => {
    if (typeof document !== "undefined" && activeLocale) {
      document.documentElement.lang = activeLocale;
    }
  }, [activeLocale]);
  const [email, setEmail] = useState("");
  const [subscribed, setSubscribed] = useState(false);
  const [subscribing, setSubscribing] = useState(false);
  const [subscribeError, setSubscribeError] = useState<string | null>(null);

  const supportPhone =
    config.loaded && config.whatsapp.business_phone?.trim()
      ? config.whatsapp.business_phone.trim()
      : "+91 22 4890 1947 (10:30 AM – 7:30 PM IST)";
  const supportEmail =
    config.loaded && config.exchange_policy.support_email?.trim()
      ? config.exchange_policy.support_email.trim()
      : "concierge@jivfashion.in";

  const socialLinks = [
    { label: "Instagram", href: config.footer_social?.instagram },
    { label: "Facebook", href: config.footer_social?.facebook },
    { label: "YouTube", href: config.footer_social?.youtube },
    { label: "WhatsApp", href: config.footer_social?.whatsapp },
  ]
    .map((entry) => ({
      label: entry.label,
      href: entry.href?.trim() ? safeClientHref(entry.href.trim(), "") : "",
    }))
    .filter((entry) => Boolean(entry.href));

  const showLanguageSwitcher = Boolean(
    config.loaded &&
      config.languages?.show_switcher &&
      config.languages.enabled_languages?.length > 0
  );

  const handleSubscribe = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = email.trim();
    if (!trimmed || subscribing) return;
    setSubscribing(true);
    setSubscribeError(null);
    try {
      const res = await fetch("/api/newsletter", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: trimmed, source: "footer" }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Unable to subscribe right now.");
      }
      setSubscribed(true);
      setEmail("");
    } catch (err) {
      setSubscribeError(
        err instanceof Error ? err.message : "Subscription failed."
      );
    } finally {
      setSubscribing(false);
    }
  };

  return (
    <footer
      data-seasonal-theme={activePlugin.id}
      style={{
        backgroundColor: "var(--seasonal-footer-bg, #371820)",
      }}
      className="mt-auto border-t border-[#5B323D] text-[#F6E9DD] transition-colors duration-300"
    >
      {/* Main Atelier Footer */}
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:py-16">
        <div className="grid grid-cols-2 gap-x-6 gap-y-8 sm:gap-x-8 sm:gap-y-10 lg:grid-cols-12 lg:gap-12">
          {/* Brand Column */}
          <div className="col-span-2 space-y-4 sm:space-y-5 lg:col-span-4">
            <div>
              <Link href="/" className="inline-block">
                <span className="font-serif text-2xl font-medium tracking-[0.18em] text-[#F8EDDA] sm:text-3xl sm:tracking-[0.22em]">
                  JIV FASHION
                </span>
              </Link>
              <p className="mt-1 text-[10px] font-semibold tracking-[0.26em] text-[#F3D3AD] uppercase sm:tracking-[0.32em]">
                Modern Indian Heritage Luxury
              </p>
            </div>

            <p className="max-w-sm text-sm leading-relaxed text-[#E9D9CF]">
              Preserving generational Indian handloom artistry through contemporary
              silhouettes, tested silver-gold zari, and museum-grade heirloom
              drapes.
            </p>

            {socialLinks.length > 0 ? (
              <div className="flex flex-wrap gap-2 pt-1">
                {socialLinks.map((social) => (
                  <a
                    key={social.label}
                    href={social.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-9 items-center gap-1 border border-[#5B323D] bg-[#31121B]/70 px-3 py-1.5 text-[11px] font-semibold tracking-[0.12em] text-[#F3D3AD] uppercase transition-colors hover:border-[#F3D3AD] hover:text-white"
                  >
                    <span>{social.label}</span>
                    <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                  </a>
                ))}
              </div>
            ) : null}
          </div>

          {/* Curated Weaves */}
          <div className="col-span-1 min-w-0 space-y-2.5 sm:space-y-3 lg:col-span-2">
            <h2 className="text-[11px] font-semibold tracking-[0.22em] text-[#F3D3AD] uppercase">
              Curated Weaves
            </h2>
            <ul className="space-y-0.5 text-sm text-[#E9D9CF]">
              {COLLECTION_LINKS.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    className="inline-flex min-h-10 items-center gap-1 transition-colors hover:text-[#F3D3AD]"
                  >
                    <span>{link.label}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Atelier Services */}
          <div className="col-span-1 min-w-0 space-y-2.5 sm:space-y-3 lg:col-span-3">
            <h2 className="text-[11px] font-semibold tracking-[0.22em] text-[#F3D3AD] uppercase">
              Maison Services
            </h2>
            <ul className="space-y-0.5 text-sm text-[#E9D9CF]">
              {ATELIER_SERVICES.map((service) => (
                <li key={service.label}>
                  <Link
                    href={service.href}
                    className="inline-flex min-h-10 items-center gap-1 transition-colors hover:text-[#F3D3AD]"
                  >
                    <span>{service.label}</span>
                    <ArrowUpRight className="h-3 w-3 shrink-0 opacity-60" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>

            <div className="space-y-2 pt-2 text-xs text-[#E9D9CF]/85">
              <p className="flex items-start gap-2">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F3D3AD]" aria-hidden="true" />
                <span>Kala Ghoda Flagship, Fort, Mumbai &amp; Chowk Guild, Varanasi</span>
              </p>
              <p className="flex items-start gap-2">
                <Phone className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F3D3AD]" aria-hidden="true" />
                <span>{supportPhone}</span>
              </p>
              <p className="flex items-start gap-2">
                <Mail className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F3D3AD]" aria-hidden="true" />
                <span className="[overflow-wrap:anywhere]">{supportEmail}</span>
              </p>
            </div>
          </div>

          {/* Private Atelier Dispatch */}
          <div className="col-span-2 space-y-4 lg:col-span-3">
            <h2 className="text-[11px] font-semibold tracking-[0.22em] text-[#F3D3AD] uppercase">
              Private Loom Dispatch
            </h2>
            <p className="text-sm leading-relaxed text-[#E9D9CF]">
              Receive private invitations to bridal trunk shows, archival loom
              releases, and seasonal lookbooks.
            </p>

            {subscribed ? (
              <div className="flex items-center gap-2 border border-[#F3D3AD]/45 bg-[#461D28] px-3.5 py-3 text-xs text-[#F6E9DD]">
                <Check className="h-4 w-4 shrink-0 text-[#F3D3AD]" aria-hidden="true" />
                <span>
                  Welcome to the JIV Private Circle. Your atelier invitation is
                  confirmed.
                </span>
              </div>
            ) : (
              <form onSubmit={handleSubscribe} className="space-y-2.5">
                <label htmlFor="footer-dispatch-email" className="sr-only">
                  Email address for private atelier dispatch
                </label>
                <input
                  id="footer-dispatch-email"
                  type="email"
                  required
                  maxLength={254}
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="Enter your email address"
                  className="min-h-11 w-full border border-[#5B323D] bg-[#31121B]/70 px-3.5 py-2.5 text-sm text-[#F6E9DD] placeholder:text-[#E9D9CF]/55 focus:border-[#F3D3AD] focus:outline-none"
                />
                {subscribeError ? (
                  <p role="alert" className="text-xs text-[#F3D3AD]">
                    {subscribeError}
                  </p>
                ) : null}
                <button
                  type="submit"
                  disabled={subscribing}
                  className="jiv-shimmer-btn min-h-11 w-full bg-[#F8EDDA] px-4 py-2.5 text-[11px] font-bold tracking-[0.2em] text-[#31121B] uppercase transition-colors hover:bg-white hover:text-[#461D28] disabled:opacity-60 cursor-pointer"
                >
                  {subscribing ? "Saving..." : "Request Invitation"}
                </button>
              </form>
            )}
          </div>
        </div>

        {/* Bottom Legal & Craft Seal */}
        <div className="mt-8 flex flex-col items-start justify-between gap-3 border-t border-[#5B323D] pt-6 text-xs text-[#E9D9CF]/75 sm:mt-12 sm:flex-row sm:items-center sm:gap-4 sm:pt-8">
          <p>
            © 2026 JIV FASHION Atelier Pvt. Ltd. All rights
            reserved. HSN 5007 Silk Mark Verified.
          </p>
          <div className="flex flex-wrap items-center gap-5">
            {showLanguageSwitcher ? (
              <label className="inline-flex items-center gap-2 text-xs text-[#E9D9CF]">
                <Globe className="h-3.5 w-3.5 text-[#F3D3AD]" aria-hidden="true" />
                <select
                  aria-label="Store language"
                  value={activeLocale}
                  onChange={(e) => setActiveLocale(e.target.value)}
                  className="min-h-9 border border-[#5B323D] bg-[#31121B] px-2.5 py-1 text-xs text-[#F6E9DD] focus:border-[#F3D3AD] focus:outline-none"
                >
                  {config.languages.enabled_languages.map((code) => (
                    <option key={code} value={code}>
                      {LANGUAGE_LABELS[code] ?? code.toUpperCase()}
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <Link href="/wishlist" className="inline-flex min-h-10 items-center transition-colors hover:text-[#F3D3AD]">
              Saved Wishlist
            </Link>
            <Link href="/exchange-and-returns" className="inline-flex min-h-10 items-center transition-colors hover:text-[#F3D3AD]">
              Exchange &amp; Return
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
