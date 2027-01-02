import { z } from "zod";
import { normalizeIndianPhone } from "@/lib/auth/customer-session";
import {
  isValidProductOrCollectionId,
  sanitizeHref,
  sanitizePlainText,
  sanitizeSafeUrl,
} from "@/lib/security/sanitize";
import { isDemoModeAllowed } from "@/lib/supabase/config";

const SAFE_DEMO_DATA_URL_REGEX =
  /^data:(image\/(?:jpeg|png|webp|avif)|video\/(?:mp4|webm));base64,[A-Za-z0-9+/=]+$/i;

function safeText(minLen: number, maxLen: number) {
  return z
    .string()
    .transform((val) => sanitizePlainText(val, maxLen))
    .refine((val) => val.length >= minLen, {
      message:
        minLen === 1
          ? "Field is required."
          : `Must be at least ${minLen} characters.`,
    });
}

function optionalSafeText(maxLen: number) {
  return z
    .string()
    .transform((val) => sanitizePlainText(val, maxLen))
    .optional();
}

const strictSafeUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine(
    (val) => sanitizeSafeUrl(val, { allowRelative: true, allowHttpInDev: false }) !== null,
    { message: "URL must use https:// or a relative / path." }
  )
  .transform(
    (val) => sanitizeSafeUrl(val, { allowRelative: true, allowHttpInDev: false })!
  );

const mediaAssetUrlSchema = z
  .string()
  .trim()
  .max(15 * 1024 * 1024)
  .refine(
    (val) => {
      if (sanitizeSafeUrl(val, { allowRelative: true, allowHttpInDev: false }) !== null) {
        return true;
      }
      return isDemoModeAllowed() && SAFE_DEMO_DATA_URL_REGEX.test(val);
    },
    { message: "Media URL must use https:// or a relative / path." }
  );

const safeHrefSchema = z
  .string()
  .trim()
  .max(2048)
  .refine((val) => sanitizeHref(val) !== null, {
    message: "Link must use https:, /, mailto:, or tel:.",
  })
  .transform((val) => sanitizeHref(val)!);

const optionalSafeHrefOrEmptySchema = z.union([
  z.literal(""),
  safeHrefSchema,
]);

const optionalStrictSafeUrlOrEmptySchema = z.union([
  z.literal(""),
  strictSafeUrlSchema,
]);

const emailSchema = z
  .string()
  .trim()
  .max(254)
  .toLowerCase()
  .pipe(z.email({ message: "Please enter a valid email address." }));

const indianPhoneSchema = z
  .string()
  .trim()
  .min(10, "Please enter a valid 10-digit Indian mobile number.")
  .max(24, "Please enter a valid 10-digit Indian mobile number.")
  .refine((val) => normalizeIndianPhone(val).valid, {
    message: "Please enter a valid 10-digit Indian mobile number.",
  });

const entityIdSchema = z
  .string()
  .trim()
  .refine(isValidProductOrCollectionId, {
    message: "Invalid identifier format.",
  });

const isoDateStringSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format.")
  .refine((val) => {
    const parsed = new Date(`${val}T00:00:00Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(val);
  }, "Invalid calendar date.");

const isoDateTimeOrDateSchema = z
  .string()
  .trim()
  .refine((val) => {
    if (!/^\d{4}-\d{2}-\d{2}(T.*)?$/.test(val)) return false;
    const ms = Date.parse(val);
    return Number.isFinite(ms);
  }, "Invalid ISO date/timestamp.");

/**
 * Formats a ZodError (or generic Error) into a concise user-facing message.
 */
export function formatZodError(err: unknown): string {
  if (err instanceof z.ZodError) {
    if (err.issues.length === 0) {
      return "Validation failed.";
    }
    return err.issues
      .map((issue) => {
        const path = issue.path.length > 0 ? `${issue.path.join(".")}: ` : "";
        return `${path}${issue.message}`;
      })
      .join("; ");
  }
  if (err instanceof Error) {
    return err.message;
  }
  return "Validation failed.";
}

export const ShippingAddressSchema = z
  .object({
    full_name: safeText(1, 120),
    email: emailSchema,
    phone: indianPhoneSchema.transform((val) => normalizeIndianPhone(val).e164),
    line1: safeText(1, 240),
    line2: optionalSafeText(240),
    city: safeText(1, 100),
    state: safeText(1, 100),
    pincode: z
      .string()
      .trim()
      .regex(/^\d{6}$/, "A valid 6-digit Indian PIN code is required."),
    country: safeText(1, 80).optional().default("India"),
  })
  .strict();

const CheckoutLineInputSchema = z
  .object({
    productId: entityIdSchema,
    variantId: entityIdSchema,
    quantity: z.number().int().min(1).max(10),
    fallPicoAdded: z.boolean().optional().default(false),
    blouseStitchingAdded: z.boolean().optional().default(false),
  })
  .strict();

export const CreateOrderBodySchema = z
  .object({
    items: z
      .array(CheckoutLineInputSchema)
      .min(1, "Your shopping bag is empty.")
      .max(25, "Maximum 25 distinct line items per order."),
    shippingAddress: ShippingAddressSchema,
    couponCode: z
      .string()
      .trim()
      .min(1)
      .max(40)
      .regex(/^[A-Za-z0-9_-]+$/, "Invalid coupon code format.")
      .transform((val) => val.toUpperCase())
      .nullable()
      .optional(),
    paymentMethod: z.enum(["razorpay", "upi_prepaid", "cod"]).optional(),
    analyticsAttribution: z
      .object({
        sessionId: z.string().trim().max(120).optional(),
        visitorId: z.string().trim().max(120).optional(),
        utmSource: optionalSafeText(120),
        utmMedium: optionalSafeText(120),
        utmCampaign: optionalSafeText(160),
        clickId: optionalSafeText(160),
        referrer: optionalSafeText(300),
        deviceType: z.enum(["mobile", "tablet", "desktop"]).optional(),
        isReturning: z.boolean().optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export const ValidateCouponBodySchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(1, "Please enter a coupon code.")
      .max(40)
      .regex(/^[A-Za-z0-9_-]+$/, "Invalid coupon code format.")
      .transform((val) => val.toUpperCase()),
    subtotalInr: z
      .number()
      .finite()
      .min(0, "Invalid order subtotal.")
      .max(50_000_000),
  })
  .strict();

export const VerifyCheckoutBodySchema = z
  .object({
    orderId: entityIdSchema,
    paymentMode: z.enum(["razorpay", "upi_direct"]).optional(),
    razorpay_order_id: z.string().trim().max(120).optional().default(""),
    razorpay_payment_id: z.string().trim().min(1).max(120).optional(),
    razorpay_signature: z.string().trim().min(1).max(256).optional(),
    upi_utr: z
      .string()
      .trim()
      .regex(
        /^[A-Za-z0-9_-]{8,36}$/,
        "Enter a valid 8–36 character UPI Transaction / UTR ID."
      )
      .optional(),
    demoBypass: z.boolean().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.demoBypass) {
      return;
    }
    if (data.paymentMode === "upi_direct") {
      if (!data.upi_utr) {
        ctx.addIssue({
          code: "custom",
          path: ["upi_utr"],
          message:
            "Please enter the UPI Transaction / UTR ID from your UPI app.",
        });
      }
      return;
    }
    if (!data.razorpay_order_id) {
      ctx.addIssue({
        code: "custom",
        path: ["razorpay_order_id"],
        message: "razorpay_order_id is required.",
      });
    }
    if (!data.razorpay_payment_id) {
      ctx.addIssue({
        code: "custom",
        path: ["razorpay_payment_id"],
        message: "razorpay_payment_id is required.",
      });
    }
    if (!data.razorpay_signature) {
      ctx.addIssue({
        code: "custom",
        path: ["razorpay_signature"],
        message: "razorpay_signature is required.",
      });
    }
  });

export const SendOtpBodySchema = z
  .object({
    channel: z.enum(["sms", "email"]).optional().default("sms"),
    phone: indianPhoneSchema.optional(),
    email: emailSchema.optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.channel === "email") {
      if (!data.email) {
        ctx.addIssue({
          code: "custom",
          path: ["email"],
          message: "Please enter a valid email address.",
        });
      }
    } else if (!data.phone) {
      ctx.addIssue({
        code: "custom",
        path: ["phone"],
        message: "Please enter a valid 10-digit Indian mobile number.",
      });
    }
  });

export const VerifyOtpBodySchema = z
  .object({
    channel: z.enum(["sms", "email"]).optional().default("sms"),
    phone: indianPhoneSchema.optional(),
    email: z.union([z.literal(""), z.null(), emailSchema]).optional(),
    otp: z
      .string()
      .trim()
      .regex(/^\d{6}$/, "Please enter a valid 6-digit OTP."),
    fullName: z
      .string()
      .transform((val) => sanitizePlainText(val, 120))
      .nullable()
      .optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.channel === "email") {
      if (!data.email) {
        ctx.addIssue({
          code: "custom",
          path: ["email"],
          message: "Please enter a valid email address.",
        });
      }
    } else if (!data.phone) {
      ctx.addIssue({
        code: "custom",
        path: ["phone"],
        message: "Please enter a valid 10-digit Indian mobile number.",
      });
    }
  });

export const AdminLoginBodySchema = z
  .object({
    email: emailSchema,
    password: z.string().min(8, "Password must be at least 8 characters.").max(256),
  })
  .strict();

export const AdminVerifyRecoverySchema = z
  .object({
    code: z
      .string()
      .trim()
      .regex(/^\d{6}$/, "Verification code must be a 6-digit number."),
    newPassword: z
      .string()
      .min(8, "New password must be at least 8 characters.")
      .max(256)
      .optional(),
  })
  .strict();

export const CustomerSavedAddressSchema = z
  .object({
    full_name: safeText(0, 120).optional().default(""),
    email: z.union([z.literal(""), emailSchema]).optional().default(""),
    phone: z
      .union([
        z.literal(""),
        indianPhoneSchema.transform((val) => normalizeIndianPhone(val).e164),
      ])
      .optional()
      .default(""),
    line1: safeText(0, 240).optional().default(""),
    line2: optionalSafeText(240),
    city: safeText(0, 100).optional().default(""),
    state: safeText(0, 100).optional().default("Maharashtra"),
    pincode: z
      .union([
        z.literal(""),
        z
          .string()
          .trim()
          .regex(/^\d{6}$/, "Please enter a valid 6-digit Indian PIN code."),
      ])
      .optional()
      .default(""),
    country: safeText(1, 80).optional().default("India"),
  })
  .strict();

export const CustomerProfilePatchSchema = z
  .object({
    fullName: z
      .string()
      .transform((val) => sanitizePlainText(val, 120))
      .nullable()
      .optional(),
    email: z.union([z.literal(""), z.null(), emailSchema]).optional(),
    savedAddress: CustomerSavedAddressSchema.nullable().optional(),
  })
  .strict();

export const TrackOrderQuerySchema = z
  .object({
    orderNumber: z
      .string()
      .trim()
      .min(3, "Order number is required.")
      .max(40)
      .regex(/^[A-Za-z0-9-]+$/, "Invalid order number format.")
      .transform((val) => val.toUpperCase()),
    verify: z
      .string()
      .transform((val) => sanitizePlainText(val, 120))
      .refine((val) => val.length >= 2, {
        message: "Verification parameter must be at least 2 characters.",
      })
      .optional(),
  })
  .strict();

export const CreateOrderReviewSchema = z
  .object({
    orderNumber: z
      .string()
      .trim()
      .min(3, "Order number is required.")
      .max(40)
      .regex(/^[A-Za-z0-9-]+$/, "Invalid order number format.")
      .transform((val) => val.toUpperCase()),
    verify: z
      .string()
      .transform((val) => sanitizePlainText(val, 120))
      .refine((val) => val.length >= 2, {
        message: "Verification parameter must be at least 2 characters.",
      })
      .optional(),
    productId: entityIdSchema,
    rating: z.number().int().min(1).max(5),
    title: z
      .string()
      .transform((val) => sanitizePlainText(val, 120))
      .refine((val) => val.length >= 2, {
        message: "Review headline must be at least 2 characters.",
      }),
    comment: z
      .string()
      .transform((val) => sanitizePlainText(val, 1000))
      .refine((val) => val.length >= 5, {
        message: "Review comment must be at least 5 characters.",
      }),
    userName: z
      .string()
      .transform((val) => sanitizePlainText(val, 80))
      .refine((val) => val.length >= 2, {
        message: "Reviewer name must be at least 2 characters.",
      }),
    city: z
      .string()
      .transform((val) => sanitizePlainText(val, 80))
      .refine((val) => val.length >= 2, {
        message: "City must be at least 2 characters.",
      }),
  })
  .strict();

const FabricStorySchema = z
  .object({
    title: safeText(1, 140),
    subtitle: safeText(0, 200).optional().default(""),
    description: safeText(0, 1000).optional().default(""),
    image: z.union([z.literal(""), mediaAssetUrlSchema]).optional().default(""),
  })
  .strict();

const ProductVariantInputSchema = z
  .object({
    id: entityIdSchema.optional(),
    product_id: entityIdSchema.optional(),
    sku: z
      .string()
      .trim()
      .max(60)
      .transform((v) => sanitizePlainText(v, 60).toUpperCase())
      .optional(),
    color_name: optionalSafeText(80),
    color_hex: z
      .string()
      .trim()
      .regex(/^#[0-9a-fA-F]{3,8}$/, "Invalid color hex code.")
      .optional(),
    price_inr: z.number().finite().min(0).max(50_000_000).optional(),
    compare_at_price_inr: z
      .union([z.number().finite().min(0).max(50_000_000), z.null(), z.literal("")])
      .optional(),
    cogs_inr: z.number().finite().min(0).max(50_000_000).optional(),
    stock_qty: z.number().finite().min(0).max(100_000).optional(),
    primary_image: z.union([z.literal(""), mediaAssetUrlSchema]).optional(),
    secondary_image: z.union([z.literal(""), mediaAssetUrlSchema]).optional(),
    detail_images: z.array(mediaAssetUrlSchema).max(12).optional(),
    preview_video_url: z
      .union([z.literal(""), z.null(), mediaAssetUrlSchema])
      .optional(),
    is_default: z.boolean().optional(),
  })
  .strict();

export const AdminProductCreateSchema = z
  .object({
    id: entityIdSchema.optional(),
    title: safeText(1, 200),
    slug: optionalSafeText(160),
    subtitle: optionalSafeText(260),
    description: optionalSafeText(4000),
    collection_id: entityIdSchema,
    collection_slug: optionalSafeText(100),
    collection_name: optionalSafeText(120),
    fabric: optionalSafeText(140),
    weave_origin: optionalSafeText(140),
    zari_grade: optionalSafeText(140),
    length_meters: z.number().finite().positive().max(25).optional(),
    blouse_included: z.boolean().optional(),
    blouse_length_meters: z.number().finite().min(0).max(10).optional(),
    care_instructions: optionalSafeText(500),
    hsn_code: z
      .string()
      .trim()
      .max(16)
      .regex(/^[0-9A-Za-z-]+$/)
      .optional(),
    gst_rate_percent: z.number().finite().min(0).max(28).optional(),
    base_price_inr: z
      .number()
      .finite()
      .positive("base_price_inr must be greater than 0.")
      .max(50_000_000),
    compare_at_price_inr: z
      .union([z.number().finite().min(0).max(50_000_000), z.null(), z.literal("")])
      .optional(),
    is_featured: z.boolean().optional(),
    is_bridal_couture: z.boolean().optional(),
    is_active: z.boolean().optional(),
    fabric_stories: z.array(FabricStorySchema).max(10).optional(),
    variants: z.array(ProductVariantInputSchema).min(1).max(30).optional(),
  })
  .strict();

export const AdminProductPatchSchema = z
  .object({
    id: entityIdSchema.optional(),
    title: safeText(1, 200).optional(),
    slug: optionalSafeText(160),
    subtitle: optionalSafeText(260),
    description: optionalSafeText(4000),
    collection_id: entityIdSchema.optional(),
    collection_slug: optionalSafeText(100),
    collection_name: optionalSafeText(120),
    fabric: optionalSafeText(140),
    weave_origin: optionalSafeText(140),
    zari_grade: optionalSafeText(140),
    length_meters: z.number().finite().positive().max(25).optional(),
    blouse_included: z.boolean().optional(),
    blouse_length_meters: z.number().finite().min(0).max(10).optional(),
    care_instructions: optionalSafeText(500),
    hsn_code: z
      .string()
      .trim()
      .max(16)
      .regex(/^[0-9A-Za-z-]+$/)
      .optional(),
    gst_rate_percent: z.number().finite().min(0).max(28).optional(),
    base_price_inr: z.number().finite().positive().max(50_000_000).optional(),
    compare_at_price_inr: z
      .union([z.number().finite().min(0).max(50_000_000), z.null(), z.literal("")])
      .optional(),
    is_featured: z.boolean().optional(),
    is_bridal_couture: z.boolean().optional(),
    is_active: z.boolean().optional(),
    fabric_stories: z.array(FabricStorySchema).max(10).optional(),
    variants: z.array(ProductVariantInputSchema).min(1).max(30).optional(),
    variantId: entityIdSchema.optional(),
    variant_id: entityIdSchema.optional(),
    stock_qty: z.number().finite().min(0).max(100_000).optional(),
    price_inr: z.number().finite().min(0).max(50_000_000).optional(),
    cogs_inr: z.number().finite().min(0).max(50_000_000).optional(),
  })
  .strict();

function isValidBulkImportImageValue(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;
  // If it looks like a URL or path (contains ':' or starts with '/' or '\'), enforce strict https: or / relative
  if (
    trimmed.includes(":") ||
    trimmed.startsWith("/") ||
    trimmed.startsWith("\\")
  ) {
    return (
      sanitizeSafeUrl(trimmed, { allowRelative: true, allowHttpInDev: false }) !==
      null
    );
  }
  // Otherwise allow plain filename for zip lookup (no traversal)
  return /^[a-zA-Z0-9._-]+$/.test(trimmed) && !trimmed.includes("..");
}

const BulkImportRowSchema = z
  .record(
    z.string().max(80),
    z.union([
      z.string().transform((v) => sanitizePlainText(v, 1000)),
      z.number().finite(),
    ])
  )
  .superRefine((row, ctx) => {
    for (const [key, val] of Object.entries(row)) {
      const lower = key.trim().toLowerCase();
      if (
        (lower === "primaryimageurl" || lower === "secondaryimageurl") &&
        typeof val === "string" &&
        !isValidBulkImportImageValue(val)
      ) {
        ctx.addIssue({
          code: "custom",
          path: [key],
          message: `${key} must be a valid https:// or / relative URL.`,
        });
      }
    }
  });

