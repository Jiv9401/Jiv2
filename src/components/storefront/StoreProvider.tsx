"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import type { Product, ProductVariant } from "@/types/database";
import { trackStorefrontEvent } from "@/lib/analytics/client-tracker";

export const DEFAULT_FALL_PICO_FEE_INR = 750;
export const DEFAULT_BLOUSE_STITCHING_FEE_INR = 2800;

const STORE_STORAGE_KEY = "jiv_fashion_storefront_v1";

export interface CartItem {
  id: string;
  productId: string;
  slug: string;
  title: string;
  variantId: string;
  sku: string;
  colorName: string;
  colorHex: string;
  unitPriceInr: number;
  imageUrl: string;
  quantity: number;
  fallPicoAdded: boolean;
  blouseStitchingAdded: boolean;
  customizationFeeInr: number;
  gstRatePercent: number;
  fallPicoFeeInr?: number;
  blouseStitchingFeeInr?: number;
  maxStockQty?: number;
}

export interface AddToBagInput {
  product: Product;
  variant: ProductVariant;
  quantity?: number;
  fallPicoAdded?: boolean;
  blouseStitchingAdded?: boolean;
  fallPicoFeeInr?: number;
  blouseStitchingFeeInr?: number;
}

export interface StoreContextValue {
  items: CartItem[];
  bagCount: number;
  subtotalInr: number;
  customizationTotalInr: number;
  totalInr: number;
  isBagOpen: boolean;
  openBag: () => void;
  closeBag: () => void;
  addItem: (input: AddToBagInput) => void;
  removeItem: (itemId: string) => void;
  updateQuantity: (itemId: string, quantity: number) => void;
  toggleItemCustomization: (
    itemId: string,
    option: "fallPico" | "blouseStitching"
  ) => void;
  clearBag: () => void;
  wishlistIds: string[];
  wishlistCount: number;
  isWishlisted: (productId: string) => boolean;
  toggleWishlist: (productId: string) => void;
  quickViewProduct: Product | null;
  quickViewVariantId: string | null;
  openQuickView: (product: Product, variant?: ProductVariant) => void;
  closeQuickView: () => void;
  appliedCouponCode: string | null;
  setAppliedCouponCode: (code: string | null) => void;
}

interface PersistedStoreState {
  items: CartItem[];
  wishlistIds: string[];
  appliedCouponCode: string | null;
}

const SERVER_SNAPSHOT: PersistedStoreState = {
  items: [],
  wishlistIds: [],
  appliedCouponCode: null,
};

let clientSnapshot: PersistedStoreState | null = null;
const storeListeners = new Set<() => void>();

function buildCartItemId(
  variantId: string,
  fallPicoAdded: boolean,
  blouseStitchingAdded: boolean
): string {
  return `${variantId}__fp-${fallPicoAdded ? "1" : "0"}__bs-${
    blouseStitchingAdded ? "1" : "0"
  }`;
}

function computeCustomizationFee(
  fallPicoAdded: boolean,
  blouseStitchingAdded: boolean,
  fallPicoFeeInr = DEFAULT_FALL_PICO_FEE_INR,
  blouseStitchingFeeInr = DEFAULT_BLOUSE_STITCHING_FEE_INR
): number {
  return (
    (fallPicoAdded ? fallPicoFeeInr : 0) +
    (blouseStitchingAdded ? blouseStitchingFeeInr : 0)
  );
}

