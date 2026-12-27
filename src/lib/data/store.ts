import {
  SEED_ACTIVITY_LOGS,
  SEED_ANALYTICS_EVENTS,
  SEED_BLOCKED_NUMBERS,
  SEED_COLLECTIONS,
  SEED_COUPONS,
  SEED_ENQUIRIES,
  SEED_EXPENSES,
  SEED_LEDGER,
  SEED_MANUAL_INVOICES,
  SEED_ORDERS,
  SEED_PRODUCTS,
  SEED_RETURN_REQUESTS,
  SEED_REVIEWS,
  SEED_SITE_SETTINGS,
  SEED_SUBSCRIBERS,
  mergeExchangePolicyDefaults,
  mergeStoreConfigDefaults,
  withSiteSettingsDefaults,
} from "@/data/seed";
import { extractPhoneLast10 } from "@/lib/auth/customer-session";
import { isValidUuid } from "@/lib/security/sanitize";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  isDemoModeAllowed,
  isPublicStoreFallbackAllowed,
  isSupabaseAdminConfigured,
  isSupabaseConfigured,
} from "@/lib/supabase/config";
import {
  DatabaseSetupError,
  formatSupabaseMutationError,
  isMissingSchemaError,
  isPermissionDeniedError,
  type DatabaseHealthStatus,
} from "@/lib/supabase/errors";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  AccountingLedgerEntry,
  AdminActivityLog,
  AnalyticsEvent,
  BlockedNumber,
  BusinessExpense,
  Collection,
  Coupon,
  CustomerEnquiry,
  ManualInvoice,
  NewsletterSubscriber,
  Order,
  Product,
  Profile,
  ReturnExchangeRequest,
  Review,
  SiteSettings,
  StoreConfig,
} from "@/types/database";

// In-memory store shared on globalThis across Turbopack server/API chunks
function createInitialDemoStore() {
  return {
    siteSettings: structuredClone(SEED_SITE_SETTINGS),
    collections: structuredClone(SEED_COLLECTIONS),
    products: structuredClone(SEED_PRODUCTS),
    coupons: structuredClone(SEED_COUPONS),
    reviews: structuredClone(SEED_REVIEWS),
    orders: structuredClone(SEED_ORDERS),
    ledger: structuredClone(SEED_LEDGER),
    expenses: structuredClone(SEED_EXPENSES),
    analytics: structuredClone(SEED_ANALYTICS_EVENTS),
    returnRequests: structuredClone(SEED_RETURN_REQUESTS),
    manualInvoices: structuredClone(SEED_MANUAL_INVOICES),
    enquiries: structuredClone(SEED_ENQUIRIES),
    subscribers: structuredClone(SEED_SUBSCRIBERS),
    blockedNumbers: structuredClone(SEED_BLOCKED_NUMBERS),
    activityLogs: structuredClone(SEED_ACTIVITY_LOGS),
  };
}

type JivDemoStore = ReturnType<typeof createInitialDemoStore>;

const globalForDemo = globalThis as typeof globalThis & {
  __jivDemoStore?: JivDemoStore;
};

const demoStore: JivDemoStore =
  globalForDemo.__jivDemoStore ??
  (globalForDemo.__jivDemoStore = createInitialDemoStore());

function mergePartialStoreConfig(
  current: StoreConfig,
  patch: Partial<StoreConfig>
): StoreConfig {
  return mergeStoreConfigDefaults({
    ...current,
    ...patch,
    footer_social: patch.footer_social
      ? { ...current.footer_social, ...patch.footer_social }
      : current.footer_social,
    store_profile: patch.store_profile
      ? { ...current.store_profile, ...patch.store_profile }
      : current.store_profile,
    home_showcase: patch.home_showcase
      ? { ...current.home_showcase, ...patch.home_showcase }
      : current.home_showcase,
    seo: patch.seo ? { ...current.seo, ...patch.seo } : current.seo,
    languages: patch.languages
      ? { ...current.languages, ...patch.languages }
      : current.languages,
    marketing: patch.marketing
      ? { ...current.marketing, ...patch.marketing }
      : current.marketing,
    whatsapp: patch.whatsapp
      ? { ...current.whatsapp, ...patch.whatsapp }
      : current.whatsapp,
    payments: patch.payments
      ? { ...current.payments, ...patch.payments }
      : current.payments,
    couriers: patch.couriers
      ? {
          primary_provider:
            patch.couriers.primary_provider ?? current.couriers.primary_provider,
          shiprocket: {
            ...current.couriers.shiprocket,
            ...patch.couriers.shiprocket,
          },
          shipmozo: {
            ...current.couriers.shipmozo,
            ...patch.couriers.shipmozo,
          },
          delhivery: {
            ...current.couriers.delhivery,
            ...patch.couriers.delhivery,
          },
          bluedart: {
            ...current.couriers.bluedart,
            ...patch.couriers.bluedart,
          },
        }
      : current.couriers,
  });
}