export const AdminBulkImportSchema = z
  .object({
    rows: z
      .array(BulkImportRowSchema)
      .min(1, "rows array is required and must not be empty.")
      .max(500, "Maximum 500 rows may be imported in a single batch."),
    imageZipUrls: z
      .record(z.string().trim().min(1).max(160), mediaAssetUrlSchema)
      .optional(),
  })
  .strict();

export const AdminCouponCreateSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(2, "Coupon code must be at least 2 characters.")
      .max(40)
      .regex(/^[A-Za-z0-9_-]+$/, "Coupon code may only contain letters, numbers, - and _.")
      .transform((val) => val.toUpperCase()),
    description: optionalSafeText(300),
    discount_type: z.enum(["percent", "flat"]),
    discount_value: z
      .number()
      .finite()
      .positive("discount_value must be greater than 0.")
      .max(1_000_000),
    min_order_inr: z.number().finite().min(0).max(50_000_000).optional().default(0),
    max_discount_inr: z
      .union([z.number().finite().min(0).max(50_000_000), z.null(), z.literal("")])
      .optional(),
    usage_limit: z
      .union([z.number().int().min(1).max(1_000_000), z.null(), z.literal("")])
      .optional(),
    is_active: z.boolean().optional().default(true),
    expires_at: z.union([isoDateTimeOrDateSchema, z.null(), z.literal("")]).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.discount_type === "percent" && data.discount_value > 100) {
      ctx.addIssue({
        code: "custom",
        path: ["discount_value"],
        message: "Percentage discount cannot exceed 100%.",
      });
    }
  });