function sanitizePersistedCartItem(raw: unknown): CartItem | null {
  if (!raw || typeof raw !== "object") return null;
  const candidate = raw as Partial<CartItem>;

  if (
    typeof candidate.productId !== "string" ||
    typeof candidate.slug !== "string" ||
    typeof candidate.title !== "string" ||
    typeof candidate.variantId !== "string" ||
    typeof candidate.sku !== "string" ||
    typeof candidate.colorName !== "string" ||
    typeof candidate.colorHex !== "string" ||
    typeof candidate.unitPriceInr !== "number" ||
    !Number.isFinite(candidate.unitPriceInr) ||
    typeof candidate.imageUrl !== "string" ||
    typeof candidate.quantity !== "number" ||
    !Number.isFinite(candidate.quantity) ||
    candidate.quantity < 1
  ) {
    return null;
  }

  const fallPicoAdded = Boolean(candidate.fallPicoAdded);
  const blouseStitchingAdded = Boolean(candidate.blouseStitchingAdded);
  const fallPicoFeeInr =
    typeof candidate.fallPicoFeeInr === "number" &&
    Number.isFinite(candidate.fallPicoFeeInr)
      ? candidate.fallPicoFeeInr
      : DEFAULT_FALL_PICO_FEE_INR;
  const blouseStitchingFeeInr =
    typeof candidate.blouseStitchingFeeInr === "number" &&
    Number.isFinite(candidate.blouseStitchingFeeInr)
      ? candidate.blouseStitchingFeeInr
      : DEFAULT_BLOUSE_STITCHING_FEE_INR;

  return {
    id:
      typeof candidate.id === "string" && candidate.id.length > 0
        ? candidate.id
        : buildCartItemId(
            candidate.variantId,
            fallPicoAdded,
            blouseStitchingAdded
          ),
    productId: candidate.productId,
    slug: candidate.slug,
    title: candidate.title,
    variantId: candidate.variantId,
    sku: candidate.sku,
    colorName: candidate.colorName,
    colorHex: candidate.colorHex,
    unitPriceInr: candidate.unitPriceInr,
    imageUrl: candidate.imageUrl,
    quantity: Math.floor(candidate.quantity),
    fallPicoAdded,
    blouseStitchingAdded,
    customizationFeeInr: computeCustomizationFee(
      fallPicoAdded,
      blouseStitchingAdded,
      fallPicoFeeInr,
      blouseStitchingFeeInr
    ),
    gstRatePercent:
      typeof candidate.gstRatePercent === "number" &&
      Number.isFinite(candidate.gstRatePercent)
        ? candidate.gstRatePercent
        : 5,
    fallPicoFeeInr,
    blouseStitchingFeeInr,
    maxStockQty:
      typeof candidate.maxStockQty === "number" &&
      Number.isFinite(candidate.maxStockQty)
        ? candidate.maxStockQty
        : undefined,
  };
}

function readPersistedState(): PersistedStoreState {
  if (typeof window === "undefined") {
    return SERVER_SNAPSHOT;
  }

  try {
    const raw = window.localStorage.getItem(STORE_STORAGE_KEY);
    if (!raw) return SERVER_SNAPSHOT;
    const parsed = JSON.parse(raw) as Partial<PersistedStoreState>;

    const items = Array.isArray(parsed.items)
      ? parsed.items
          .map(sanitizePersistedCartItem)
          .filter((item): item is CartItem => item !== null)
      : [];

    const wishlistIds = Array.isArray(parsed.wishlistIds)
      ? Array.from(
          new Set(
            parsed.wishlistIds.filter(
              (id): id is string => typeof id === "string" && id.length > 0
            )
          )
        )
      : [];

    const appliedCouponCode =
      typeof parsed.appliedCouponCode === "string" &&
      parsed.appliedCouponCode.trim().length > 0
        ? parsed.appliedCouponCode.trim().toUpperCase()
        : null;

    return { items, wishlistIds, appliedCouponCode };
  } catch {
    return SERVER_SNAPSHOT;
  }
}

function getClientSnapshot(): PersistedStoreState {
  if (clientSnapshot === null) {
    clientSnapshot = readPersistedState();
  }
  return clientSnapshot;
}

function getServerSnapshot(): PersistedStoreState {
  return SERVER_SNAPSHOT;
}

function emitStoreChange() {
  for (const listener of storeListeners) {
    listener();
  }
}

function subscribePersistedStore(listener: () => void): () => void {
  storeListeners.add(listener);
  return () => {
    storeListeners.delete(listener);
  };
}