export async function checkDatabaseHealth(): Promise<DatabaseHealthStatus> {
  const fixSqlPath = "supabase/migrations/002_repair_grants_and_site_settings.sql";

  if (!isSupabaseConfigured()) {
    return {
      ok: false,
      code: "ENV_MISSING",
      message:
        "Supabase public environment variables (NEXT_PUBLIC_SUPABASE_URL / ANON_KEY) are not configured.",
      requiresGrantMigration: false,
      fixSqlPath,
    };
  }

  if (!isSupabaseAdminConfigured()) {
    return {
      ok: false,
      code: "SERVICE_ROLE_MISSING",
      message:
        "SUPABASE_SERVICE_ROLE_KEY is not configured in environment variables, so Admin writes cannot bypass RLS.",
      requiresGrantMigration: false,
      fixSqlPath,
    };
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return {
      ok: false,
      code: "ADMIN_CLIENT_UNAVAILABLE",
      message: "Supabase admin client could not be initialized.",
      requiresGrantMigration: false,
      fixSqlPath,
    };
  }

  const { error } = await admin
    .from("site_settings")
    .select("id, store_config, exchange_policy")
    .eq("id", "global")
    .limit(1);

  if (error) {
    const needsSql = isPermissionDeniedError(error) || isMissingSchemaError(error);
    return {
      ok: false,
      code: error.code ?? null,
      message: formatSupabaseMutationError(
        error,
        "Supabase database access failed."
      ),
      requiresGrantMigration: needsSql,
      fixSqlPath,
    };
  }

  return {
    ok: true,
    code: null,
    message: null,
    requiresGrantMigration: false,
    fixSqlPath,
  };
}