export const AdminCouponPatchSchema = z
  .object({
    is_active: z.boolean().optional(),
    description: safeText(1, 300).optional(),
    discount_type: z.enum(["percent", "flat"]).optional(),
    discount_value: z
      .number()
      .finite()
      .positive("discount_value must be greater than 0.")
      .max(1_000_000)
      .optional(),
    min_order_inr: z.number().finite().min(0).max(50_000_000).optional(),
    max_discount_inr: z
      .union([z.number().finite().min(0).max(50_000_000), z.null(), z.literal("")])
      .optional(),
    usage_limit: z
      .union([z.number().int().min(1).max(1_000_000), z.null(), z.literal("")])
      .optional(),
    expires_at: z.union([isoDateTimeOrDateSchema, z.null(), z.literal("")]).optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.discount_type === "percent" &&
      data.discount_value !== undefined &&
      data.discount_value > 100
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["discount_value"],
        message: "Percentage discount cannot exceed 100%.",
      });
    }
  });

export const AdminExpenseCreateSchema = z
  .object({
    expense_date: isoDateStringSchema.optional(),
    vendor_name: safeText(1, 160),
    category: z.enum([
      "Weaver / Karigar Payout",
      "Packaging & Luxury Boxes",
      "Marketing & Lookbook Shoot",
      "Logistics & Insurance",
      "Atelier Operations",
    ]),
    invoice_number: z
      .string()
      .transform((val) => sanitizePlainText(val, 80))
      .nullable()
      .optional(),
    amount_inr: z
      .number()
      .finite()
      .positive("amount_inr must be greater than 0.")
      .max(50_000_000),
    gst_input_credit_inr: z
      .number()
      .finite()
      .min(0)
      .max(50_000_000)
      .optional()
      .default(0),
    status: z.enum(["paid", "pending_approval"]).optional().default("paid"),
    notes: z
      .string()
      .transform((val) => sanitizePlainText(val, 500))
      .nullable()
      .optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.gst_input_credit_inr > data.amount_inr) {
      ctx.addIssue({
        code: "custom",
        path: ["gst_input_credit_inr"],
        message: "gst_input_credit_inr cannot exceed amount_inr.",
      });
    }
  });

