"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import {
  Heart,
  Menu,
  PackageSearch,
  Search,
  ShoppingBag,
  User,
  X,
} from "lucide-react";
import { useSeasonalTheme } from "@/themes/ThemeEngineProvider";
import { useStorefrontConfig } from "@/components/storefront/StorefrontConfigProvider";
import { useStore } from "@/components/storefront/StoreProvider";
import { RouteChangeObserver } from "@/components/storefront/RouteChangeObserver";
import { safeClientHref, safeClientMediaSrc } from "@/lib/security/client-url";
import { cn } from "@/lib/utils";

export interface StorefrontHeaderProps {
  bagCount?: number;
  wishlistCount?: number;
  onOpenBag?: () => void;
}

interface NavItem {
  label: string;
  href: string;
}

const PRIMARY_NAV_ITEMS: NavItem[] = [
  { label: "Home", href: "/" },
  { label: "Collections", href: "/collections" },
  { label: "Exchange & Return", href: "/exchange-and-returns" },
];

function isNavItemActive(currentPath: string, href: string): boolean {
  if (!currentPath) return false;
  if (href === "/" || href === "/collections") {
    return currentPath === href;
  }
  return currentPath === href || currentPath.startsWith(`${href}/`);
}

/**
 * Isolated pathname tracker inside Suspense so Next.js 16.5 `cacheComponents`
 * never blocks static prerendering while keeping active link styling in sync.
 */
function ActivePathObserver({
  onPathChange,
}: {
  onPathChange: (pathname: string) => void;
}) {
  const pathname = usePathname();

  useEffect(() => {
    onPathChange(pathname ?? "/");
  }, [pathname, onPathChange]);

  return null;
}

