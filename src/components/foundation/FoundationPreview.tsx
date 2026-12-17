"use client";

import { Check, Layers, Sparkles, ShieldCheck } from "lucide-react";
import { useSeasonalTheme } from "@/themes/ThemeEngineProvider";
import type { SeasonalThemeId } from "@/themes/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { formatINR } from "@/lib/utils";

const PALETTE = [
  { name: "Warm Ivory", hex: "#FAF7F2", role: "Primary Canvas" },
  { name: "Deep Heritage Maroon", hex: "#4A0E1C", role: "Brand Authority" },
  { name: "Antique Gold", hex: "#C9A24D", role: "Zari & Highlights" },
  { name: "Obsidian Charcoal", hex: "#1A1A1A", role: "Editorial Ink" },
  { name: "Soft Silk Blush", hex: "#F2E8E1", role: "Tactile Surface" },
];

export function FoundationPreview() {
  const {
    activeThemeId,
    activePlugin,
    isSwitching,
    setSeasonalTheme,
    manifests,
  } = useSeasonalTheme();

  const HeroOrnament = activePlugin.HeroOrnament;

  return (
    <div className="min-h-screen flex flex-col">
      {/* Dynamic Seasonal Announcement Strip */}
      <div
        className="w-full py-2.5 px-4 text-center text-[11px] tracking-[0.18em] uppercase transition-colors duration-500"
        style={{
          backgroundColor: "var(--seasonal-banner-bg)",
          color: "var(--seasonal-banner-fg)",
        }}
      >
        {activePlugin.bannerCopy}
      </div>

      {/* Main Preview Container */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-14 md:py-20 space-y-14">
        {/* Header */}
        <header className="flex flex-col gap-6 border-b border-[var(--border)] pb-10 md:flex-row md:items-end md:justify-between">
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <Badge variant="gold">Step 1 Foundation Ready</Badge>
              {HeroOrnament ? <HeroOrnament /> : null}
            </div>
            <h1 className="font-serif text-5xl font-light tracking-tight text-[var(--jiv-charcoal)] md:text-7xl">
              JIV FASHION
            </h1>
            <p className="max-w-xl text-sm leading-relaxed text-[var(--jiv-charcoal)]/75 md:text-base">
              Modern Indian Heritage Luxury — Next.js App Router, GSAP
              ScrollTrigger, Framer Motion, Lenis Smooth Scroll, and the
              zero-bloat Modular Seasonal Animation Engine.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="primary" size="lg">
              Explore Atelier — {formatINR(48500)}
            </Button>
          </div>
        </header>

        {/* Seasonal Theme Engine Switcher */}
        <section className="space-y-5">
          <div className="flex items-center justify-between">
            <div className="space-y-1">
              <h2 className="font-serif text-3xl font-normal text-[var(--jiv-maroon)]">
                Modular Seasonal Animation Engine
              </h2>
              <p className="text-xs tracking-wide text-[var(--jiv-charcoal)]/70">
                Lazy-loads only the active theme chunk via dynamic{" "}
                <code className="bg-[var(--jiv-blush)] px-1.5 py-0.5 text-[11px]">
                  import()
                </code>
                . Inactive themes add zero runtime weight.
              </p>
            </div>
            <span className="text-xs font-medium tracking-[0.16em] uppercase text-[var(--jiv-maroon)]">
              {isSwitching ? "Loading plugin..." : `Active: ${activePlugin.name}`}
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            {(Object.keys(manifests) as SeasonalThemeId[]).map((id) => {
              const item = manifests[id];
              const isActive = activeThemeId === id;
              return (
                <Card
                  key={id}
                  className={`p-4 flex flex-col justify-between gap-4 cursor-pointer transition-all ${
                    isActive
                      ? "border-[var(--jiv-maroon)] ring-1 ring-[var(--jiv-gold)] shadow-sm"
                      : "hover:border-[var(--jiv-gold)]"
                  }`}
                  onClick={() => void setSeasonalTheme(id)}
                >
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5">
                        {item.swatchPreview.map((hex) => (
                          <span
                            key={hex}
                            className="h-3.5 w-3.5 rounded-full border border-black/15"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </div>
                      {isActive ? (
                        <Check className="h-4 w-4 text-[var(--jiv-maroon)]" />
                      ) : null}
                    </div>
                    <h3 className="font-serif text-lg font-medium">
                      {item.name}
                    </h3>
                    <p className="text-xs leading-relaxed text-[var(--jiv-charcoal)]/65">
                      {item.tagline}
                    </p>
                  </div>
                  <span className="text-[10px] font-semibold tracking-[0.18em] uppercase text-[var(--jiv-maroon)]">
                    {isActive ? "Active Theme" : "Activate Plugin"}
                  </span>
                </Card>
              );
            })}
          </div>
        </section>

        {/* Luxury Palette & Architecture Verification */}
        <section className="grid gap-8 md:grid-cols-2">
          <Card className="p-6 space-y-5">
            <div className="flex items-center gap-2 text-[var(--jiv-maroon)]">
              <Sparkles className="h-4 w-4" />
              <h2 className="font-serif text-2xl">Heritage Color Tokens</h2>
            </div>
            <div className="space-y-3">
              {PALETTE.map((swatch) => (
                <div
                  key={swatch.hex}
                  className="flex items-center justify-between border-b border-[var(--border)] pb-2.5 last:border-0 last:pb-0"
                >
                  <div className="flex items-center gap-3">
                    <span
                      className="h-8 w-8 border border-black/10"
                      style={{ backgroundColor: swatch.hex }}
                    />
                    <div>
                      <p className="text-sm font-medium">{swatch.name}</p>
                      <p className="text-xs text-[var(--jiv-charcoal)]/60">
                        {swatch.role}
                      </p>
                    </div>
                  </div>
                  <code className="text-xs text-[var(--jiv-maroon)]">
                    {swatch.hex}
                  </code>
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-6 space-y-5">
            <div className="flex items-center gap-2 text-[var(--jiv-maroon)]">
              <Layers className="h-4 w-4" />
              <h2 className="font-serif text-2xl">
                Step 1 Core Systems & Upcoming Steps
              </h2>
            </div>
            <ul className="space-y-3 text-sm text-[var(--jiv-charcoal)]/80">
              <li className="flex items-start gap-2.5">
                <ShieldCheck className="h-4 w-4 mt-0.5 text-[var(--jiv-maroon)] shrink-0" />
                <span>
                  <strong>Core Motion Ready:</strong> Lenis smooth scroll synced
                  with GSAP{" "}
                  <code className="bg-[var(--jiv-blush)] px-1">
                    ScrollTrigger
                  </code>{" "}
                  + Framer Motion{" "}
                  <code className="bg-[var(--jiv-blush)] px-1">
                    reducedMotion=&quot;user&quot;
                  </code>
                  .
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <ShieldCheck className="h-4 w-4 mt-0.5 text-[var(--jiv-maroon)] shrink-0" />
                <span>
                  <strong>Typography Ready:</strong> Cormorant Garamond
                  editorial display serif paired with Plus Jakarta Sans UI &{" "}
                  <code className="bg-[var(--jiv-blush)] px-1">₹</code> pricing.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <ShieldCheck className="h-4 w-4 mt-0.5 text-[var(--jiv-gold)] shrink-0" />
                <span>
                  <strong>Next Up (Step 2):</strong> Supabase PostgreSQL schema,
                  RLS policies, storage buckets, plus Analytics & Accounting
                  ledger tables for your high-feature Admin CMS.
                </span>
              </li>
            </ul>
          </Card>
        </section>
      </main>
    </div>
  );
}