const ManualInvoiceItemSchema = z
  .object({
    title: safeText(1, 200),
    sku: z
      .string()
      .transform((v) => sanitizePlainText(v, 60).toUpperCase())
      .optional(),
    qty: z.number().int().min(1).max(100),
    unit_price_inr: z
      .number()
      .finite()
      .positive("unit_price_inr must be greater than 0.")
      .max(50_000_000),
    gst_rate_percent: z.number().finite().min(0).max(28).optional().default(5),
  })
  .strict();

export const AdminInvoiceCreateSchema = z
  .object({
    doc_type: z.enum(["invoice", "quotation"]).optional().default("invoice"),
    invoice_number: z
      .string()
      .trim()
      .max(60)
      .regex(/^[A-Za-z0-9_-]*$/)
      .optional(),
    customer_name: safeText(1, 120),
    customer_phone: indianPhoneSchema,
    customer_email: z.union([z.literal(""), emailSchema]).optional().default(""),
    shipping_state: safeText(1, 100).optional().default("Maharashtra"),
    items: z
      .array(ManualInvoiceItemSchema)
      .min(1, "At least one line item is required.")
      .max(50),
    discount_inr: z.number().finite().min(0).max(50_000_000).optional().default(0),
    status: z.enum(["draft", "sent", "paid"]).optional().default("draft"),
    notes: safeText(0, 1000).optional().default(""),
  })
  .strict();