export function StorefrontHeader({
  bagCount,
  wishlistCount,
  onOpenBag,
}: StorefrontHeaderProps) {
  const router = useRouter();
  const { activePlugin } = useSeasonalTheme();
  const { config } = useStorefrontConfig();
  const store = useStore();

  const navItems: NavItem[] = (() => {
    const activeSlugs = new Set(
      (config.collections ?? []).map((col) => col.slug.trim().toLowerCase())
    );
    const hasLiveCollections = activeSlugs.size > 0;
    const isAllowedNavHref = (href: string): boolean => {
      if (!hasLiveCollections) return true;
      const match = href
        .trim()
        .toLowerCase()
        .match(/^\/collections\/([^/?#]+)/);
      if (!match?.[1]) return true;
      return activeSlugs.has(match[1]);
    };

    if (!config.loaded) {
      return PRIMARY_NAV_ITEMS;
    }

    const configuredMenu = config.header_menu ?? [];
    const configuredCollectionSlugs = new Set<string>();
    for (const item of configuredMenu) {
      const match = item.href
        .trim()
        .toLowerCase()
        .match(/^\/collections\/([^/?#]+)/);
      if (match?.[1]) {
        configuredCollectionSlugs.add(match[1]);
      }
    }

    const enabledItems = configuredMenu
      .filter((item) => item.enabled && item.label.trim().length > 0)
      .map((item) => ({
        label: item.label.trim(),
        href: safeClientHref(item.href, "/"),
      }))
      .filter((item) => isAllowedNavHref(item.href));

    const extraActiveCategories = (config.collections ?? [])
      .filter(
        (col) => !configuredCollectionSlugs.has(col.slug.trim().toLowerCase())
      )
      .map((col) => ({
        label: col.name,
        href: `/collections/${col.slug}`,
      }));

    if (enabledItems.length > 0) {
      const exchangeIdx = enabledItems.findIndex((item) =>
        item.href.startsWith("/exchange-and-returns")
      );
      if (extraActiveCategories.length > 0 && exchangeIdx >= 0) {
        return [
          ...enabledItems.slice(0, exchangeIdx),
          ...extraActiveCategories,
          ...enabledItems.slice(exchangeIdx),
        ];
      }
      return [...enabledItems, ...extraActiveCategories];
    }

    return [
      { label: "Home", href: "/" },
      { label: "Collections", href: "/collections" },
      ...(config.collections ?? []).map((col) => ({
        label: col.name,
        href: `/collections/${col.slug}`,
      })),
      { label: "Exchange & Return", href: "/exchange-and-returns" },
    ];
  })();

  const rawLogo = config.loaded
    ? safeClientMediaSrc(config.store_profile?.logo_url, "")
    : "/images/jiv-fashion-logo.png";
  const logoUrl =
    rawLogo === "/images/jiv-fashion-logo.jpg"
      ? "/images/jiv-fashion-logo.png"
      : rawLogo;
  const brandName =
    config.loaded && config.store_profile?.brand_name?.trim()
      ? config.store_profile.brand_name.trim()
      : "JIV FASHION";
  const brandTagline =
    config.loaded && config.store_profile?.brand_tagline?.trim()
      ? config.store_profile.brand_tagline.trim()
      : "Heritage Looms";

  const resolvedBagCount = bagCount ?? store.bagCount;
  const resolvedWishlistCount = wishlistCount ?? store.wishlistCount;
  const handleOpenBag = onOpenBag ?? store.openBag;

  const [currentPath, setCurrentPath] = useState<string>("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  const searchInputRef = useRef<HTMLInputElement>(null);

  const handleRouteChange = useCallback(() => {
    setMobileMenuOpen(false);
    setSearchOpen(false);
  }, []);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
        setSearchOpen(false);
      }
    }

    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  useEffect(() => {
    if (searchOpen) {
      searchInputRef.current?.focus();
    }
  }, [searchOpen]);

  const handleSearchSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = searchQuery.trim().slice(0, 120);
    setSearchOpen(false);
    setMobileMenuOpen(false);
    if (trimmed) {
      router.push(`/collections?q=${encodeURIComponent(trimmed)}`);
    } else {
      router.push("/collections");
    }
  };

  return (
    <header
      data-seasonal-theme={activePlugin.id}
      style={{
        borderBottomColor: "var(--seasonal-header-border, #E7DED2)",
      }}
      className="sticky top-0 z-40 w-full border-b bg-[#FCF9F3]/95 text-[#2D2020] backdrop-blur-md transition-colors duration-300"
    >
      <RouteChangeObserver onRouteChange={handleRouteChange} />
      <Suspense fallback={null}>
        <ActivePathObserver onPathChange={setCurrentPath} />
      </Suspense>

      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-2 px-3 sm:gap-4 sm:px-6 lg:px-8">
        {/* Left: Mobile Trigger + Passive Seasonal Atelier Label */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-3 lg:flex-1">
          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen((prev) => !prev);
              setSearchOpen(false);
            }}
            aria-expanded={mobileMenuOpen}
            aria-controls="storefront-mobile-drawer"
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            className="inline-flex h-11 w-11 items-center justify-center border border-[#E7DED2] text-[#461D28] transition-colors hover:bg-[#F3EADD] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B] lg:hidden cursor-pointer"
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" aria-hidden="true" />
            ) : (
              <Menu className="h-5 w-5" aria-hidden="true" />
            )}
          </button>

          {activePlugin.badgeText ? (
            <span
              className="hidden items-center gap-2 border px-2.5 py-1 text-[10px] font-semibold tracking-[0.22em] uppercase lg:inline-flex"
              style={{
                backgroundColor: "var(--seasonal-badge-bg, #F3EADD)",
                color: "var(--seasonal-badge-fg, #461D28)",
                borderColor: "var(--seasonal-header-border, #E7DED2)",
              }}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{
                  backgroundColor: "var(--seasonal-accent, #874E2B)",
                }}
                aria-hidden="true"
              />
              {activePlugin.badgeText}
            </span>
          ) : (
            <span className="hidden items-center gap-2 text-[10px] font-semibold tracking-[0.22em] text-[#695B53] uppercase lg:inline-flex">
              <span
                className="h-2 w-2 rounded-full bg-[#874E2B]"
                aria-hidden="true"
              />
              Heritage Silk Atelier
            </span>
          )}
        </div>

        {/* Center: Maison Brand Logo / Wordmark */}
        <div className="flex min-w-0 flex-1 flex-col items-center justify-center text-center lg:flex-initial">
          <Link
            href="/"
            aria-label={brandName}
            className="group flex max-w-full flex-col items-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B]"
          >
            {logoUrl ? (
              <Image
                src={logoUrl}
                alt={brandName}
                width={260}
                height={97}
                priority
                unoptimized
                className="h-11 w-auto max-w-[165px] object-contain transition-transform duration-300 group-hover:scale-[1.03] sm:h-12 sm:max-w-[205px]"
              />
            ) : (
              <>
                <span className="min-w-0 max-w-full truncate font-serif text-base font-medium tracking-[0.1em] text-[#461D28] transition-colors group-hover:text-[#31121B] sm:text-2xl sm:tracking-[0.24em] lg:text-[28px]">
                  {brandName}
                </span>
                <span className="hidden text-[8px] font-semibold tracking-[0.26em] text-[#874E2B] uppercase min-[400px]:block sm:text-[9px] sm:tracking-[0.34em]">
                  {brandTagline}
                </span>
              </>
            )}
          </Link>
        </div>

        {/* Right: Search + Wishlist + Bag */}
        <div className="flex shrink-0 items-center justify-end gap-1 sm:gap-2 lg:flex-1">
          {/* Search Toggle */}
          <button
            type="button"
            onClick={() => {
              setSearchOpen((prev) => !prev);
              setMobileMenuOpen(false);
            }}
            aria-expanded={searchOpen}
            aria-controls="storefront-search-drawer"
            aria-label="Search sarees"
            className={cn(
              "inline-flex h-11 w-11 items-center justify-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B] cursor-pointer",
              searchOpen
                ? "bg-[#F3EADD] text-[#461D28]"
                : "text-[#2D2020] hover:bg-[#F3EADD] hover:text-[#461D28]"
            )}
          >
            <Search className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>

          {/* Account Link */}
          <Link
            href="/account"
            aria-label="My Account & Orders"
            className={cn(
              "inline-flex h-10 w-10 items-center justify-center transition-colors hover:bg-[#F3EADD] hover:text-[#461D28] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B] sm:h-11 sm:w-11",
              isNavItemActive(currentPath, "/account")
                ? "bg-[#F3EADD] text-[#461D28]"
                : "text-[#2D2020]"
            )}
          >
            <User className="h-[18px] w-[18px]" aria-hidden="true" />
          </Link>

          {/* Wishlist Link */}
          <Link
            href="/wishlist"
            aria-label={
              resolvedWishlistCount > 0
                ? `Wishlist (${resolvedWishlistCount} saved drapes)`
                : "Wishlist"
            }
            className={cn(
              "relative hidden h-11 w-11 items-center justify-center transition-colors hover:bg-[#F3EADD] hover:text-[#461D28] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B] sm:inline-flex",
              isNavItemActive(currentPath, "/wishlist")
                ? "bg-[#F3EADD] text-[#461D28]"
                : "text-[#2D2020]"
            )}
          >
            <Heart
              className={cn(
                "h-[18px] w-[18px]",
                resolvedWishlistCount > 0 && "fill-[#461D28]/15 text-[#461D28]"
              )}
              aria-hidden="true"
            />
            {resolvedWishlistCount > 0 ? (
              <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#461D28] px-1 text-[9px] font-semibold text-[#F8EDDA]">
                {resolvedWishlistCount > 99 ? "99+" : resolvedWishlistCount}
              </span>
            ) : null}
          </Link>

          {/* Bag Button */}
          <button
            type="button"
            onClick={handleOpenBag}
            aria-label={
              resolvedBagCount > 0
                ? `Open shopping bag (${resolvedBagCount} items)`
                : "Open shopping bag"
            }
            className="relative inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 border border-[#31121B] bg-[#461D28] px-2.5 text-[#F8EDDA] transition-colors hover:bg-[#682D3D] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B] sm:gap-2 sm:px-4 cursor-pointer"
          >
            <ShoppingBag className="h-4 w-4 text-[#F3D3AD]" aria-hidden="true" />
            <span className="hidden text-[10px] font-semibold tracking-[0.18em] uppercase min-[420px]:inline">
              Bag
            </span>
            <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-[#F8EDDA] px-1 text-[10px] font-bold text-[#31121B]">
              {resolvedBagCount}
            </span>
          </button>
        </div>
      </div>

      {/* Desktop Primary Navigation Row */}
      <div className="hidden border-t border-[#E7DED2] lg:block">
        <nav
          aria-label="Primary saree collections"
          className="mx-auto flex max-w-7xl items-center justify-center gap-7 px-8 py-2.5 xl:gap-9"
        >
          {navItems.map((item, idx) => {
            const isActive = isNavItemActive(currentPath, item.href);
            return (
              <Link
                key={`${item.href}-${idx}`}
                href={item.href}
                className={cn(
                  "relative whitespace-nowrap py-1 text-[11px] font-medium tracking-[0.18em] uppercase transition-colors",
                  isActive
                    ? "text-[#461D28] font-semibold"
                    : "text-[#695B53] hover:text-[#461D28]"
                )}
              >
                {item.label}
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute inset-x-0 -bottom-0.5 h-[1.5px] bg-[#874E2B] transition-transform duration-300 origin-left",
                    isActive ? "scale-x-100" : "scale-x-0"
                  )}
                />
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Expandable Search Bar */}
      {searchOpen ? (
        <div
          id="storefront-search-drawer"
          className="border-t border-[#E7DED2] bg-[#F3EADD]/80 px-4 py-3 sm:px-6 lg:px-8"
        >
          <form
            onSubmit={handleSearchSubmit}
            className="mx-auto flex max-w-2xl items-center gap-1.5 border border-[#AA8D83] bg-[#FCF9F3] pl-3 pr-1 py-1"
          >
            <Search className="h-4 w-4 shrink-0 text-[#874E2B]" aria-hidden="true" />
            <input
              ref={searchInputRef}
              type="search"
              maxLength={120}
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search Katan Banarasi, Kanjeevaram, Organza, Zari..."
              aria-label="Search saree catalog"
              className="min-w-0 w-full bg-transparent py-1.5 text-sm text-[#2D2020] placeholder:text-[#695B53] focus:outline-none"
            />
            <button
              type="submit"
              className="min-h-11 shrink-0 bg-[#461D28] px-3.5 text-[10px] font-semibold tracking-[0.18em] text-[#FFF8ED] uppercase transition-colors hover:bg-[#682D3D] sm:px-4 cursor-pointer"
            >
              Search
            </button>
            <button
              type="button"
              onClick={() => setSearchOpen(false)}
              aria-label="Close search"
              className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center text-[#695B53] transition-colors hover:text-[#461D28] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B] cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </form>
        </div>
      ) : null}

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen ? (
        <div
          id="storefront-mobile-drawer"
          className="border-t border-[#E7DED2] bg-[#FCF9F3] px-5 py-6 shadow-lg lg:hidden"
        >
          <nav aria-label="Mobile saree collections" className="space-y-1">
            {navItems.map((item, idx) => {
              const isActive = isNavItemActive(currentPath, item.href);
              return (
                <Link
                  key={`mob-${item.href}-${idx}`}
                  href={item.href}
                  onClick={() => setMobileMenuOpen(false)}
                  className={cn(
                    "flex items-center justify-between border-b border-[#E7DED2] py-3 font-serif text-xl transition-colors",
                    isActive
                      ? "text-[#461D28] font-semibold"
                      : "text-[#2D2020] hover:text-[#461D28]"
                  )}
                >
                  <span>{item.label}</span>
                  <span className="text-[10px] tracking-[0.2em] text-[#874E2B] uppercase">
                    Explore
                  </span>
                </Link>
              );
            })}
          </nav>

          {/* Mobile Quick Actions */}
          <div className="mt-5 grid grid-cols-1 gap-2.5">
            <Link
              href="/account"
              onClick={() => setMobileMenuOpen(false)}
              className="flex min-h-11 w-full items-center justify-center gap-2 border border-[#461D28] bg-[#461D28] px-4 py-2.5 text-xs font-semibold tracking-[0.14em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B]"
            >
              <User className="h-3.5 w-3.5" aria-hidden="true" />
              My Account &amp; Orders
            </Link>
            <Link
              href="/track-order"
              onClick={() => setMobileMenuOpen(false)}
              className="flex min-h-11 w-full items-center justify-center gap-2 border border-[#874E2B] bg-[#FCF9F3] px-4 py-2.5 text-xs font-semibold tracking-[0.14em] text-[#461D28] uppercase transition-colors hover:bg-[#F3EADD]"
            >
              <PackageSearch className="h-3.5 w-3.5" aria-hidden="true" />
              Track Order
            </Link>
            <Link
              href="/wishlist"
              onClick={() => setMobileMenuOpen(false)}
              className="flex min-h-11 w-full items-center justify-center gap-2 border border-[#AA8D83] bg-[#F3EADD] px-4 py-2.5 text-xs font-medium tracking-[0.14em] text-[#461D28] uppercase transition-colors hover:bg-[#461D28] hover:text-[#F8EDDA]"
            >
              <Heart className="h-3.5 w-3.5" aria-hidden="true" />
              Saved Wishlist ({resolvedWishlistCount})
            </Link>
          </div>
        </div>
      ) : null}
    </header>
  );
}
