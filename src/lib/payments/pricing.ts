import { getCoupons, getProducts, getSiteSettings } from "@/lib/data/store";
import type { Coupon, Product, ProductVariant } from "@/types/database";

export interface CheckoutLineInput {
  productId: string;
  variantId: string;
  quantity: number;
  fallPicoAdded: boolean;
  blouseStitchingAdded: boolean;
}

export interface PricedOrderLine {
  productId: string;
  variantId: string;
  title: string;
  colorName: string;
  sku: string;
  quantity: number;
  unitPriceInr: number;
  unitCogsInr: number;
  fallPicoAdded: boolean;
  blouseStitchingAdded: boolean;
  customizationFeeInr: number;
  gstRatePercent: number;
  lineTotalInr: number;
  imageUrl: string;
  stockQty: number;
}

export interface CouponValidationResult {
  valid: boolean;
  coupon: Coupon | null;
  code: string | null;
  description: string | null;
  discountInr: number;
  error?: string;
}

export interface OrderTotalsBreakdown {
  items: PricedOrderLine[];
  subtotalInr: number;
  customizationTotalInr: number;
  discountInr: number;
  appliedCouponCode: string | null;
  couponDescription: string | null;
  shippingFeeInr: number;
  taxableValueInr: number;
  cgstInr: number;
  sgstInr: number;
  igstInr: number;
  totalGstInr: number;
  totalInr: number;
  amountPaise: number;
  isIntrastate: boolean;
  freeShippingThresholdInr: number;
  shippingState: string;
}

const STANDARD_SHIPPING_FEE_INR = 0;

export function isIntrastateMaharashtra(shippingState: string): boolean {
  const normalized = shippingState.trim().toLowerCase();
  return normalized === "maharashtra" || normalized === "mh";
}

export function evaluateCouponAgainstBase(
  coupons: Coupon[],
  rawCode: string,
  orderBaseInr: number,
  now: Date = new Date()
): CouponValidationResult {
  const normalizedCode = rawCode.trim().toUpperCase();
  if (!normalizedCode) {
    return {
      valid: false,
      coupon: null,
      code: null,
      description: null,
      discountInr: 0,
      error: "Please enter a privilege code.",
    };
  }

  const coupon = coupons.find(
    (entry) => entry.code.trim().toUpperCase() === normalizedCode
  );

  if (!coupon || !coupon.is_active) {
    return {
      valid: false,
      coupon: null,
      code: null,
      description: null,
      discountInr: 0,
      error: "This privilege code is invalid or no longer active.",
    };
  }

  if (coupon.expires_at) {
    const expiryTime = new Date(coupon.expires_at).getTime();
    if (Number.isFinite(expiryTime) && expiryTime < now.getTime()) {
      return {
        valid: false,
        coupon: null,
        code: null,
        description: null,
        discountInr: 0,
        error: "This privilege code has expired.",
      };
    }
  }

  if (
    coupon.usage_limit !== null &&
    coupon.used_count >= coupon.usage_limit
  ) {
    return {
      valid: false,
      coupon: null,
      code: null,
      description: null,
      discountInr: 0,
      error: "This privilege code has reached its redemption limit.",
    };
  }

  if (orderBaseInr < coupon.min_order_inr) {
    return {
      valid: false,
      coupon: null,
      code: null,
      description: null,
      discountInr: 0,
      error: `Minimum order of ₹${coupon.min_order_inr.toLocaleString(
        "en-IN"
      )} required for ${coupon.code}.`,
    };
  }

  let discountInr =
    coupon.discount_type === "percent"
      ? Math.round((orderBaseInr * coupon.discount_value) / 100)
      : Math.round(coupon.discount_value);

  if (
    coupon.max_discount_inr !== null &&
    Number.isFinite(coupon.max_discount_inr)
  ) {
    discountInr = Math.min(discountInr, Math.round(coupon.max_discount_inr));
  }

  discountInr = Math.max(0, Math.min(discountInr, Math.round(orderBaseInr)));

  return {
    valid: true,
    coupon,
    code: coupon.code,
    description: coupon.description,
    discountInr,
  };
}

function resolveAuthoritativeVariant(
  products: Product[],
  productId: string,
  variantId: string
): { product: Product; variant: ProductVariant } {
  const product = products.find((p) => p.id === productId);
  if (!product) {
    throw new Error(`Product not found or inactive: ${productId}`);
  }
  const variant = product.variants.find((v) => v.id === variantId);
  if (!variant) {
    throw new Error(
      `Variant ${variantId} not found for product ${product.title}`
    );
  }
  return { product, variant };
}

