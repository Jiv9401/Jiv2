"use client";

import * as React from "react";
import Link from "next/link";
import { motion, useReducedMotion } from "framer-motion";
import {
  ArrowUpDown,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import type { Collection, Product, ProductVariant } from "@/types/database";
import { Button } from "@/components/ui/button";
import { SareeDrapeCard } from "@/components/storefront/SareeDrapeCard";
import { HeritageLoomOrnament } from "@/components/storefront/MotionAccents";
import { useStore } from "@/components/storefront/StoreProvider";
import { cn } from "@/lib/utils";

export type PriceBand = "all" | "under-35k" | "35k-55k" | "above-55k";
export type SortOption =
  | "curated"
  | "price-asc"
  | "price-desc"
  | "rating-desc"
  | "newest";

export interface CollectionGalleryClientProps {
  title: string;
  subtitle: string;
  description: string;
  products: Product[];
  collections?: Collection[];
  activeSlug?: string;
  initialSearchQuery?: string;
  onQuickView?: (product: Product, variant: ProductVariant) => void;
  onToggleWishlist?: (product: Product, variant: ProductVariant) => void;
  wishlistedProductIds?: string[];
  className?: string;
}

const PRICE_BAND_OPTIONS: { value: PriceBand; label: string }[] = [
  { value: "all", label: "All Price Tiers" },
  { value: "under-35k", label: "Under ₹35,000" },
  { value: "35k-55k", label: "₹35,000 – ₹55,000" },
  { value: "above-55k", label: "Above ₹55,000" },
];

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: "curated", label: "Curated Order" },
  { value: "price-asc", label: "Price: Low to High" },
  { value: "price-desc", label: "Price: High to Low" },
  { value: "rating-desc", label: "Highest Rated" },
  { value: "newest", label: "Newest Arrivals" },
];

const PAGE_SIZE_OPTIONS = [12, 24, 48, 96] as const;

function getProductDisplayPrice(product: Product): number {
  const defaultVariant =
    product.variants.find((v) => v.is_default) ?? product.variants[0];
  return defaultVariant ? defaultVariant.price_inr : product.base_price_inr;
}

function matchesPriceBand(price: number, band: PriceBand): boolean {
  switch (band) {
    case "under-35k":
      return price < 35000;
    case "35k-55k":
      return price >= 35000 && price <= 55000;
    case "above-55k":
      return price > 55000;
    default:
      return true;
  }
}

function matchesSearchTerm(product: Product, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;

  return (
    product.title.toLowerCase().includes(q) ||
    product.subtitle.toLowerCase().includes(q) ||
    product.fabric.toLowerCase().includes(q) ||
    product.weave_origin.toLowerCase().includes(q) ||
    product.zari_grade.toLowerCase().includes(q) ||
    (product.collection_name?.toLowerCase().includes(q) ?? false) ||
    product.variants.some(
      (v) =>
        v.sku.toLowerCase().includes(q) ||
        v.color_name.toLowerCase().includes(q)
    )
  );
}

function buildPageNumbers(
  current: number,
  total: number
): (number | "ellipsis")[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, idx) => idx + 1);
  }

  const pages: (number | "ellipsis")[] = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);

  if (left > 2) {
    pages.push("ellipsis");
  }

  for (let i = left; i <= right; i++) {
    pages.push(i);
  }

  if (right < total - 1) {
    pages.push("ellipsis");
  }

  pages.push(total);
  return pages;
}