export const AdminReturnPatchSchema = z
  .object({
    id: entityIdSchema,
    status: z.enum([
      "requested",
      "approved",
      "pickup_scheduled",
      "completed",
      "rejected",
    ]),
  })
  .strict();

export const AdminCustomerActionSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("block_number"),
      phone: indianPhoneSchema,
      reason: optionalSafeText(300),
    })
    .strict(),
  z
    .object({
      action: z.literal("unblock_number"),
      id: entityIdSchema.optional(),
      phone: z.string().trim().max(24).optional(),
    })
    .strict()
    .superRefine((data, ctx) => {
      if (!data.id && !data.phone) {
        ctx.addIssue({
          code: "custom",
          message: "id or phone is required to unblock.",
        });
      }
    }),
  z
    .object({
      action: z.literal("resolve_enquiry"),
      id: entityIdSchema,
      status: z.enum(["open", "resolved"]).optional().default("resolved"),
    })
    .strict(),
  z
    .object({
      action: z.literal("delete_enquiry"),
      id: entityIdSchema,
    })
    .strict(),
  z
    .object({
      action: z.literal("delete_subscriber"),
      id: entityIdSchema,
    })
    .strict(),
  z
    .object({
      action: z.literal("delete_signin"),
      id: entityIdSchema,
    })
    .strict(),
  z
    .object({
      action: z.literal("delete_customer"),
      phone: z.string().trim().max(24).optional(),
      email: z.string().trim().max(254).optional(),
    })
    .strict()
    .superRefine((data, ctx) => {
      const hasPhone = Boolean(data.phone && data.phone.replace(/\D/g, "").length >= 10);
      const hasEmail = Boolean(data.email && data.email.includes("@"));
      if (!hasPhone && !hasEmail) {
        ctx.addIssue({
          code: "custom",
          message: "Valid customer phone or email is required.",
        });
      }
    }),
  z
    .object({
      action: z.literal("whatsapp_broadcast"),
      message: safeText(1, 1000),
      audience: z
        .enum(["all", "customers", "repeat", "enquiries"])
        .optional()
        .default("all"),
    })
    .strict(),
]);