export async function calculateOrderTotals(
  items: CheckoutLineInput[],
  shippingState: string,
  couponCode?: string | null,
  paymentMethod: "razorpay" | "upi_prepaid" | "cod" = "razorpay"
): Promise<OrderTotalsBreakdown> {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error("At least one saree must be included in the order.");
  }

  const normalizedState = (shippingState ?? "").trim();
  if (!normalizedState) {
    throw new Error("Shipping state is required to compute GST.");
  }

  const [products, settings, coupons] = await Promise.all([
    getProducts({ includeInternal: true }),
    getSiteSettings(),
    getCoupons(),
  ]);

  const requestedQtyByVariant = new Map<string, number>();
  const pricedLines: PricedOrderLine[] = [];

  let subtotalInr = 0;
  let customizationTotalInr = 0;

  for (const input of items) {
    if (
      !input ||
      typeof input.productId !== "string" ||
      typeof input.variantId !== "string"
    ) {
      throw new Error("Invalid order line item.");
    }

    const quantity = Math.floor(Number(input.quantity));
    if (!Number.isFinite(quantity) || quantity < 1) {
      throw new Error("Item quantity must be at least 1.");
    }

    const { product, variant } = resolveAuthoritativeVariant(
      products,
      input.productId,
      input.variantId
    );

    const cumulativeQty =
      (requestedQtyByVariant.get(variant.id) ?? 0) + quantity;
    if (variant.stock_qty <= 0 || cumulativeQty > variant.stock_qty) {
      throw new Error(
        `Insufficient stock for ${product.title} (${variant.color_name}). Available: ${variant.stock_qty}.`
      );
    }
    requestedQtyByVariant.set(variant.id, cumulativeQty);

    const fallPicoAdded = Boolean(input.fallPicoAdded);
    const blouseStitchingAdded = Boolean(input.blouseStitchingAdded);
    const customizationFeeInr =
      (fallPicoAdded ? settings.fall_pico_fee_inr : 0) +
      (blouseStitchingAdded ? settings.blouse_stitching_fee_inr : 0);

    const unitPriceInr = Math.round(variant.price_inr);
    const unitCogsInr = Math.round(variant.cogs_inr ?? 0);
    const lineTotalInr = (unitPriceInr + customizationFeeInr) * quantity;

    subtotalInr += unitPriceInr * quantity;
    customizationTotalInr += customizationFeeInr * quantity;

    pricedLines.push({
      productId: product.id,
      variantId: variant.id,
      title: product.title,
      colorName: variant.color_name,
      sku: variant.sku,
      quantity,
      unitPriceInr,
      unitCogsInr,
      fallPicoAdded,
      blouseStitchingAdded,
      customizationFeeInr,
      gstRatePercent: Number(product.gst_rate_percent) || 5,
      lineTotalInr,
      imageUrl: variant.primary_image || "",
      stockQty: variant.stock_qty,
    });
  }

  const merchandiseTotalInr = subtotalInr + customizationTotalInr;

  let discountInr = 0;
  let appliedCouponCode: string | null = null;
  let couponDescription: string | null = null;

  if (couponCode && couponCode.trim().length > 0) {
    const couponCheck = evaluateCouponAgainstBase(
      coupons,
      couponCode,
      merchandiseTotalInr
    );
    if (!couponCheck.valid) {
      throw new Error(couponCheck.error || "Invalid coupon code.");
    }
    discountInr = couponCheck.discountInr;
    appliedCouponCode = couponCheck.code;
    couponDescription = couponCheck.description;
  }

  const upiPrepaidConfiguredDiscount =
    paymentMethod === "upi_prepaid" &&
    settings.store_config?.payments?.upi_cod_to_prepaid_enabled
      ? Math.max(
          0,
          Math.round(settings.store_config.payments.upi_prepaid_discount_inr || 0)
        )
      : 0;

  if (upiPrepaidConfiguredDiscount > 0) {
    const remainingMerchandise = Math.max(0, merchandiseTotalInr - discountInr);
    const upiSavings = Math.min(
      remainingMerchandise,
      upiPrepaidConfiguredDiscount
    );
    discountInr += upiSavings;
    if (!couponDescription && upiSavings > 0) {
      couponDescription = "Instant UPI Prepaid Savings";
    }
  }

  const afterDiscountInr = Math.max(0, merchandiseTotalInr - discountInr);
  const shippingFeeInr = STANDARD_SHIPPING_FEE_INR;
  const totalInr = afterDiscountInr + shippingFeeInr;

  // Inclusive Indian GST back-calculation: tax = total * rate / (100 + rate)
  // Allocated proportionally across lines so mixed GST rates (e.g. 5% silk / 12%) remain exact.
  let rawGstTotal = 0;
  const discountRatio =
    merchandiseTotalInr > 0 ? afterDiscountInr / merchandiseTotalInr : 1;

  for (const line of pricedLines) {
    const discountedLineTotal = line.lineTotalInr * discountRatio;
    rawGstTotal +=
      (discountedLineTotal * line.gstRatePercent) /
      (100 + line.gstRatePercent);
  }

  if (shippingFeeInr > 0) {
    const primaryRate = pricedLines[0]?.gstRatePercent ?? 5;
    rawGstTotal += (shippingFeeInr * primaryRate) / (100 + primaryRate);
  }

  const totalGstInr = Math.round(rawGstTotal);
  const taxableValueInr = Math.max(0, totalInr - totalGstInr);
  const isIntrastate = isIntrastateMaharashtra(normalizedState);

  let cgstInr = 0;
  let sgstInr = 0;
  let igstInr = 0;

  if (isIntrastate) {
    cgstInr = Math.floor(totalGstInr / 2);
    sgstInr = totalGstInr - cgstInr;
  } else {
    igstInr = totalGstInr;
  }

  return {
    items: pricedLines,
    subtotalInr,
    customizationTotalInr,
    discountInr,
    appliedCouponCode,
    couponDescription,
    shippingFeeInr,
    taxableValueInr,
    cgstInr,
    sgstInr,
    igstInr,
    totalGstInr,
    totalInr,
    amountPaise: Math.round(totalInr * 100),
    isIntrastate,
    freeShippingThresholdInr: settings.free_shipping_threshold_inr,
    shippingState: normalizedState,
  };
}