export function CollectionGalleryClient({
  title,
  subtitle,
  description,
  products,
  activeSlug,
  initialSearchQuery = "",
  onQuickView,
  onToggleWishlist,
  wishlistedProductIds,
  className,
}: CollectionGalleryClientProps) {
  const prefersReducedMotion = Boolean(useReducedMotion());
  const store = useStore();
  const galleryTopRef = React.useRef<HTMLElement | null>(null);

  const [searchQuery, setSearchQuery] =
    React.useState<string>(initialSearchQuery);
  const [selectedFabric, setSelectedFabric] = React.useState<string>("all");
  const [priceBand, setPriceBand] = React.useState<PriceBand>("all");
  const [sortBy, setSortBy] = React.useState<SortOption>("curated");
  const [bridalOnly, setBridalOnly] = React.useState<boolean>(false);
  const [pageSize, setPageSize] = React.useState<number>(24);
  const [currentPage, setCurrentPage] = React.useState<number>(1);
  const [jumpPageInput, setJumpPageInput] = React.useState<string>("1");
  const [mobileFiltersOpen, setMobileFiltersOpen] = React.useState<boolean>(false);

  const activeProducts = React.useMemo(
    () => products.filter((p) => p.is_active),
    [products]
  );

  const availableFabrics = React.useMemo(() => {
    const unique = new Set<string>();
    for (const product of activeProducts) {
      if (product.fabric.trim()) {
        unique.add(product.fabric.trim());
      }
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }, [activeProducts]);

  const effectiveSelectedFabric =
    selectedFabric === "all" || availableFabrics.includes(selectedFabric)
      ? selectedFabric
      : "all";

  const filteredAndSortedProducts = React.useMemo(() => {
    const filtered = activeProducts.filter((product) => {
      if (searchQuery.trim() && !matchesSearchTerm(product, searchQuery)) {
        return false;
      }

      if (
        effectiveSelectedFabric !== "all" &&
        product.fabric.trim() !== effectiveSelectedFabric
      ) {
        return false;
      }

      const price = getProductDisplayPrice(product);
      if (!matchesPriceBand(price, priceBand)) {
        return false;
      }

      if (bridalOnly && !product.is_bridal_couture) {
        return false;
      }

      return true;
    });

    const sorted = [...filtered];
    switch (sortBy) {
      case "price-asc":
        sorted.sort(
          (a, b) => getProductDisplayPrice(a) - getProductDisplayPrice(b)
        );
        break;
      case "price-desc":
        sorted.sort(
          (a, b) => getProductDisplayPrice(b) - getProductDisplayPrice(a)
        );
        break;
      case "rating-desc":
        sorted.sort((a, b) => b.rating_avg - a.rating_avg);
        break;
      case "newest":
        sorted.sort(
          (a, b) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );
        break;
      default:
        break;
    }

    return sorted;
  }, [
    activeProducts,
    searchQuery,
    effectiveSelectedFabric,
    priceBand,
    bridalOnly,
    sortBy,
  ]);

  const totalResults = filteredAndSortedProducts.length;
  const totalPages = Math.max(1, Math.ceil(totalResults / pageSize));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const endIndex = Math.min(startIndex + pageSize, totalResults);

  const paginatedProducts = React.useMemo(
    () => filteredAndSortedProducts.slice(startIndex, endIndex),
    [filteredAndSortedProducts, startIndex, endIndex]
  );

  const pageNumbers = React.useMemo(
    () => buildPageNumbers(safePage, totalPages),
    [safePage, totalPages]
  );

  const activeFilterChips = React.useMemo(() => {
    const chips: { id: string; label: string; onRemove: () => void }[] = [];

    if (searchQuery.trim() !== "") {
      chips.push({
        id: "search",
        label: `Search: "${searchQuery.trim()}"`,
        onRemove: () => {
          setSearchQuery("");
          setCurrentPage(1);
          setJumpPageInput("1");
        },
      });
    }

    if (effectiveSelectedFabric !== "all") {
      chips.push({
        id: "fabric",
        label: `Fabric: ${effectiveSelectedFabric}`,
        onRemove: () => {
          setSelectedFabric("all");
          setCurrentPage(1);
          setJumpPageInput("1");
        },
      });
    }

    if (priceBand !== "all") {
      const priceLabel =
        PRICE_BAND_OPTIONS.find((o) => o.value === priceBand)?.label ??
        priceBand;
      chips.push({
        id: "price",
        label: `Price: ${priceLabel}`,
        onRemove: () => {
          setPriceBand("all");
          setCurrentPage(1);
          setJumpPageInput("1");
        },
      });
    }

    if (bridalOnly) {
      chips.push({
        id: "bridal",
        label: "Bridal Couture",
        onRemove: () => {
          setBridalOnly(false);
          setCurrentPage(1);
          setJumpPageInput("1");
        },
      });
    }

    if (sortBy !== "curated") {
      const sortLabel =
        SORT_OPTIONS.find((o) => o.value === sortBy)?.label ?? sortBy;
      chips.push({
        id: "sort",
        label: `Sort: ${sortLabel}`,
        onRemove: () => {
          setSortBy("curated");
          setCurrentPage(1);
          setJumpPageInput("1");
        },
      });
    }

    return chips;
  }, [
    searchQuery,
    effectiveSelectedFabric,
    priceBand,
    bridalOnly,
    sortBy,
  ]);

  const hasActiveFilters = activeFilterChips.length > 0;

  const resetFilters = () => {
    setSearchQuery("");
    setSelectedFabric("all");
    setPriceBand("all");
    setBridalOnly(false);
    setSortBy("curated");
    setCurrentPage(1);
    setJumpPageInput("1");
  };

  const handlePageChange = (nextPage: number) => {
    const bounded = Math.max(1, Math.min(nextPage, totalPages));
    setCurrentPage(bounded);
    setJumpPageInput(String(bounded));
    if (galleryTopRef.current) {
      galleryTopRef.current.scrollIntoView({
        behavior: prefersReducedMotion ? "auto" : "smooth",
        block: "start",
      });
    }
  };

  const handleJumpPageSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const parsed = Number.parseInt(jumpPageInput, 10);
    if (Number.isNaN(parsed)) {
      setJumpPageInput(String(safePage));
      return;
    }
    handlePageChange(parsed);
  };

  const handleToggleWishlist = (product: Product, variant: ProductVariant) => {
    if (onToggleWishlist) {
      onToggleWishlist(product, variant);
      return;
    }
    store.toggleWishlist(product.id);
  };

  const handleQuickView = (product: Product, variant: ProductVariant) => {
    if (onQuickView) {
      onQuickView(product, variant);
      return;
    }
    store.openQuickView(product, variant);
  };

  return (
    <div
      className={cn(
        "w-full bg-[#FCF9F3] text-[#2D2020]",
        className
      )}
    >
      {/* Editorial Wine Collection Header Banner */}
      <motion.header
        initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: prefersReducedMotion ? 0 : 0.4 }}
        className="relative overflow-hidden border-b border-[#F3D3AD]/25 bg-gradient-to-br from-[#461D28] via-[#3A1520] to-[#31121B] text-[#FCF9F3]"
      >
        <HeritageLoomOrnament
          size={112}
          className="absolute -right-6 bottom-2 text-[#F3D3AD]/20 sm:right-8"
        />
        <div className="relative mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 sm:py-10 md:px-10 md:py-14">
          {/* Breadcrumb */}
          <nav
            aria-label="Breadcrumb"
            className="mb-3 flex flex-wrap items-center gap-2 text-[11px] font-semibold tracking-[0.16em] text-[#F8EDDA]/80 uppercase sm:mb-4"
          >
            <Link
              href="/"
              className="inline-flex min-h-10 items-center transition-colors hover:text-[#F3D3AD] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F3D3AD]"
            >
              Atelier
            </Link>
            <ChevronRight className="h-3.5 w-3.5 text-[#F3D3AD]" />
            <Link
              href="/collections"
              className="inline-flex min-h-10 items-center transition-colors hover:text-[#F3D3AD] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#F3D3AD]"
            >
              Collections
            </Link>
            {activeSlug ? (
              <>
                <ChevronRight className="h-3.5 w-3.5 text-[#F3D3AD]" />
                <span className="inline-flex min-h-10 items-center font-bold text-[#F3D3AD]">
                  {title}
                </span>
              </>
            ) : null}
          </nav>

          {/* Title & Archive Stats */}
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="space-y-3.5">
              <span className="inline-flex items-center gap-1.5 border border-[#F3D3AD]/45 bg-[#31121B]/85 px-3 py-1 text-[10px] font-bold tracking-[0.22em] text-[#F3D3AD] uppercase">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                {subtitle}
              </span>
              <h1 className="font-serif text-4xl font-bold tracking-tight text-[#FCF9F3] md:text-5xl lg:text-6xl">
                {title}
              </h1>
              <p className="max-w-2xl text-sm leading-relaxed text-[#F8EDDA]/90 md:text-base">
                {description}
              </p>
            </div>

            <div className="shrink-0 border-l-2 border-[#F3D3AD] pl-4 text-left lg:border-l-0 lg:pl-0 lg:text-right">
              <p className="text-xs font-bold tracking-[0.18em] text-[#F3D3AD] uppercase">
                {activeProducts.length} Authenticated{" "}
                {activeProducts.length === 1 ? "Weave" : "Weaves"}
              </p>
              <p className="mt-1 text-xs text-[#F8EDDA]/85">
                Silk Mark Certified • Insured Pan-India Dispatch
              </p>
            </div>
          </div>
        </div>
      </motion.header>

      {/* Main Catalog Workspace */}
      <div className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8 md:px-10 md:py-12">
        {/* Filter, Search & Sort Controls */}
        <section
          ref={galleryTopRef}
          aria-label="Search, filter, and sort sarees"
          className="space-y-3.5 border border-[#E7DED2] bg-white p-3.5 shadow-[0_12px_34px_-24px_rgba(70,29,40,0.2)] sm:p-4 md:space-y-4 md:p-6"
        >
          {/* Row 1: Search Input + Sort + Mobile Filters Toggle + Desktop Controls */}
          <div className="flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
            {/* Search by title, SKU, fabric, weave origin */}
            <div className="relative w-full xl:max-w-md">
              <Search
                className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#874E2B]"
                aria-hidden="true"
              />
              <input
                type="search"
                maxLength={120}
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                  setJumpPageInput("1");
                }}
                placeholder="Search by saree title, SKU, fabric, shade, or origin..."
                aria-label="Search sarees by title, SKU, fabric, or weave origin"
                className="h-11 w-full border border-[#E7DED2] bg-[#FCF9F3] pr-11 pl-10 text-xs font-medium text-[#2D2020] placeholder:text-[#695B53] focus-visible:border-[#461D28] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B]"
              />
              {searchQuery ? (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    setCurrentPage(1);
                    setJumpPageInput("1");
                  }}
                  aria-label="Clear search query"
                  className="absolute top-1/2 right-0 flex h-11 w-11 -translate-y-1/2 items-center justify-center text-[#695B53] transition-colors hover:text-[#461D28] cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              ) : null}
            </div>

            {/* Right Controls: Sort + Mobile Filters Toggle + Desktop Controls */}
            <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
              {/* Sort Select */}
              <div className="flex min-w-0 flex-1 items-center gap-2 sm:flex-initial">
                <ArrowUpDown
                  className="hidden h-3.5 w-3.5 shrink-0 text-[#874E2B] sm:block"
                  aria-hidden="true"
                />
                <span className="hidden text-[11px] font-bold tracking-[0.14em] text-[#695B53] uppercase sm:inline">
                  Sort
                </span>
                <div className="relative w-full sm:w-auto">
                  <select
                    value={sortBy}
                    onChange={(e) => {
                      setSortBy(e.target.value as SortOption);
                      setCurrentPage(1);
                      setJumpPageInput("1");
                    }}
                    aria-label="Sort sarees"
                    className="h-11 w-full max-w-full appearance-none [-webkit-appearance:none] [-moz-appearance:none] bg-none border border-[#E7DED2] bg-[#FCF9F3] py-0 pr-9 pl-3.5 text-xs font-semibold leading-normal text-[#2D2020] focus-visible:border-[#461D28] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B] sm:w-auto cursor-pointer"
                  >
                    {SORT_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#461D28]"
                    aria-hidden="true"
                  />
                </div>
              </div>

              {/* Mobile Filters Collapse Toggle */}
              <button
                type="button"
                aria-expanded={mobileFiltersOpen}
                aria-controls="gallery-refinement-panel"
                onClick={() => setMobileFiltersOpen((prev) => !prev)}
                className={cn(
                  "inline-flex h-11 shrink-0 items-center gap-2 border px-3.5 text-[11px] font-bold tracking-[0.12em] uppercase transition-colors lg:hidden cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B]",
                  mobileFiltersOpen || hasActiveFilters
                    ? "border-[#461D28] bg-[#461D28] text-[#F8EDDA]"
                    : "border-[#E7DED2] bg-[#FCF9F3] text-[#2D2020] hover:border-[#874E2B]"
                )}
              >
                <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>Filters</span>
                {activeFilterChips.length > 0 ? (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center bg-[#F8EDDA] px-1 text-[10px] font-bold text-[#31121B] tabular-nums">
                    {activeFilterChips.length}
                  </span>
                ) : null}
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 shrink-0 transition-transform duration-200",
                    mobileFiltersOpen && "rotate-180"
                  )}
                  aria-hidden="true"
                />
              </button>

              {/* Desktop-Only Page Size Select (shown inside collapsible panel on mobile) */}
              <div className="hidden items-center gap-2 lg:flex">
                <span className="text-[11px] font-bold tracking-[0.14em] text-[#695B53] uppercase">
                  Show
                </span>
                <div className="relative">
                  <select
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setCurrentPage(1);
                      setJumpPageInput("1");
                    }}
                    aria-label="Sarees per page"
                    className="h-11 appearance-none [-webkit-appearance:none] [-moz-appearance:none] bg-none border border-[#E7DED2] bg-[#FCF9F3] py-0 pr-9 pl-3.5 text-xs font-semibold leading-normal text-[#2D2020] focus-visible:border-[#461D28] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B] cursor-pointer"
                  >
                    {PAGE_SIZE_OPTIONS.map((size) => (
                      <option key={size} value={size}>
                        {size} / page
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#461D28]"
                    aria-hidden="true"
                  />
                </div>
              </div>

              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="hidden h-11 items-center gap-1.5 border border-[#461D28] bg-[#FCF9F3] px-3.5 text-[11px] font-bold tracking-[0.14em] text-[#461D28] uppercase transition-colors hover:bg-[#461D28] hover:text-[#F8EDDA] lg:inline-flex cursor-pointer"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  Reset
                </button>
              ) : null}
            </div>
          </div>

          {/* Collapsible Refinement Panel (collapsed by default on <lg, always visible on lg+) */}
          <div
            id="gallery-refinement-panel"
            className={cn(
              "space-y-4",
              mobileFiltersOpen ? "block" : "hidden lg:block"
            )}
          >
            {/* Mobile-only Page Size Row */}
            <div className="flex items-center justify-between gap-3 border-t border-[#E7DED2] pt-3.5 lg:hidden">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-bold tracking-[0.14em] text-[#695B53] uppercase">
                  Show
                </span>
                <div className="relative">
                  <select
                    value={pageSize}
                    onChange={(e) => {
                      setPageSize(Number(e.target.value));
                      setCurrentPage(1);
                      setJumpPageInput("1");
                    }}
                    aria-label="Sarees per page mobile"
                    className="h-11 appearance-none [-webkit-appearance:none] [-moz-appearance:none] bg-none border border-[#E7DED2] bg-[#FCF9F3] py-0 pr-9 pl-3.5 text-xs font-semibold leading-normal text-[#2D2020] focus-visible:border-[#461D28] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B] cursor-pointer"
                  >
                    {PAGE_SIZE_OPTIONS.map((size) => (
                      <option key={size} value={size}>
                        {size} / page
                      </option>
                    ))}
                  </select>
                  <ChevronDown
                    className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#461D28]"
                    aria-hidden="true"
                  />
                </div>
              </div>
            </div>

            {/* Fabric + Price + Bridal Refinement Controls */}
            <div className="flex flex-wrap items-center gap-3 border-t border-[#E7DED2] pt-4">
              <div className="inline-flex items-center gap-2 text-[11px] font-bold tracking-[0.16em] text-[#874E2B] uppercase">
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Refine</span>
              </div>

              {/* Fabric Select */}
              <div className="relative w-full sm:w-auto">
                <select
                  value={effectiveSelectedFabric}
                  onChange={(e) => {
                    setSelectedFabric(e.target.value);
                    setCurrentPage(1);
                    setJumpPageInput("1");
                  }}
                  aria-label="Filter by fabric"
                  className="h-11 w-full max-w-full appearance-none [-webkit-appearance:none] [-moz-appearance:none] bg-none border border-[#E7DED2] bg-[#FCF9F3] py-0 pr-9 pl-3.5 text-xs font-semibold leading-normal text-[#2D2020] focus-visible:border-[#461D28] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B] sm:w-auto cursor-pointer"
                >
                  <option value="all">All Fabrics</option>
                  {availableFabrics.map((fabric) => (
                    <option key={fabric} value={fabric}>
                      {fabric}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#461D28]"
                  aria-hidden="true"
                />
              </div>

              {/* Price Range Select */}
              <div className="relative w-full sm:w-auto">
                <select
                  value={priceBand}
                  onChange={(e) => {
                    setPriceBand(e.target.value as PriceBand);
                    setCurrentPage(1);
                    setJumpPageInput("1");
                  }}
                  aria-label="Filter by price range"
                  className="h-11 w-full max-w-full appearance-none [-webkit-appearance:none] [-moz-appearance:none] bg-none border border-[#E7DED2] bg-[#FCF9F3] py-0 pr-9 pl-3.5 text-xs font-semibold leading-normal text-[#2D2020] focus-visible:border-[#461D28] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B] sm:w-auto cursor-pointer"
                >
                  {PRICE_BAND_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>
                <ChevronDown
                  className="pointer-events-none absolute top-1/2 right-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#461D28]"
                  aria-hidden="true"
                />
              </div>

              {/* Quick Toggle Pills (Wine / Copper) */}
              <button
                type="button"
                onClick={() => {
                  setBridalOnly((prev) => !prev);
                  setCurrentPage(1);
                  setJumpPageInput("1");
                }}
                aria-pressed={bridalOnly}
                className={cn(
                  "inline-flex h-10 items-center gap-1.5 border px-3.5 text-[11px] font-bold tracking-[0.12em] uppercase transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B]",
                  bridalOnly
                    ? "border-[#461D28] bg-[#461D28] text-[#F8EDDA] shadow-sm"
                    : "border-[#E7DED2] bg-[#FCF9F3] text-[#2D2020] hover:border-[#874E2B] hover:bg-[#F3EADD]"
                )}
              >
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                Bridal Couture
              </button>
            </div>
          </div>

          {/* Active Filter Chips Bar */}
          {activeFilterChips.length > 0 ? (
            <div
              aria-label="Active filters"
              className="flex flex-wrap items-center gap-2 border-t border-[#E7DED2] pt-3.5"
            >
              <span className="text-[10px] font-bold tracking-[0.16em] text-[#695B53] uppercase">
                Active Filters:
              </span>
              {activeFilterChips.map((chip) => (
                <button
                  key={chip.id}
                  type="button"
                  onClick={chip.onRemove}
                  aria-label={`Remove ${chip.label} filter`}
                  className="inline-flex min-h-10 items-center gap-1.5 border border-[#E7DED2] bg-[#F9EEE1] px-3 py-1.5 text-[11px] font-semibold text-[#461D28] transition-colors hover:border-[#461D28] hover:bg-[#461D28] hover:text-[#FCF9F3] cursor-pointer"
                >
                  <span>{chip.label}</span>
                  <X className="h-3 w-3 shrink-0" aria-hidden="true" />
                </button>
              ))}
              <button
                type="button"
                onClick={resetFilters}
                className="ml-auto inline-flex min-h-10 items-center gap-1 border border-[#461D28] bg-[#461D28] px-3.5 py-1.5 text-[10px] font-bold tracking-[0.14em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B] cursor-pointer"
              >
                Clear All
              </button>
            </div>
          ) : null}

          {/* Status Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E7DED2] pt-3 text-xs text-[#695B53]">
            <span>
              {totalResults > 0 ? (
                <>
                  Showing{" "}
                  <strong className="font-bold text-[#2D2020]">
                    {startIndex + 1}–{endIndex}
                  </strong>{" "}
                  of{" "}
                  <strong className="font-bold text-[#2D2020]">
                    {totalResults}
                  </strong>{" "}
                  {totalResults === 1 ? "saree" : "sarees"}
                  {totalResults !== activeProducts.length
                    ? ` (filtered from ${activeProducts.length} total)`
                    : ""}
                </>
              ) : (
                "Showing 0 sarees"
              )}
            </span>

            <div className="flex items-center gap-3 text-[11px] font-semibold text-[#461D28]">
              {effectiveSelectedFabric !== "all" ? (
                <span>Fabric: {effectiveSelectedFabric}</span>
              ) : null}
              {totalPages > 1 ? (
                <span>
                  Page {safePage} of {totalPages}
                </span>
              ) : null}
            </div>
          </div>
        </section>

        {/* Gallery Grid */}
        {paginatedProducts.length > 0 ? (
          <>
            <div className="mt-8 grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 lg:gap-5">
              {paginatedProducts.map((product, idx) => (
                <SareeDrapeCard
                  key={`${safePage}-${product.id}`}
                  product={product}
                  compact
                  priority={idx < 4 && safePage === 1}
                  isWishlisted={
                    wishlistedProductIds !== undefined
                      ? wishlistedProductIds.includes(product.id)
                      : store.isWishlisted(product.id)
                  }
                  onToggleWishlist={handleToggleWishlist}
                  onQuickView={handleQuickView}
                />
              ))}
            </div>

            {/* Pagination Bar with Jump-To-Page */}
            {totalPages > 1 ? (
              <nav
                aria-label="Catalog pagination"
                className="mt-12 flex flex-col items-center justify-between gap-4 border-t border-[#E7DED2] pt-8 lg:flex-row"
              >
                <p className="text-xs text-[#695B53]">
                  Page{" "}
                  <strong className="font-bold text-[#2D2020]">
                    {safePage}
                  </strong>{" "}
                  of{" "}
                  <strong className="font-bold text-[#2D2020]">
                    {totalPages}
                  </strong>{" "}
                  • {totalResults} matching drapes
                </p>

                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  <button
                    type="button"
                    disabled={safePage <= 1}
                    onClick={() => handlePageChange(safePage - 1)}
                    aria-label="Previous page"
                    className="inline-flex h-10 items-center gap-1 border border-[#E7DED2] bg-white px-3 text-[11px] font-bold tracking-[0.14em] text-[#461D28] uppercase transition-colors hover:bg-[#F3EADD] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    Prev
                  </button>

                  {pageNumbers.map((entry, idx) =>
                    entry === "ellipsis" ? (
                      <span
                        key={`ellipsis-${idx}`}
                        className="px-2 text-xs text-[#695B53]"
                        aria-hidden="true"
                      >
                        …
                      </span>
                    ) : (
                      <button
                        key={entry}
                        type="button"
                        onClick={() => handlePageChange(entry)}
                        aria-label={`Page ${entry}`}
                        aria-current={entry === safePage ? "page" : undefined}
                        className={cn(
                          "inline-flex h-10 min-w-10 items-center justify-center border px-2.5 text-xs font-bold transition-colors cursor-pointer",
                          entry === safePage
                            ? "border-[#461D28] bg-[#461D28] text-[#F8EDDA] shadow-xs"
                            : "border-[#E7DED2] bg-white text-[#2D2020] hover:border-[#874E2B] hover:bg-[#FCF9F3]"
                        )}
                      >
                        {entry}
                      </button>
                    )
                  )}

                  <button
                    type="button"
                    disabled={safePage >= totalPages}
                    onClick={() => handlePageChange(safePage + 1)}
                    aria-label="Next page"
                    className="inline-flex h-10 items-center gap-1 border border-[#E7DED2] bg-white px-3 text-[11px] font-bold tracking-[0.14em] text-[#461D28] uppercase transition-colors hover:bg-[#F3EADD] disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer"
                  >
                    Next
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Jump to Page Control */}
                <form
                  onSubmit={handleJumpPageSubmit}
                  className="flex items-center gap-2"
                >
                  <label
                    htmlFor="jump-to-page-input"
                    className="text-[11px] font-bold tracking-[0.12em] text-[#695B53] uppercase"
                  >
                    Jump to
                  </label>
                  <input
                    id="jump-to-page-input"
                    type="number"
                    min={1}
                    max={totalPages}
                    maxLength={6}
                    value={jumpPageInput}
                    onChange={(e) => setJumpPageInput(e.target.value)}
                    aria-label="Jump to page number"
                    className="h-10 w-16 border border-[#E7DED2] bg-white px-2 text-center text-xs font-bold text-[#2D2020] focus-visible:border-[#461D28] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#874E2B]"
                  />
                  <button
                    type="submit"
                    className="inline-flex h-10 items-center border border-[#461D28] bg-[#461D28] px-3.5 text-[11px] font-bold tracking-[0.12em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#682D3D] cursor-pointer"
                  >
                    Go
                  </button>
                </form>
              </nav>
            ) : null}
          </>
        ) : activeProducts.length === 0 ? (
          <div className="mt-10 flex flex-col items-center justify-center gap-4 border border-[#E7DED2] bg-white px-6 py-16 text-center">
            <p className="font-serif text-3xl font-semibold text-[#2D2020]">
              New Sarees Arriving Soon in {title}
            </p>
            <p className="max-w-md text-xs leading-relaxed text-[#695B53]">
              We are curating fresh handloom drapes for this category. Browse
              all available sarees across our live atelier archive below.
            </p>
            <Link
              href="/collections"
              className="inline-flex min-h-11 items-center justify-center border border-[#461D28] bg-[#461D28] px-6 py-2.5 text-xs font-bold tracking-[0.16em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B]"
            >
              Explore All Sarees
            </Link>
          </div>
        ) : (
          <div className="mt-10 flex flex-col items-center justify-center gap-4 border border-[#E7DED2] bg-white px-6 py-16 text-center">
            <p className="font-serif text-3xl font-semibold text-[#2D2020]">
              No sarees match your current filters
            </p>
            <p className="max-w-md text-xs leading-relaxed text-[#695B53]">
              Try clearing your search term, fabric, or price filter to explore
              all authenticated handloom sarees in the archive.
            </p>
            <Button type="button" variant="outline" onClick={resetFilters}>
              Reset All Filters
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