export const AdminOrderPatchSchema = z
  .object({
    order_status: z
      .enum([
        "pending",
        "paid",
        "confirmed",
        "packed",
        "shipped",
        "delivered",
        "cancelled",
        "refunded",
      ])
      .optional(),
    cod_confirmation_status: z.enum(["confirmed", "cancelled"]).optional(),
    action: z.enum(["dispatch"]).optional(),
    provider: z
      .enum(["shiprocket", "shipmozo", "delhivery", "bluedart", "manual"])
      .optional(),
    awb_code: z
      .string()
      .trim()
      .max(64)
      .regex(/^[A-Za-z0-9_-]*$/, "AWB code must contain only letters, numbers, hyphens, or underscores.")
      .optional(),
    courier_name: optionalSafeText(80),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (
      data.order_status === undefined &&
      data.cod_confirmation_status === undefined &&
      data.action === undefined
    ) {
      ctx.addIssue({
        code: "custom",
        message:
          "Valid order_status, cod_confirmation_status, or action='dispatch' is required.",
      });
    }
  });

const ExchangePolicyPatchSchema = z
  .object({
    return_window_days: z.number().int().min(0).max(90).optional(),
    exchange_window_days: z.number().int().min(0).max(90).optional(),
    reverse_pickup_fee_inr: z.number().finite().min(0).max(10_000).optional(),
    free_exchange_note: optionalSafeText(400),
    refund_processing_days: z.number().int().min(0).max(60).optional(),
    eligibility_points: z.array(safeText(1, 600)).max(25).optional(),
    non_returnable_points: z.array(safeText(1, 600)).max(25).optional(),
    how_it_works_steps: z
      .array(
        z
          .object({
            title: safeText(1, 160),
            detail: safeText(1, 600),
          })
          .strict()
      )
      .max(12)
      .optional(),
    support_email: z.union([z.literal(""), emailSchema]).optional(),
    support_whatsapp: safeText(0, 40).optional(),
    last_updated_label: safeText(0, 60).optional(),
  })
  .strict();

const StoreCourierAccountSchema = z
  .object({
    enabled: z.boolean(),
    connected: z.boolean(),
    account_label: safeText(0, 120),
    tracking_url_template: optionalStrictSafeUrlOrEmptySchema.optional(),
  })
  .strict();