function updatePersistedState(
  updater: (prev: PersistedStoreState) => PersistedStoreState
) {
  const prev = getClientSnapshot();
  const next = updater(prev);
  clientSnapshot = next;

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(STORE_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota or private browsing errors
    }
  }

  emitStoreChange();
}

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const persisted = useSyncExternalStore(
    subscribePersistedStore,
    getClientSnapshot,
    getServerSnapshot
  );

  const [isBagOpen, setIsBagOpen] = useState(false);
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(
    null
  );
  const [quickViewVariantId, setQuickViewVariantId] = useState<string | null>(
    null
  );

  // Sync updates made in other browser tabs
  useEffect(() => {
    const handleStorage = (event: StorageEvent) => {
      if (event.key !== STORE_STORAGE_KEY) return;
      clientSnapshot = readPersistedState();
      emitStoreChange();
    };
    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, []);

  const openBag = useCallback(() => {
    setIsBagOpen(true);
  }, []);

  const closeBag = useCallback(() => {
    setIsBagOpen(false);
  }, []);

  const addItem = useCallback((input: AddToBagInput) => {
    const {
      product,
      variant,
      quantity = 1,
      fallPicoAdded = false,
      blouseStitchingAdded = false,
      fallPicoFeeInr = DEFAULT_FALL_PICO_FEE_INR,
      blouseStitchingFeeInr = DEFAULT_BLOUSE_STITCHING_FEE_INR,
    } = input;

    if (variant.stock_qty <= 0) {
      return;
    }

    const normalizedQty = Math.max(1, Math.floor(quantity));
    const itemId = buildCartItemId(
      variant.id,
      fallPicoAdded,
      blouseStitchingAdded
    );
    const customizationFeeInr = computeCustomizationFee(
      fallPicoAdded,
      blouseStitchingAdded,
      fallPicoFeeInr,
      blouseStitchingFeeInr
    );

    updatePersistedState((prev) => {
      const existingIndex = prev.items.findIndex(
        (item) =>
          item.variantId === variant.id &&
          item.fallPicoAdded === fallPicoAdded &&
          item.blouseStitchingAdded === blouseStitchingAdded
      );

      if (existingIndex >= 0) {
        const nextItems = [...prev.items];
        const existing = nextItems[existingIndex];
        const combinedQty = existing.quantity + normalizedQty;
        const cappedQty =
          variant.stock_qty > 0
            ? Math.min(combinedQty, variant.stock_qty)
            : combinedQty;

        nextItems[existingIndex] = {
          ...existing,
          quantity: cappedQty,
          maxStockQty: variant.stock_qty,
        };

        return { ...prev, items: nextItems };
      }

      const cappedInitialQty =
        variant.stock_qty > 0
          ? Math.min(normalizedQty, variant.stock_qty)
          : normalizedQty;

      const newItem: CartItem = {
        id: itemId,
        productId: product.id,
        slug: product.slug,
        title: product.title,
        variantId: variant.id,
        sku: variant.sku,
        colorName: variant.color_name,
        colorHex: variant.color_hex,
        unitPriceInr: variant.price_inr,
        imageUrl: variant.primary_image,
        quantity: cappedInitialQty,
        fallPicoAdded,
        blouseStitchingAdded,
        customizationFeeInr,
        gstRatePercent: product.gst_rate_percent ?? 5,
        fallPicoFeeInr,
        blouseStitchingFeeInr,
        maxStockQty: variant.stock_qty,
      };

      return { ...prev, items: [...prev.items, newItem] };
    });

    setIsBagOpen(true);
    trackStorefrontEvent({
      eventType: "add_to_bag",
      productId: product.id,
      collectionSlug: product.collection_slug ?? null,
    });
  }, []);

  const removeItem = useCallback((itemId: string) => {
    updatePersistedState((prev) => ({
      ...prev,
      items: prev.items.filter((item) => item.id !== itemId),
    }));
  }, []);

  const updateQuantity = useCallback((itemId: string, quantity: number) => {
    updatePersistedState((prev) => {
      if (quantity <= 0) {
        return {
          ...prev,
          items: prev.items.filter((item) => item.id !== itemId),
        };
      }

      const floored = Math.floor(quantity);
      const nextItems = prev.items.map((item) => {
        if (item.id !== itemId) return item;
        const capped =
          item.maxStockQty && item.maxStockQty > 0
            ? Math.min(floored, item.maxStockQty)
            : floored;
        return { ...item, quantity: Math.max(1, capped) };
      });

      return { ...prev, items: nextItems };
    });
  }, []);

  const toggleItemCustomization = useCallback(
    (itemId: string, option: "fallPico" | "blouseStitching") => {
      updatePersistedState((prev) => {
        const target = prev.items.find((item) => item.id === itemId);
        if (!target) return prev;

        const nextFallPico =
          option === "fallPico" ? !target.fallPicoAdded : target.fallPicoAdded;
        const nextBlouseStitching =
          option === "blouseStitching"
            ? !target.blouseStitchingAdded
            : target.blouseStitchingAdded;

        const fallPicoFee =
          target.fallPicoFeeInr ?? DEFAULT_FALL_PICO_FEE_INR;
        const blouseFee =
          target.blouseStitchingFeeInr ?? DEFAULT_BLOUSE_STITCHING_FEE_INR;

        const nextId = buildCartItemId(
          target.variantId,
          nextFallPico,
          nextBlouseStitching
        );
        const nextFee = computeCustomizationFee(
          nextFallPico,
          nextBlouseStitching,
          fallPicoFee,
          blouseFee
        );

        const duplicateTarget = prev.items.find(
          (item) =>
            item.id !== itemId &&
            item.variantId === target.variantId &&
            item.fallPicoAdded === nextFallPico &&
            item.blouseStitchingAdded === nextBlouseStitching
        );

        if (duplicateTarget) {
          const combinedQty = duplicateTarget.quantity + target.quantity;
          const maxStock = duplicateTarget.maxStockQty ?? target.maxStockQty;
          const cappedQty =
            maxStock && maxStock > 0
              ? Math.min(combinedQty, maxStock)
              : combinedQty;

          return {
            ...prev,
            items: prev.items
              .filter((item) => item.id !== itemId)
              .map((item) =>
                item.id === duplicateTarget.id
                  ? { ...item, quantity: cappedQty }
                  : item
              ),
          };
        }

        return {
          ...prev,
          items: prev.items.map((item) =>
            item.id === itemId
              ? {
                  ...item,
                  id: nextId,
                  fallPicoAdded: nextFallPico,
                  blouseStitchingAdded: nextBlouseStitching,
                  customizationFeeInr: nextFee,
                }
              : item
          ),
        };
      });
    },
    []
  );

  const clearBag = useCallback(() => {
    updatePersistedState((prev) => ({
      ...prev,
      items: [],
      appliedCouponCode: null,
    }));
  }, []);

  const isWishlisted = useCallback(
    (productId: string) => persisted.wishlistIds.includes(productId),
    [persisted.wishlistIds]
  );

  const toggleWishlist = useCallback((productId: string) => {
    let addedToWishlist = false;
    updatePersistedState((prev) => {
      const exists = prev.wishlistIds.includes(productId);
      addedToWishlist = !exists;
      return {
        ...prev,
        wishlistIds: exists
          ? prev.wishlistIds.filter((id) => id !== productId)
          : [...prev.wishlistIds, productId],
      };
    });
    if (addedToWishlist) {
      trackStorefrontEvent({
        eventType: "wishlist_add",
        productId,
      });
    }
  }, []);

  const openQuickView = useCallback(
    (product: Product, variant?: ProductVariant) => {
      setQuickViewProduct(product);
      setQuickViewVariantId(variant?.id ?? null);
    },
    []
  );

  const closeQuickView = useCallback(() => {
    setQuickViewProduct(null);
    setQuickViewVariantId(null);
  }, []);

  const setAppliedCouponCode = useCallback((code: string | null) => {
    const normalized = code ? code.trim().toUpperCase() : null;
    updatePersistedState((prev) => ({
      ...prev,
      appliedCouponCode: normalized && normalized.length > 0 ? normalized : null,
    }));
  }, []);

  const { bagCount, subtotalInr, customizationTotalInr, totalInr } =
    useMemo(() => {
      let count = 0;
      let subtotal = 0;
      let customTotal = 0;

      for (const item of persisted.items) {
        count += item.quantity;
        subtotal += item.unitPriceInr * item.quantity;
        customTotal += item.customizationFeeInr * item.quantity;
      }

      return {
        bagCount: count,
        subtotalInr: subtotal,
        customizationTotalInr: customTotal,
        totalInr: subtotal + customTotal,
      };
    }, [persisted.items]);

  const value = useMemo<StoreContextValue>(
    () => ({
      items: persisted.items,
      bagCount,
      subtotalInr,
      customizationTotalInr,
      totalInr,
      isBagOpen,
      openBag,
      closeBag,
      addItem,
      removeItem,
      updateQuantity,
      toggleItemCustomization,
      clearBag,
      wishlistIds: persisted.wishlistIds,
      wishlistCount: persisted.wishlistIds.length,
      isWishlisted,
      toggleWishlist,
      quickViewProduct,
      quickViewVariantId,
      openQuickView,
      closeQuickView,
      appliedCouponCode: persisted.appliedCouponCode,
      setAppliedCouponCode,
    }),
    [
      persisted.items,
      persisted.wishlistIds,
      persisted.appliedCouponCode,
      bagCount,
      subtotalInr,
      customizationTotalInr,
      totalInr,
      isBagOpen,
      openBag,
      closeBag,
      addItem,
      removeItem,
      updateQuantity,
      toggleItemCustomization,
      clearBag,
      isWishlisted,
      toggleWishlist,
      quickViewProduct,
      quickViewVariantId,
      openQuickView,
      closeQuickView,
      setAppliedCouponCode,
    ]
  );

  return (
    <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
  );
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) {
    throw new Error("useStore must be used within a StoreProvider");
  }
  return ctx;
}