export async function getSiteSettings(): Promise<SiteSettings> {
  if (!isSupabaseConfigured()) {
    return isPublicStoreFallbackAllowed()
      ? withSiteSettingsDefaults(demoStore.siteSettings)
      : withSiteSettingsDefaults(null);
  }

  const admin = createSupabaseAdminClient();
  if (admin) {
    const { data, error } = await admin
      .from("site_settings")
      .select("*")
      .eq("id", "global")
      .maybeSingle();

    if (!error && data) {
      return withSiteSettingsDefaults(data as Partial<SiteSettings>);
    }
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return withSiteSettingsDefaults(null);

  const { data } = await supabase
    .from("site_settings")
    .select("*")
    .eq("id", "global")
    .maybeSingle();

  return withSiteSettingsDefaults(data as Partial<SiteSettings> | null);
}

export async function updateSiteSettings(
  patch: Partial<SiteSettings>
): Promise<SiteSettings> {
  if (!isSupabaseConfigured()) {
    throw new DatabaseSetupError(
      "Supabase environment variables (NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY) are not configured.",
      { code: "ENV_MISSING" }
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    throw new DatabaseSetupError(
      "SUPABASE_SERVICE_ROLE_KEY is missing in environment variables.",
      { code: "SERVICE_ROLE_MISSING" }
    );
  }

  const { data: existingRow, error: readError } = await admin
    .from("site_settings")
    .select("*")
    .eq("id", "global")
    .maybeSingle();

  if (readError) {
    const needsSql =
      isPermissionDeniedError(readError) || isMissingSchemaError(readError);
    throw new DatabaseSetupError(
      formatSupabaseMutationError(readError, "Unable to read site_settings."),
      {
        code: readError.code ?? null,
        requiresGrantMigration: needsSql,
      }
    );
  }

  const current = withSiteSettingsDefaults(
    existingRow as Partial<SiteSettings> | null
  );

  const fullRow = {
    id: "global",
    active_theme_id:
      patch.active_theme_id !== undefined
        ? patch.active_theme_id
        : current.active_theme_id,
    announcement_text:
      patch.announcement_text !== undefined
        ? patch.announcement_text
        : current.announcement_text,
    hero_headline:
      patch.hero_headline !== undefined
        ? patch.hero_headline
        : current.hero_headline,
    hero_subheadline:
      patch.hero_subheadline !== undefined
        ? patch.hero_subheadline
        : current.hero_subheadline,
    hero_media_url:
      patch.hero_media_url !== undefined
        ? patch.hero_media_url
        : current.hero_media_url,
    free_shipping_threshold_inr:
      patch.free_shipping_threshold_inr !== undefined
        ? patch.free_shipping_threshold_inr
        : current.free_shipping_threshold_inr,
    fall_pico_fee_inr:
      patch.fall_pico_fee_inr !== undefined
        ? patch.fall_pico_fee_inr
        : current.fall_pico_fee_inr,
    blouse_stitching_fee_inr:
      patch.blouse_stitching_fee_inr !== undefined
        ? patch.blouse_stitching_fee_inr
        : current.blouse_stitching_fee_inr,
    exchange_policy:
      patch.exchange_policy !== undefined
        ? mergeExchangePolicyDefaults({
            ...current.exchange_policy,
            ...patch.exchange_policy,
          })
        : mergeExchangePolicyDefaults(current.exchange_policy),
    store_config:
      patch.store_config !== undefined
        ? mergePartialStoreConfig(
            mergeStoreConfigDefaults(current.store_config),
            patch.store_config
          )
        : mergeStoreConfigDefaults(current.store_config),
  };

  const { data, error } = await admin
    .from("site_settings")
    .upsert(fullRow, { onConflict: "id" })
    .select("*")
    .single();

  if (error) {
    const needsSql =
      isPermissionDeniedError(error) || isMissingSchemaError(error);
    throw new DatabaseSetupError(
      formatSupabaseMutationError(error, "Failed to update site settings."),
      {
        code: error.code ?? null,
        requiresGrantMigration: needsSql,
      }
    );
  }

  return withSiteSettingsDefaults(data as Partial<SiteSettings>);
}

export async function getCollections(): Promise<Collection[]> {
  if (!isSupabaseConfigured()) {
    if (!isPublicStoreFallbackAllowed()) return [];
    return [...demoStore.collections].sort(
      (a, b) => a.display_order - b.display_order
    );
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];

  const { data } = await supabase
    .from("collections")
    .select("*")
    .order("display_order", { ascending: true });

  return (data as Collection[] | null) ?? [];
}

const PUBLIC_PRODUCT_SELECT =
  "*, variants:product_variants(id, product_id, sku, color_name, color_hex, price_inr, compare_at_price_inr, stock_qty, primary_image, secondary_image, detail_images, preview_video_url, is_default), collection:collections(slug, name)" as const;

const INTERNAL_PRODUCT_SELECT =
  "*, variants:product_variants(*), collection:collections(slug, name)" as const;

type SupabaseServerClient = NonNullable<
  Awaited<ReturnType<typeof createSupabaseServerClient>>
>;

function sanitizeProduct(
  product: Product,
  includeInternal?: boolean
): Product {
  if (includeInternal) return product;
  return {
    ...product,
    variants: product.variants.map((variant) => {
      const publicVariant = { ...variant };
      delete publicVariant.cogs_inr;
      return publicVariant;
    }),
  };
}

function mapSupabaseProductRow(
  row: Record<string, unknown>,
  includeInternal?: boolean
): Product {
  const col = row.collection as { slug?: string; name?: string } | null;
  return sanitizeProduct(
    {
      ...(row as unknown as Product),
      collection_slug: col?.slug,
      collection_name: col?.name,
    },
    includeInternal
  );
}

async function fetchSupabaseProducts(
  supabase: SupabaseServerClient,
  options?: {
    slug?: string;
    includeInactive?: boolean;
    includeInternal?: boolean;
  }
): Promise<Product[]> {
  let rows: Record<string, unknown>[] | null = null;

  if (options?.includeInternal) {
    let query = supabase
      .from("products")
      .select(INTERNAL_PRODUCT_SELECT)
      .order("created_at", { ascending: false });
    if (options.slug) query = query.eq("slug", options.slug);
    if (!options.includeInactive) query = query.eq("is_active", true);
    const { data } = await query;
    rows = data as Record<string, unknown>[] | null;
  } else {
    let query = supabase
      .from("products")
      .select(PUBLIC_PRODUCT_SELECT)
      .order("created_at", { ascending: false });
    if (options?.slug) query = query.eq("slug", options.slug);
    if (!options?.includeInactive) query = query.eq("is_active", true);
    const { data } = await query;
    rows = data as Record<string, unknown>[] | null;
  }

  if (!rows) return [];
  return rows.map((row) => mapSupabaseProductRow(row, options?.includeInternal));
}

export async function getProducts(options?: {
  collectionSlug?: string;
  includeInactive?: boolean;
  includeInternal?: boolean;
}): Promise<Product[]> {
  const getDemoProducts = () => {
    if (!isPublicStoreFallbackAllowed()) return [];
    return demoStore.products
      .filter((p) => {
        if (!options?.includeInactive && !p.is_active) return false;
        if (
          options?.collectionSlug &&
          p.collection_slug?.toLowerCase() !==
            options.collectionSlug.toLowerCase()
        ) {
          return false;
        }
        return true;
      })
      .map((p) => sanitizeProduct(p, options?.includeInternal));
  };

  if (!isSupabaseConfigured()) {
    return getDemoProducts();
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];

  const mapped = await fetchSupabaseProducts(supabase, {
    includeInactive: options?.includeInactive,
    includeInternal: options?.includeInternal,
  });

  if (options?.collectionSlug) {
    const targetSlug = options.collectionSlug.toLowerCase();
    return mapped.filter(
      (p) => p.collection_slug?.toLowerCase() === targetSlug
    );
  }
  return mapped;
}

export async function getProductBySlug(
  slug: string,
  options?: {
    includeInactive?: boolean;
    includeInternal?: boolean;
  }
): Promise<Product | null> {
  const getDemoProduct = () => {
    if (!isPublicStoreFallbackAllowed()) return null;
    const found =
      demoStore.products.find(
        (p) => p.slug === slug && (options?.includeInactive || p.is_active)
      ) ?? null;
    return found ? sanitizeProduct(found, options?.includeInternal) : null;
  };

  if (!isSupabaseConfigured()) {
    return getDemoProduct();
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) return null;

  const rows = await fetchSupabaseProducts(supabase, {
    slug,
    includeInactive: options?.includeInactive,
    includeInternal: options?.includeInternal,
  });

  return rows[0] ?? null;
}

export async function getProductReviews(productId: string): Promise<Review[]> {
  if (!isSupabaseConfigured()) {
    if (!isPublicStoreFallbackAllowed()) return [];
    return demoStore.reviews.filter((r) => r.product_id === productId);
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("reviews")
    .select("*")
    .eq("product_id", productId)
    .order("created_at", { ascending: false });
  return (data as Review[] | null) ?? [];
}

export async function getCoupons(): Promise<Coupon[]> {
  if (!isSupabaseConfigured()) {
    if (!isPublicStoreFallbackAllowed()) return [];
    return demoStore.coupons;
  }
  const supabase = await createSupabaseServerClient();
  if (!supabase) return [];
  const { data } = await supabase.from("coupons").select("*");
  return (data as Coupon[] | null) ?? [];
}

export async function getOrders(): Promise<Order[]> {
  if (!isSupabaseConfigured()) {
    if (!isDemoModeAllowed()) return [];
    return [...demoStore.orders].sort((a, b) =>
      b.created_at.localeCompare(a.created_at)
    );
  }
  const admin = createSupabaseAdminClient();
  if (!admin) return [];
  const { data } = await admin
    .from("orders")
    .select("*, items:order_items(*), shipment:shipments(*)")
    .order("created_at", { ascending: false });
  return (data as Order[] | null) ?? [];
}

/**
 * Fetches orders belonging to a verified customer identity strictly at query/store
 * level using verified user_id and/or verified customer_phone last-10 digits.
 * Never matches unverified shipping_address.phone alone.
 */
export async function getOrdersForVerifiedCustomer(params: {
  userId?: string | null;
  verifiedPhoneLast10?: string | null;
  verifiedEmail?: string | null;
}): Promise<Order[]> {
  const safeUserId =
    typeof params.userId === "string" && isValidUuid(params.userId)
      ? params.userId.trim()
      : null;

  const rawLast10 =
    typeof params.verifiedPhoneLast10 === "string"
      ? params.verifiedPhoneLast10.trim()
      : "";
  const safeLast10 = /^\d{10}$/.test(rawLast10) ? rawLast10 : null;

  const rawEmail =
    typeof params.verifiedEmail === "string"
      ? params.verifiedEmail.trim().toLowerCase()
      : "";
  const safeEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)
    ? rawEmail
    : null;

  if (!safeUserId && !safeLast10 && !safeEmail) {
    return [];
  }

  const matchesVerifiedOwner = (order: Order): boolean => {
    if (safeUserId && order.user_id && order.user_id === safeUserId) {
      return true;
    }
    if (safeLast10 && extractPhoneLast10(order.customer_phone) === safeLast10) {
      return true;
    }
    if (
      safeEmail &&
      (order.customer_email ?? "").trim().toLowerCase() === safeEmail
    ) {
      return true;
    }
    return false;
  };

  if (!isSupabaseConfigured()) {
    if (!isPublicStoreFallbackAllowed()) return [];
    return demoStore.orders
      .filter(matchesVerifiedOwner)
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return [];

  let query = admin
    .from("orders")
    .select("*, items:order_items(*), shipment:shipments(*)")
    .order("created_at", { ascending: false });

  const orClauses: string[] = [];
  if (safeUserId) {
    orClauses.push(`user_id.eq.${safeUserId}`);
  }
  if (safeLast10) {
    const e164 = `+91${safeLast10}`;
    const spaced = `+91 ${safeLast10.slice(0, 5)} ${safeLast10.slice(5)}`;
    const withZero = `0${safeLast10}`;
    orClauses.push(
      `customer_phone.eq.${e164}`,
      `customer_phone.eq.${spaced}`,
      `customer_phone.eq.${safeLast10}`,
      `customer_phone.eq.${withZero}`
    );
  }
  if (safeEmail) {
    orClauses.push(`customer_email.ilike.${safeEmail}`);
  }

  query = query.or(orClauses.join(","));

  const { data } = await query;
  const rows = (data as Order[] | null) ?? [];
  return rows.filter(matchesVerifiedOwner);
}

export async function getOrderByNumber(
  orderNumber: string
): Promise<Order | null> {
  const cleanedUpper =
    typeof orderNumber === "string" ? orderNumber.trim().toUpperCase() : "";
  if (!cleanedUpper) return null;

  if (!isSupabaseConfigured()) {
    if (!isPublicStoreFallbackAllowed()) return null;
    return (
      demoStore.orders.find(
        (o) => o.order_number.toUpperCase() === cleanedUpper
      ) ?? null
    );
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return null;
  const { data } = await admin
    .from("orders")
    .select("*, items:order_items(*), shipment:shipments(*)")
    .eq("order_number", cleanedUpper)
    .maybeSingle();
  return (data as Order | null) ?? null;
}

export async function getLedgerEntries(): Promise<AccountingLedgerEntry[]> {
  if (!isSupabaseConfigured()) {
    if (!isDemoModeAllowed()) return [];
    return [...demoStore.ledger].sort((a, b) =>
      b.entry_date.localeCompare(a.entry_date)
    );
  }
  const admin = createSupabaseAdminClient();
  if (!admin) return [];
  const { data } = await admin
    .from("accounting_ledger")
    .select("*")
    .order("entry_date", { ascending: false });
  return (data as AccountingLedgerEntry[] | null) ?? [];
}

export async function getExpenses(): Promise<BusinessExpense[]> {
  if (!isSupabaseConfigured()) {
    if (!isDemoModeAllowed()) return [];
    return [...demoStore.expenses].sort((a, b) =>
      b.expense_date.localeCompare(a.expense_date)
    );
  }
  const admin = createSupabaseAdminClient();
  if (!admin) return [];
  const { data } = await admin
    .from("business_expenses")
    .select("*")
    .order("expense_date", { ascending: false });
  return (data as BusinessExpense[] | null) ?? [];
}

export async function getAnalyticsEvents(): Promise<AnalyticsEvent[]> {
  if (!isSupabaseConfigured()) {
    if (!isDemoModeAllowed()) return [];
    return demoStore.analytics;
  }
  const admin = createSupabaseAdminClient();
  if (!admin) return [];
  const { data } = await admin
    .from("analytics_events")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(5000);
  return (data as AnalyticsEvent[] | null) ?? [];
}

export async function getReturnRequests(): Promise<ReturnExchangeRequest[]> {
  if (!isSupabaseConfigured()) {
    if (!isDemoModeAllowed()) return [];
    return [...demoStore.returnRequests].sort((a, b) =>
      b.created_at.localeCompare(a.created_at)
    );
  }
  const admin = createSupabaseAdminClient();
  if (!admin) return [];
  const { data } = await admin
    .from("return_requests")
    .select("*")
    .order("created_at", { ascending: false });
  return (data as ReturnExchangeRequest[] | null) ?? [];
}

export async function getManualInvoices(): Promise<ManualInvoice[]> {
  if (!isSupabaseConfigured()) {
    if (!isDemoModeAllowed()) return [];
    return [...demoStore.manualInvoices].sort((a, b) =>
      b.created_at.localeCompare(a.created_at)
    );
  }
  const admin = createSupabaseAdminClient();
  if (!admin) return [];
  const { data } = await admin
    .from("manual_invoices")
    .select("*")
    .order("created_at", { ascending: false });
  return (data as ManualInvoice[] | null) ?? [];
}

export async function getCustomerEnquiries(): Promise<CustomerEnquiry[]> {
  if (!isSupabaseConfigured()) {
    if (!isDemoModeAllowed()) return [];
    return [...demoStore.enquiries].sort((a, b) =>
      b.created_at.localeCompare(a.created_at)
    );
  }
  const admin = createSupabaseAdminClient();
  if (!admin) return [];
  const { data } = await admin
    .from("customer_enquiries")
    .select("*")
    .order("created_at", { ascending: false });
  return (data as CustomerEnquiry[] | null) ?? [];
}

export async function getNewsletterSubscribers(): Promise<
  NewsletterSubscriber[]
> {
  if (!isSupabaseConfigured()) {
    if (!isDemoModeAllowed()) return [];
    return [...demoStore.subscribers].sort((a, b) =>
      b.created_at.localeCompare(a.created_at)
    );
  }
  const admin = createSupabaseAdminClient();
  if (!admin) return [];
  const { data } = await admin
    .from("newsletter_subscribers")
    .select("*")
    .order("created_at", { ascending: false });
  return (data as NewsletterSubscriber[] | null) ?? [];
}

export async function getBlockedNumbers(): Promise<BlockedNumber[]> {
  if (!isSupabaseConfigured()) {
    if (!isPublicStoreFallbackAllowed()) return [];
    return [...demoStore.blockedNumbers].sort((a, b) =>
      b.blocked_at.localeCompare(a.blocked_at)
    );
  }
  const admin = createSupabaseAdminClient();
  if (!admin) return [];
  const { data } = await admin
    .from("blocked_numbers")
    .select("*")
    .order("blocked_at", { ascending: false });
  return (data as BlockedNumber[] | null) ?? [];
}

export async function getActivityLogs(): Promise<AdminActivityLog[]> {
  if (!isSupabaseConfigured()) {
    if (!isDemoModeAllowed()) return [];
    return [...demoStore.activityLogs].sort((a, b) =>
      b.created_at.localeCompare(a.created_at)
    );
  }
  const admin = createSupabaseAdminClient();
  if (!admin) return [];
  const { data } = await admin
    .from("admin_activity_logs")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);
  return (data as AdminActivityLog[] | null) ?? [];
}

export async function getStaffProfiles(): Promise<Profile[]> {
  if (!isSupabaseConfigured()) {
    return [];
  }
  const admin = createSupabaseAdminClient();
  if (!admin) return [];
  const { data } = await admin
    .from("profiles")
    .select("*")
    .in("role", ["admin", "accountant", "merchandiser"])
    .order("created_at", { ascending: true });
  return (data as Profile[] | null) ?? [];
}

export async function recordAdminActivity(input: {
  actor_email: string;
  action: string;
  section: string;
  detail: string;
}): Promise<AdminActivityLog> {
  const entry: AdminActivityLog = {
    id: `act-${crypto.randomUUID()}`,
    actor_email: input.actor_email,
    action: input.action,
    section: input.section,
    detail: input.detail,
    created_at: new Date().toISOString(),
  };

  if (!isSupabaseConfigured()) {
    if (isDemoModeAllowed()) {
      demoStore.activityLogs.unshift(entry);
    }
    return entry;
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return entry;

  const { data, error } = await admin
    .from("admin_activity_logs")
    .insert({
      actor_email: input.actor_email,
      action: input.action,
      section: input.section,
      detail: input.detail,
    })
    .select("*")
    .single();

  if (error || !data) {
    return entry;
  }

  return data as AdminActivityLog;
}

export function getDemoStoreMutable() {
  return demoStore;
}

/**
 * Resolves a product's target collection_id to a valid Postgres UUID row in
 * Supabase `collections`. Prevents 22P02 UUID cast errors when legacy or preset
 * IDs (e.g. `col-bridal`) or slugs are submitted before collections are seeded.
 */
export async function resolveOrSeedSupabaseCollectionId(
  admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>,
  rawCollectionId: string,
  rawCollectionSlug?: string,
  fallbackCollectionName?: string
): Promise<{
  collectionId: string | null;
  seeded?: boolean;
  errorMessage?: string;
}> {
  const trimmedId = rawCollectionId.trim();

  if (isValidUuid(trimmedId)) {
    const { data: row, error } = await admin
      .from("collections")
      .select("id")
      .eq("id", trimmedId)
      .maybeSingle();

    if (error) {
      return {
        collectionId: null,
        errorMessage: formatSupabaseMutationError(
          error,
          "Failed to verify collection."
        ),
      };
    }
    if (row?.id) {
      return { collectionId: row.id as string };
    }
  }

  const candidateSlug = (
    rawCollectionSlug?.trim() ||
    trimmedId.replace(/^col-/, "")
  )
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/^-+|-+$/g, "");

  if (candidateSlug) {
    const { data: bySlug, error: slugErr } = await admin
      .from("collections")
      .select("id")
      .eq("slug", candidateSlug)
      .maybeSingle();

    if (slugErr) {
      return {
        collectionId: null,
        errorMessage: formatSupabaseMutationError(
          slugErr,
          "Failed to verify collection."
        ),
      };
    }
    if (bySlug?.id) {
      return { collectionId: bySlug.id as string };
    }

    const seedMatch = SEED_COLLECTIONS.find(
      (c) => c.id === trimmedId || c.slug === candidateSlug
    );
    if (seedMatch) {
      const { data: upserted, error: upsertErr } = await admin
        .from("collections")
        .upsert(
          {
            slug: seedMatch.slug,
            name: seedMatch.name,
            subtitle: seedMatch.subtitle,
            description: seedMatch.description,
            hero_image: seedMatch.hero_image,
            display_order: seedMatch.display_order,
            is_featured: seedMatch.is_featured,
          },
          { onConflict: "slug" }
        )
        .select("id")
        .single();

      if (upsertErr || !upserted?.id) {
        return {
          collectionId: null,
          errorMessage: formatSupabaseMutationError(
            upsertErr,
            "Failed to initialize collection."
          ),
        };
      }
      return { collectionId: upserted.id as string, seeded: true };
    }

    const settings = await getSiteSettings().catch(() => null);
    const matchingPoster = settings?.store_config?.popular_categories?.find(
      (poster) =>
        poster.href
          ?.trim()
          .replace(/\/+$/, "")
          .toLowerCase() === `/collections/${candidateSlug}`
    );
    const matchingMenu = settings?.store_config?.header_menu?.find(
      (item) =>
        item.href
          ?.trim()
          .replace(/\/+$/, "")
          .toLowerCase() === `/collections/${candidateSlug}`
    );

    if (matchingPoster || matchingMenu || fallbackCollectionName?.trim()) {
      const displayTitle =
        matchingPoster?.title?.trim() ||
        matchingMenu?.label?.trim() ||
        fallbackCollectionName?.trim() ||
        candidateSlug
          .split("-")
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(" ");

      const { data: upserted, error: upsertErr } = await admin
        .from("collections")
        .upsert(
          {
            slug: candidateSlug,
            name: displayTitle,
            subtitle: matchingPoster?.subtitle?.trim() || "Curated Handloom Edit",
            description: `Curated ${displayTitle} sarees crafted by master weavers.`,
            hero_image:
              matchingPoster?.imageUrl?.trim() ||
              "https://images.unsplash.com/photo-1610030469983-98e550d6193c?auto=format&fit=crop&w=1400&q=85",
            display_order: 20,
            is_featured: true,
          },
          { onConflict: "slug" }
        )
        .select("id")
        .single();

      if (upsertErr || !upserted?.id) {
        return {
          collectionId: null,
          errorMessage: formatSupabaseMutationError(
            upsertErr,
            "Failed to create category."
          ),
        };
      }
      return { collectionId: upserted.id as string, seeded: true };
    }
  }

  return { collectionId: null };
}