const StoreConfigPatchSchema = z
  .object({
    home_sections: z
      .array(
        z
          .object({
            id: z.enum([
              "hero",
              "ticker",
              "popular_categories",
              "featured_sarees",
              "video_reels",
              "craft_atelier",
              "occasion_curation",
              "lookbook",
              "assurance",
            ]),
            label: safeText(1, 100),
            enabled: z.boolean(),
            order: z.number().int().min(1).max(20),
          })
          .strict()
      )
      .max(12)
      .optional(),
    popular_categories: z
      .array(
        z
          .object({
            id: safeText(1, 60),
            title: safeText(1, 80),
            subtitle: safeText(0, 120),
            href: safeHrefSchema,
            imageUrl: mediaAssetUrlSchema,
            frameTint: z
              .string()
              .trim()
              .regex(/^#[0-9A-Fa-f]{6}$/, "Invalid frame color hex."),
            enabled: z.boolean(),
            order: z.number().int().min(1).max(30),
          })
          .strict()
      )
      .max(24)
      .optional(),
    reels: z
      .array(
        z
          .object({
            id: safeText(1, 60),
            title: safeText(1, 120),
            subtitle: safeText(0, 200),
            collectionSlug: safeText(1, 80),
            imageUrl: mediaAssetUrlSchema,
            videoUrl: z.union([z.null(), mediaAssetUrlSchema]),
            durationLabel: safeText(1, 20),
            enabled: z.boolean(),
          })
          .strict()
      )
      .max(20)
      .optional(),
    header_menu: z
      .array(
        z
          .object({
            id: safeText(1, 60),
            label: safeText(1, 60),
            href: safeHrefSchema,
            enabled: z.boolean(),
          })
          .strict()
      )
      .max(20)
      .optional(),
    footer_social: z
      .object({
        instagram: optionalSafeHrefOrEmptySchema.optional(),
        facebook: optionalSafeHrefOrEmptySchema.optional(),
        youtube: optionalSafeHrefOrEmptySchema.optional(),
        whatsapp: optionalSafeHrefOrEmptySchema.optional(),
      })
      .strict()
      .optional(),
    store_profile: z
      .object({
        logo_url: z.union([z.literal(""), mediaAssetUrlSchema]).optional(),
        brand_name: safeText(1, 80).optional(),
        brand_tagline: safeText(0, 140).optional(),
        brand_description: safeText(0, 500).optional(),
        legal_name: safeText(0, 160).optional(),
        gstin: safeText(0, 24).optional(),
        hsn_code: safeText(0, 24).optional(),
        address_line: safeText(0, 320).optional(),
        city_state: safeText(0, 140).optional(),
        pincode: safeText(0, 16).optional(),
        support_email: z.union([z.literal(""), emailSchema]).optional(),
        support_phone: safeText(0, 40).optional(),
        business_hours: safeText(0, 100).optional(),
        copyright_text: safeText(0, 240).optional(),
      })
      .strict()
      .optional(),
    home_showcase: z
      .object({
        eyebrow: safeText(0, 80).optional(),
        title: safeText(1, 140).optional(),
        max_items: z.number().int().min(1).max(50).optional(),
      })
      .strict()
      .optional(),
    seo: z
      .object({
        meta_title: safeText(0, 160).optional(),
        meta_description: safeText(0, 320).optional(),
        og_image_url: optionalStrictSafeUrlOrEmptySchema.optional(),
        robots_index: z.boolean().optional(),
      })
      .strict()
      .optional(),
    languages: z
      .object({
        default_lang: safeText(2, 10).optional(),
        enabled_languages: z.array(safeText(2, 10)).min(1).max(20).optional(),
        show_switcher: z.boolean().optional(),
      })
      .strict()
      .optional(),
    marketing: z
      .object({
        meta_pixel_enabled: z.boolean().optional(),
        meta_pixel_id: safeText(0, 40).optional(),
        meta_capi_enabled: z.boolean().optional(),
        instagram_shop_enabled: z.boolean().optional(),
        google_shopping_enabled: z.boolean().optional(),
        google_merchant_id: safeText(0, 60).optional(),
      })
      .strict()
      .optional(),
    whatsapp: z
      .object({
        broadcast_enabled: z.boolean().optional(),
        order_on_whatsapp_enabled: z.boolean().optional(),
        business_phone: safeText(0, 30).optional(),
        order_alerts_enabled: z.boolean().optional(),
        alert_phone: safeText(0, 30).optional(),
        customer_emails_enabled: z.boolean().optional(),
      })
      .strict()
      .optional(),
    payments: z
      .object({
        razorpay_enabled: z.boolean().optional(),
        upi_cod_to_prepaid_enabled: z.boolean().optional(),
        upi_prepaid_discount_inr: z
          .number()
          .finite()
          .min(0)
          .max(50_000)
          .optional(),
        upi_id: z
          .string()
          .trim()
          .max(120)
          .refine(
            (val) =>
              val === "" ||
              /^[a-zA-Z0-9._-]{2,80}@[a-zA-Z0-9.-]{2,40}$/.test(val),
            "Enter a valid UPI ID (e.g. gevariya19-7@okhdfcbank)."
          )
          .optional(),
        upi_payee_name: safeText(0, 100).optional(),
        upi_qr_image_url: optionalStrictSafeUrlOrEmptySchema.optional(),
        cod_enabled: z.boolean().optional(),
        cod_otp_required: z.boolean().optional(),
        cod_whatsapp_confirm_enabled: z.boolean().optional(),
      })
      .strict()
      .optional(),
    couriers: z
      .object({
        primary_provider: z
          .enum(["shipmozo", "shiprocket", "delhivery", "bluedart"])
          .optional(),
        shiprocket: StoreCourierAccountSchema.optional(),
        shipmozo: StoreCourierAccountSchema.optional(),
        delhivery: StoreCourierAccountSchema.optional(),
        bluedart: StoreCourierAccountSchema.optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export const AdminSettingsPatchSchema = z
  .object({
    active_theme_id: z
      .enum(["default", "diwali", "wedding", "navratri", "festive-sale"])
      .optional(),
    announcement_text: z
      .string()
      .transform((val) => sanitizePlainText(val, 300) || null)
      .nullable()
      .optional(),
    hero_headline: safeText(0, 200).optional(),
    hero_subheadline: safeText(0, 400).optional(),
    hero_media_url: z.union([z.literal(""), mediaAssetUrlSchema]).optional(),
    free_shipping_threshold_inr: z
      .number()
      .finite()
      .min(0)
      .max(1_000_000)
      .optional(),
    fall_pico_fee_inr: z.number().finite().min(0).max(100_000).optional(),
    blouse_stitching_fee_inr: z
      .number()
      .finite()
      .min(0)
      .max(100_000)
      .optional(),
    exchange_policy: ExchangePolicyPatchSchema.optional(),
    store_config: StoreConfigPatchSchema.optional(),
  })
  .strict();
