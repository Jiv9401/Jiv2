import type { CustomerAuthCapabilities } from "@/lib/auth/customer-otp-providers";
import { extractPhoneLast10 } from "@/lib/auth/customer-session";
import type { DatabaseHealthStatus } from "@/lib/supabase/errors";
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
  Shipment,
  SignedInCustomerRecord,
  SiteSettings,
  UserRole,
} from "@/types/database";

export type AnalyticsWindowDays = 7 | 30 | 60;

export interface AdminDashboardUser {
  id: string | null;
  email: string | null;
  fullName: string | null;
  role: UserRole;
}

export interface AdminDashboardKpis {
  grossRevenueInr: number;
  totalDiscountsInr: number;
  netTaxableSalesInr: number;
  cogsInr: number;
  grossMarginInr: number;
  grossMarginPct: number;
  gatewayFeesInr: number;
  courierExpensesInr: number;
  operatingExpensesInr: number;
  netProfitInr: number;
  netProfitPct: number;
  avgOrderValueInr: number;
  paidOrdersCount: number;
  pendingOrdersCount: number;
  todaysOrdersCount: number;
  pendingCodInr: number;
  pendingCodCount: number;
  delivered30dCount: number;
  rtoRate30dPct: number;
}

export interface AdminDashboardGstSummary {
  outputCgstInr: number;
  outputSgstInr: number;
  outputIgstInr: number;
  totalOutputGstInr: number;
  inputTaxCreditInr: number;
  netGstPayableInr: number;
}

export interface AdminDashboardFunnel {
  pageViews: number;
  productViews: number;
  addToBag: number;
  beginCheckout: number;
  purchases: number;
  conversionRatePct: number;
}

export interface AdminTrafficSourceItem {
  source: string;
  medium: string;
  campaign: string;
  clickIdTag: string;
  referrer: string;
  visitors: number;
  orders: number;
  conversionPct: number;
  revenueInr: number;
}

export interface AdminDeviceBreakdownItem {
  device: "mobile" | "tablet" | "desktop";
  label: string;
  visitors: number;
  sharePct: number;
}

export interface AdminDailyTrendItem {
  date: string;
  visitors: number;
  pageViews: number;
  orders: number;
  conversionPct: number;
  revenueInr: number;
}

export interface AdminLandingPageItem {
  path: string;
  views: number;
  visitors: number;
}

export interface AdminLocationBreakdownItem {
  location: string;
  visitors: number;
  orders: number;
  revenueInr: number;
}

export interface AdminPaymentBreakdownItem {
  method: "razorpay" | "upi_prepaid" | "cod";
  label: string;
  orders: number;
  sharePct: number;
  revenueInr: number;
}

export interface AdminWindowFunnel {
  visitors: number;
  productViewVisitors: number;
  addToBagVisitors: number;
  beginCheckoutVisitors: number;
  ordersCompleted: number;
  viewToBagPct: number;
  bagToCheckoutPct: number;
  checkoutToOrderPct: number;
  checkoutAbandonmentPct: number;
}

export interface AdminMostViewedProductItem {
  productId: string;
  title: string;
  slug: string;
  collectionName: string;
  views: number;
  addToBag: number;
  purchases: number;
  imageUrl: string;
}

export interface AdminWindowAnalytics {
  days: AnalyticsWindowDays;
  visitors: number;
  sessions: number;
  pageViews: number;
  newVisitors: number;
  returningVisitors: number;
  todayVisitors: number;
  todayOrders: number;
  todayConversionPct: number;
  ordersCount: number;
  conversionRatePct: number;
  avgOrderValueInr: number;
  revenueInr: number;
  windowFunnel: AdminWindowFunnel;
  deviceBreakdown: AdminDeviceBreakdownItem[];
  dailyTrend: AdminDailyTrendItem[];
  topLandingPages: AdminLandingPageItem[];
  topLocations: AdminLocationBreakdownItem[];
  paymentBreakdown: AdminPaymentBreakdownItem[];
  trafficSources: AdminTrafficSourceItem[];
  mostViewedProducts: AdminMostViewedProductItem[];
}

export interface AdminTopProductItem {
  productId: string;
  title: string;
  slug: string;
  sku: string;
  collectionName: string;
  unitsSold: number;
  revenueInr: number;
  imageUrl: string;
}

export interface AdminRepeatCustomerItem {
  key: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  ordersCount: number;
  lifetimeValueInr: number;
  lastOrderDate: string;
  lastOrderNumber: string;
}

export interface AdminCustomerRecord {
  key: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  city: string;
  state: string;
  ordersCount: number;
  lifetimeValueInr: number;
  lastOrderDate: string;
  lastOrderNumber: string;
  isBlocked: boolean;
}

export interface AdminCollectionBreakdownItem {
  collectionName: string;
  revenueInr: number;
  unitsSold: number;
}

export interface AdminLowStockVariantItem {
  productId: string;
  productTitle: string;
  sku: string;
  colorName: string;
  stockQty: number;
}

export interface AdminDashboardPayload {
  mode: "supabase" | "demo";
  user: AdminDashboardUser;
  generatedAt: string;
  analyticsDays: AnalyticsWindowDays;
  kpis: AdminDashboardKpis;
  gstSummary: AdminDashboardGstSummary;
  funnel: AdminDashboardFunnel;
  windowAnalytics: AdminWindowAnalytics;
  topProducts30d: AdminTopProductItem[];
  repeatCustomers: AdminRepeatCustomerItem[];
  customerRecords: AdminCustomerRecord[];
  collectionBreakdown: AdminCollectionBreakdownItem[];
  lowStockVariants: AdminLowStockVariantItem[];
  orders: Order[];
  ledger: AccountingLedgerEntry[];
  expenses: BusinessExpense[];
  analytics: AnalyticsEvent[];
  products: Product[];
  collections: Collection[];
  coupons: Coupon[];
  settings: SiteSettings;
  invoices: ManualInvoice[];
  returnRequests: ReturnExchangeRequest[];
  enquiries: CustomerEnquiry[];
  subscribers: NewsletterSubscriber[];
  blockedNumbers: BlockedNumber[];
  signedInCustomers: SignedInCustomerRecord[];
  activityLogs: AdminActivityLog[];
  staffProfiles: Profile[];
  dbHealth?: DatabaseHealthStatus;
  authCapabilities?: CustomerAuthCapabilities;
}

export interface BuildAdminDashboardInput {
  orders: Order[];
  ledger: AccountingLedgerEntry[];
  expenses: BusinessExpense[];
  analytics: AnalyticsEvent[];
  products: Product[];
  collections: Collection[];
  coupons: Coupon[];
  settings: SiteSettings;
  mode: "supabase" | "demo";
  user: AdminDashboardUser;
  analyticsDays?: AnalyticsWindowDays;
  invoices?: ManualInvoice[];
  returnRequests?: ReturnExchangeRequest[];
  enquiries?: CustomerEnquiry[];
  subscribers?: NewsletterSubscriber[];
  blockedNumbers?: BlockedNumber[];
  signedInCustomers?: SignedInCustomerRecord[];
  activityLogs?: AdminActivityLog[];
  staffProfiles?: Profile[];
  dbHealth?: DatabaseHealthStatus;
  authCapabilities?: CustomerAuthCapabilities;
}

export function parseAnalyticsWindowDays(
  raw: string | number | null | undefined
): AnalyticsWindowDays {
  const num = Number(raw);
  if (num === 7 || num === 60) return num;
  return 30;
}

export function normalizeOrderRecord(order: Order): Order {
  const rawShipment = order.shipment as Shipment | Shipment[] | null | undefined;
  const normalizedShipment = Array.isArray(rawShipment)
    ? rawShipment[0] ?? null
    : rawShipment ?? null;

  return {
    ...order,
    items: order.items ?? [],
    shipment: normalizedShipment,
  };
}

function isPaidActiveOrder(order: Order): boolean {
  if (order.order_status === "cancelled" || order.order_status === "refunded") {
    return false;
  }
  return (
    order.payment_status === "captured" ||
    ["paid", "confirmed", "packed", "shipped", "delivered"].includes(
      order.order_status
    )
  );
}

function isPendingOrder(order: Order): boolean {
  if (order.order_status === "cancelled" || order.order_status === "refunded") {
    return false;
  }
  return order.order_status === "pending" && order.payment_status !== "captured";
}

function isPendingCodOrder(order: Order): boolean {
  if (order.payment_method !== "cod") return false;
  if (
    order.order_status === "cancelled" ||
    order.order_status === "refunded" ||
    order.order_status === "delivered" ||
    order.cod_confirmation_status === "cancelled"
  ) {
    return false;
  }
  return order.payment_status !== "captured";
}

function roundPct(numerator: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Number(((numerator / denominator) * 100).toFixed(1));
}

function toIstDateKey(isoOrDate: string | Date): string {
  const date = typeof isoOrDate === "string" ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
}

function safeTimestampMs(iso: string | null | undefined): number {
  if (!iso) return 0;
  const ms = new Date(iso).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

function metadataString(
  metadata: Record<string, string | number | boolean> | undefined,
  key: string
): string {
  const val = metadata?.[key];
  return typeof val === "string" ? val.trim() : "";
}

export function buildAdminDashboardPayload(
  input: BuildAdminDashboardInput
): AdminDashboardPayload {
  const analyticsDays: AnalyticsWindowDays = parseAnalyticsWindowDays(
    input.analyticsDays
  );
  const now = new Date();
  const nowMs = now.getTime();
  const todayIst = toIstDateKey(now);
  const cutoff30dMs = nowMs - 30 * 24 * 60 * 60 * 1000;
  const cutoffWindowMs = nowMs - analyticsDays * 24 * 60 * 60 * 1000;

  const normalizedOrders = input.orders.map(normalizeOrderRecord);
  const paidOrders = normalizedOrders.filter(isPaidActiveOrder);
  const pendingOrdersCount = normalizedOrders.filter(isPendingOrder).length;
  const paidOrdersCount = paidOrders.length;

  const todaysOrdersCount = normalizedOrders.filter(
    (o) =>
      o.order_status !== "cancelled" && toIstDateKey(o.created_at) === todayIst
  ).length;

  const pendingCodOrders = normalizedOrders.filter(isPendingCodOrder);
  const pendingCodCount = pendingCodOrders.length;
  const pendingCodInr = pendingCodOrders.reduce(
    (sum, o) => sum + Math.round(o.total_inr ?? 0),
    0
  );

  const orders30d = normalizedOrders.filter(
    (o) => safeTimestampMs(o.created_at) >= cutoff30dMs
  );
  const delivered30dCount = normalizedOrders.filter((o) => {
    const isDelivered =
      o.order_status === "delivered" || o.shipment?.status === "delivered";
    if (!isDelivered) return false;
    const refMs = safeTimestampMs(
      o.shipment?.updated_at ?? o.updated_at ?? o.created_at
    );
    return refMs >= cutoff30dMs;
  }).length;

  const dispatched30d = orders30d.filter(
    (o) =>
      o.shipment !== null ||
      o.order_status === "shipped" ||
      o.order_status === "delivered"
  );
  const rto30dCount = dispatched30d.filter(
    (o) => o.shipment?.status === "rto"
  ).length;
  const rtoRate30dPct = roundPct(rto30dCount, dispatched30d.length);

  const grossRevenueInr = paidOrders.reduce(
    (sum, o) => sum + Math.round(o.total_inr ?? 0),
    0
  );
  const totalDiscountsInr = paidOrders.reduce(
    (sum, o) => sum + Math.round(o.discount_inr ?? 0),
    0
  );
  const netTaxableSalesInr = paidOrders.reduce(
    (sum, o) => sum + Math.round(o.taxable_value_inr ?? 0),
    0
  );

  // Sum COGS from paid order items; fall back to order's ledger cogs_inventory if items are absent
  const ledgerCogsByOrderId = new Map<string, number>();
  for (const entry of input.ledger) {
    if (entry.entry_type === "cogs_inventory" && entry.order_id) {
      ledgerCogsByOrderId.set(
        entry.order_id,
        (ledgerCogsByOrderId.get(entry.order_id) ?? 0) +
          Math.round((entry.debit_inr ?? 0) - (entry.credit_inr ?? 0))
      );
    }
  }

  const cogsInr = paidOrders.reduce((sum, order) => {
    if (order.items && order.items.length > 0) {
      const orderCogs = order.items.reduce(
        (itemSum, item) =>
          itemSum +
          Math.round((item.unit_cogs_inr ?? 0) * Math.max(1, item.quantity)),
        0
      );
      return sum + orderCogs;
    }
    return sum + (ledgerCogsByOrderId.get(order.id) ?? 0);
  }, 0);

  const grossMarginInr = netTaxableSalesInr - cogsInr;
  const grossMarginPct = roundPct(grossMarginInr, netTaxableSalesInr);

  const gatewayFeesInr = input.ledger
    .filter((entry) => entry.entry_type === "payment_gateway_fee")
    .reduce(
      (sum, entry) =>
        sum + Math.round((entry.debit_inr ?? 0) - (entry.credit_inr ?? 0)),
      0
    );

  const courierExpensesInr = input.ledger
    .filter((entry) => entry.entry_type === "courier_expense")
    .reduce(
      (sum, entry) =>
        sum + Math.round((entry.debit_inr ?? 0) - (entry.credit_inr ?? 0)),
      0
    );

  // Operating expenses exclude Weaver / Karigar inventory procurement payouts to avoid double-counting COGS
  const operatingExpensesInr = input.expenses
    .filter((exp) => exp.category !== "Weaver / Karigar Payout")
    .reduce((sum, exp) => sum + Math.round(exp.amount_inr ?? 0), 0);

  const netProfitInr =
    grossMarginInr - gatewayFeesInr - courierExpensesInr - operatingExpensesInr;
  const netProfitPct = roundPct(netProfitInr, netTaxableSalesInr);
  const avgOrderValueInr =
    paidOrdersCount > 0 ? Math.round(grossRevenueInr / paidOrdersCount) : 0;

  // GST Summary
  const outputCgstInr = paidOrders.reduce(
    (sum, o) => sum + Math.round(o.cgst_inr ?? 0),
    0
  );
  const outputSgstInr = paidOrders.reduce(
    (sum, o) => sum + Math.round(o.sgst_inr ?? 0),
    0
  );
  const outputIgstInr = paidOrders.reduce(
    (sum, o) => sum + Math.round(o.igst_inr ?? 0),
    0
  );
  const totalOutputGstInr = outputCgstInr + outputSgstInr + outputIgstInr;
  const inputTaxCreditInr = input.expenses.reduce(
    (sum, exp) => sum + Math.round(exp.gst_input_credit_inr ?? 0),
    0
  );
  const netGstPayableInr = Math.max(0, totalOutputGstInr - inputTaxCreditInr);

  // Analytics Funnel (all available analytics events)
  let pageViews = 0;
  let productViews = 0;
  let addToBag = 0;
  let beginCheckout = 0;
  let purchases = 0;

  for (const evt of input.analytics) {
    switch (evt.event_type) {
      case "page_view":
        pageViews += 1;
        break;
      case "product_view":
        productViews += 1;
        break;
      case "add_to_bag":
        addToBag += 1;
        break;
      case "begin_checkout":
        beginCheckout += 1;
        break;
      case "purchase":
        purchases += 1;
        break;
    }
  }

  const conversionRatePct =
    pageViews > 0 ? Math.min(100, roundPct(purchases, pageViews)) : 0;

  // Product & Collection Maps
  const collectionNameById = new Map<string, string>();
  for (const col of input.collections) {
    collectionNameById.set(col.id, col.name);
  }

  const productById = new Map<string, Product>();
  const productCollectionMap = new Map<string, string>();
  for (const prod of input.products) {
    productById.set(prod.id, prod);
    const resolvedName =
      prod.collection_name ||
      collectionNameById.get(prod.collection_id) ||
      "Heritage Weaves";
    productCollectionMap.set(prod.id, resolvedName);
  }

  // Windowed Analytics (7 | 30 | 60 days) — Original real storefront users
  const windowEvents = input.analytics.filter(
    (evt) => safeTimestampMs(evt.created_at) >= cutoffWindowMs
  );
  const windowPaidOrders = paidOrders.filter(
    (o) => safeTimestampMs(o.created_at) >= cutoffWindowMs
  );

  const uniqueVisitorKeys = new Set<string>();
  const uniqueVisitorSessions = new Set<string>();
  const newVisitorKeys = new Set<string>();
  const returningVisitorKeys = new Set<string>();
  const todayVisitorKeys = new Set<string>();

  const productViewVisitorSet = new Set<string>();
  const addToBagVisitorSet = new Set<string>();
  const checkoutVisitorSet = new Set<string>();
  let windowPageViewCount = 0;

  const deviceSets: Record<"mobile" | "tablet" | "desktop", Set<string>> = {
    mobile: new Set<string>(),
    tablet: new Set<string>(),
    desktop: new Set<string>(),
  };

  const dailyMap = new Map<
    string,
    { visitors: Set<string>; pageViews: number; orders: number; revenueInr: number }
  >();
  const pathMap = new Map<string, { views: number; visitors: Set<string> }>();
  const locationMap = new Map<
    string,
    { visitors: Set<string>; orders: number; revenueInr: number }
  >();

  for (const evt of windowEvents) {
    const rawSession = evt.session_id?.trim() || "";
    const metaVisitor = metadataString(evt.metadata, "visitor_id");
    const visitorKey = metaVisitor || rawSession;
    const isSyntheticOrderSession =
      !metaVisitor && rawSession.startsWith("sess_JIV-");

    if (rawSession && !isSyntheticOrderSession) {
      uniqueVisitorSessions.add(rawSession);
    }
    if (visitorKey && !isSyntheticOrderSession) {
      uniqueVisitorKeys.add(visitorKey);
      if (evt.metadata?.is_returning === true) {
        returningVisitorKeys.add(visitorKey);
      } else {
        newVisitorKeys.add(visitorKey);
      }

      const rawDevice = metadataString(evt.metadata, "device_type");
      const dev: "mobile" | "tablet" | "desktop" =
        rawDevice === "mobile" || rawDevice === "tablet" ? rawDevice : "desktop";
      deviceSets[dev].add(visitorKey);
    }

    const istDate = toIstDateKey(evt.created_at);
    if (istDate === todayIst && visitorKey && !isSyntheticOrderSession) {
      todayVisitorKeys.add(visitorKey);
    }

    if (istDate) {
      const dayEntry = dailyMap.get(istDate) ?? {
        visitors: new Set<string>(),
        pageViews: 0,
        orders: 0,
        revenueInr: 0,
      };
      if (visitorKey && !isSyntheticOrderSession) {
        dayEntry.visitors.add(visitorKey);
      }
      if (evt.event_type === "page_view") {
        dayEntry.pageViews += 1;
      }
      dailyMap.set(istDate, dayEntry);
    }

    if (evt.event_type === "page_view") {
      windowPageViewCount += 1;
      const pagePath = metadataString(evt.metadata, "path") || "/";
      const pathBucket = pathMap.get(pagePath) ?? {
        views: 0,
        visitors: new Set<string>(),
      };
      pathBucket.views += 1;
      if (visitorKey && !isSyntheticOrderSession) {
        pathBucket.visitors.add(visitorKey);
      }
      pathMap.set(pagePath, pathBucket);
    }

    if (evt.event_type === "product_view" && visitorKey) {
      productViewVisitorSet.add(visitorKey);
    }
    if (evt.event_type === "add_to_bag" && visitorKey) {
      addToBagVisitorSet.add(visitorKey);
    }
    if (evt.event_type === "begin_checkout" && visitorKey) {
      checkoutVisitorSet.add(visitorKey);
    }

    const geoCity = metadataString(evt.metadata, "city");
    const geoRegion = metadataString(evt.metadata, "region");
    if ((geoCity || geoRegion) && visitorKey && !isSyntheticOrderSession) {
      const locLabel = [geoCity, geoRegion].filter(Boolean).join(", ");
      const locBucket = locationMap.get(locLabel) ?? {
        visitors: new Set<string>(),
        orders: 0,
        revenueInr: 0,
      };
      locBucket.visitors.add(visitorKey);
      locationMap.set(locLabel, locBucket);
    }
  }

  for (const order of windowPaidOrders) {
    const istDate = toIstDateKey(order.created_at);
    if (istDate) {
      const dayEntry = dailyMap.get(istDate) ?? {
        visitors: new Set<string>(),
        pageViews: 0,
        orders: 0,
        revenueInr: 0,
      };
      dayEntry.orders += 1;
      dayEntry.revenueInr += Math.round(order.total_inr ?? 0);
      dailyMap.set(istDate, dayEntry);
    }

    const orderLoc = [
      order.shipping_address?.city?.trim(),
      order.shipping_address?.state?.trim(),
    ]
      .filter(Boolean)
      .join(", ");
    if (orderLoc) {
      const locBucket = locationMap.get(orderLoc) ?? {
        visitors: new Set<string>(),
        orders: 0,
        revenueInr: 0,
      };
      locBucket.orders += 1;
      locBucket.revenueInr += Math.round(order.total_inr ?? 0);
      locationMap.set(orderLoc, locBucket);
    }
  }

  const windowVisitors =
    uniqueVisitorKeys.size > 0
      ? uniqueVisitorKeys.size
      : uniqueVisitorSessions.size;
  const windowOrdersCount = windowPaidOrders.length;
  const windowRevenueInr = windowPaidOrders.reduce(
    (sum, o) => sum + Math.round(o.total_inr ?? 0),
    0
  );
  const windowAovInr =
    windowOrdersCount > 0
      ? Math.round(windowRevenueInr / windowOrdersCount)
      : 0;
  const windowConversionPct =
    windowVisitors > 0
      ? Math.min(100, roundPct(windowOrdersCount, windowVisitors))
      : 0;

  const todayVisitors = todayVisitorKeys.size;
  const todayPaidOrders = paidOrders.filter(
    (o) => toIstDateKey(o.created_at) === todayIst
  ).length;
  const todayConversionPct =
    todayVisitors > 0
      ? Math.min(100, roundPct(todayPaidOrders, todayVisitors))
      : 0;

  const checkoutCountForDropoff = Math.max(
    checkoutVisitorSet.size,
    windowOrdersCount
  );
  const checkoutToOrderPct =
    checkoutCountForDropoff > 0
      ? Math.min(100, roundPct(windowOrdersCount, checkoutCountForDropoff))
      : 0;

  const windowFunnel: AdminWindowFunnel = {
    visitors: windowVisitors,
    productViewVisitors: productViewVisitorSet.size,
    addToBagVisitors: addToBagVisitorSet.size,
    beginCheckoutVisitors: checkoutVisitorSet.size,
    ordersCompleted: windowOrdersCount,
    viewToBagPct:
      productViewVisitorSet.size > 0
        ? Math.min(100, roundPct(addToBagVisitorSet.size, productViewVisitorSet.size))
        : 0,
    bagToCheckoutPct:
      addToBagVisitorSet.size > 0
        ? Math.min(100, roundPct(checkoutVisitorSet.size, addToBagVisitorSet.size))
        : 0,
    checkoutToOrderPct,
    checkoutAbandonmentPct:
      checkoutVisitorSet.size > 0
        ? Math.max(0, Number((100 - checkoutToOrderPct).toFixed(1)))
        : 0,
  };

  const totalDeviceVisitors =
    deviceSets.mobile.size + deviceSets.desktop.size + deviceSets.tablet.size;
  const deviceBreakdown: AdminDeviceBreakdownItem[] = (
    [
      { device: "mobile", label: "Mobile Shoppers" },
      { device: "desktop", label: "Desktop / Laptop" },
      { device: "tablet", label: "Tablet" },
    ] as const
  ).map((d) => ({
    device: d.device,
    label: d.label,
    visitors: deviceSets[d.device].size,
    sharePct: roundPct(deviceSets[d.device].size, totalDeviceVisitors),
  }));

  const dailyTrend: AdminDailyTrendItem[] = Array.from(dailyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, stats]) => {
      const visCount = stats.visitors.size;
      return {
        date,
        visitors: visCount,
        pageViews: stats.pageViews,
        orders: stats.orders,
        conversionPct: visCount > 0 ? Math.min(100, roundPct(stats.orders, visCount)) : 0,
        revenueInr: stats.revenueInr,
      };
    });

  const topLandingPages: AdminLandingPageItem[] = Array.from(pathMap.entries())
    .map(([path, stats]) => ({
      path,
      views: stats.views,
      visitors: stats.visitors.size,
    }))
    .sort((a, b) => b.views - a.views)
    .slice(0, 8);

  const topLocations: AdminLocationBreakdownItem[] = Array.from(
    locationMap.entries()
  )
    .map(([location, stats]) => ({
      location,
      visitors: stats.visitors.size,
      orders: stats.orders,
      revenueInr: stats.revenueInr,
    }))
    .sort(
      (a, b) =>
        b.revenueInr - a.revenueInr ||
        b.orders - a.orders ||
        b.visitors - a.visitors
    )
    .slice(0, 8);

  const payAgg: Record<
    "razorpay" | "upi_prepaid" | "cod",
    { label: string; orders: number; revenueInr: number }
  > = {
    razorpay: { label: "Razorpay Online", orders: 0, revenueInr: 0 },
    upi_prepaid: { label: "UPI Prepaid", orders: 0, revenueInr: 0 },
    cod: { label: "Cash on Delivery (COD)", orders: 0, revenueInr: 0 },
  };
  for (const order of windowPaidOrders) {
    const m: "razorpay" | "upi_prepaid" | "cod" =
      order.payment_method === "cod"
        ? "cod"
        : order.payment_method === "upi_prepaid"
          ? "upi_prepaid"
          : "razorpay";
    payAgg[m].orders += 1;
    payAgg[m].revenueInr += Math.round(order.total_inr ?? 0);
  }
  const paymentBreakdown: AdminPaymentBreakdownItem[] = (
    ["razorpay", "upi_prepaid", "cod"] as const
  ).map((method) => ({
    method,
    label: payAgg[method].label,
    orders: payAgg[method].orders,
    sharePct: roundPct(payAgg[method].orders, windowOrdersCount),
    revenueInr: payAgg[method].revenueInr,
  }));

  // Traffic Sources inside window
  const sourceAgg = new Map<
    string,
    {
      source: string;
      medium: string;
      campaign: string;
      clickIdTag: string;
      referrer: string;
      sessions: Set<string>;
      orders: number;
      revenueInr: number;
    }
  >();

  for (const evt of windowEvents) {
    const source =
      evt.utm_source?.trim() ||
      metadataString(evt.metadata, "utm_source") ||
      "direct";
    const medium =
      evt.utm_medium?.trim() ||
      metadataString(evt.metadata, "utm_medium") ||
      "none";
    const campaign =
      evt.utm_campaign?.trim() ||
      metadataString(evt.metadata, "utm_campaign") ||
      "—";
    const clickId =
      evt.click_id?.trim() || metadataString(evt.metadata, "click_id") || "";
    const referrer =
      evt.referrer?.trim() || metadataString(evt.metadata, "referrer") || "—";

    const key = `${source}|${medium}|${campaign}`;
    const bucket = sourceAgg.get(key) ?? {
      source,
      medium,
      campaign,
      clickIdTag: clickId || "—",
      referrer,
      sessions: new Set<string>(),
      orders: 0,
      revenueInr: 0,
    };

    if (clickId && bucket.clickIdTag === "—") {
      bucket.clickIdTag = clickId;
    }
    if (referrer !== "—" && bucket.referrer === "—") {
      bucket.referrer = referrer;
    }
    if (evt.session_id?.trim()) {
      const metaVisitor = metadataString(evt.metadata, "visitor_id");
      const vKey = metaVisitor || evt.session_id.trim();
      if (!vKey.startsWith("sess_JIV-")) {
        bucket.sessions.add(vKey);
      }
    }
    if (evt.event_type === "purchase") {
      bucket.orders += 1;
      bucket.revenueInr += Math.round(evt.revenue_inr ?? 0);
    }

    sourceAgg.set(key, bucket);
  }

  const trafficSources: AdminTrafficSourceItem[] = Array.from(
    sourceAgg.values()
  )
    .map((bucket) => {
      const srcVisitors = bucket.sessions.size;
      return {
        source: bucket.source,
        medium: bucket.medium,
        campaign: bucket.campaign,
        clickIdTag: bucket.clickIdTag,
        referrer: bucket.referrer,
        visitors: srcVisitors,
        orders: bucket.orders,
        conversionPct:
          srcVisitors > 0
            ? Math.min(100, roundPct(bucket.orders, srcVisitors))
            : 0,
        revenueInr: bucket.revenueInr,
      };
    })
    .sort((a, b) => b.revenueInr - a.revenueInr || b.visitors - a.visitors);

  // Most Viewed Products inside window
  const viewedProdAgg = new Map<
    string,
    { views: number; addToBag: number; purchases: number }
  >();
  for (const evt of windowEvents) {
    if (!evt.product_id) continue;
    if (
      evt.event_type !== "product_view" &&
      evt.event_type !== "swatch_switch" &&
      evt.event_type !== "add_to_bag" &&
      evt.event_type !== "purchase"
    ) {
      continue;
    }
    const cur = viewedProdAgg.get(evt.product_id) ?? {
      views: 0,
      addToBag: 0,
      purchases: 0,
    };
    if (evt.event_type === "product_view") cur.views += 1;
    if (evt.event_type === "add_to_bag") cur.addToBag += 1;
    if (evt.event_type === "purchase") cur.purchases += 1;
    viewedProdAgg.set(evt.product_id, cur);
  }

  const mostViewedProducts: AdminMostViewedProductItem[] = Array.from(
    viewedProdAgg.entries()
  )
    .map(([productId, counts]) => {
      const prod = productById.get(productId);
      const defaultVar =
        prod?.variants.find((v) => v.is_default) ?? prod?.variants[0];
      return {
        productId,
        title: prod?.title ?? "Atelier Weave",
        slug: prod?.slug ?? "",
        collectionName: productCollectionMap.get(productId) ?? "Heritage Weaves",
        views: counts.views > 0 ? counts.views : 1,
        addToBag: counts.addToBag,
        purchases: counts.purchases,
        imageUrl: defaultVar?.primary_image ?? "",
      };
    })
    .sort(
      (a, b) =>
        b.views - a.views ||
        b.purchases - a.purchases ||
        b.addToBag - a.addToBag
    );

  const windowAnalytics: AdminWindowAnalytics = {
    days: analyticsDays,
    visitors: windowVisitors,
    sessions: uniqueVisitorSessions.size,
    pageViews: windowPageViewCount,
    newVisitors: newVisitorKeys.size,
    returningVisitors: returningVisitorKeys.size,
    todayVisitors,
    todayOrders: todayPaidOrders,
    todayConversionPct,
    ordersCount: windowOrdersCount,
    conversionRatePct: windowConversionPct,
    avgOrderValueInr: windowAovInr,
    revenueInr: windowRevenueInr,
    windowFunnel,
    deviceBreakdown,
    dailyTrend,
    topLandingPages,
    topLocations,
    paymentBreakdown,
    trafficSources,
    mostViewedProducts,
  };

  // Top Products (30 days)
  const paidOrders30d = paidOrders.filter(
    (o) => safeTimestampMs(o.created_at) >= cutoff30dMs
  );
  const topProdAgg = new Map<string, AdminTopProductItem>();
  for (const order of paidOrders30d) {
    for (const item of order.items ?? []) {
      const key = item.product_id || item.sku;
      const prod = item.product_id ? productById.get(item.product_id) : undefined;
      const existing = topProdAgg.get(key) ?? {
        productId: item.product_id || key,
        title: item.title || prod?.title || "Handloom Saree",
        slug: prod?.slug ?? "",
        sku: item.sku,
        collectionName:
          (item.product_id && productCollectionMap.get(item.product_id)) ||
          "Heritage Weaves",
        unitsSold: 0,
        revenueInr: 0,
        imageUrl:
          item.image_url ||
          prod?.variants.find((v) => v.is_default)?.primary_image ||
          "",
      };
      existing.unitsSold += Math.max(1, item.quantity);
      existing.revenueInr += Math.round(item.line_total_inr ?? 0);
      topProdAgg.set(key, existing);
    }
  }

  const topProducts30d = Array.from(topProdAgg.values()).sort(
    (a, b) => b.revenueInr - a.revenueInr || b.unitsSold - a.unitsSold
  );

  // Blocked numbers lookup (last 10 digits)
  const blockedNumbers = input.blockedNumbers ?? [];
  const blockedLast10Set = new Set<string>();
  for (const b of blockedNumbers) {
    const last10 = extractPhoneLast10(b.phone);
    if (last10) blockedLast10Set.add(last10);
  }

  // Customer Directory & Repeat Buyers
  const customerAgg = new Map<string, AdminCustomerRecord>();
  const sortedOrdersChrono = [...normalizedOrders].sort((a, b) =>
    b.created_at.localeCompare(a.created_at)
  );
  for (const order of sortedOrdersChrono) {
    const last10 = extractPhoneLast10(order.customer_phone);
    const emailLower = (order.customer_email ?? "").trim().toLowerCase();
    const key = last10 || emailLower || order.id;
    const isCountedValue =
      order.order_status !== "cancelled" && order.order_status !== "refunded";

    const existing = customerAgg.get(key);
    if (!existing) {
      customerAgg.set(key, {
        key,
        customerName: order.customer_name,
        customerEmail: order.customer_email,
        customerPhone: order.customer_phone,
        city: order.shipping_address?.city ?? "",
        state: order.shipping_address?.state ?? "",
        ordersCount: isCountedValue ? 1 : 0,
        lifetimeValueInr: isCountedValue ? Math.round(order.total_inr ?? 0) : 0,
        lastOrderDate: order.created_at,
        lastOrderNumber: order.order_number,
        isBlocked: Boolean(last10 && blockedLast10Set.has(last10)),
      });
    } else if (isCountedValue) {
      existing.ordersCount += 1;
      existing.lifetimeValueInr += Math.round(order.total_inr ?? 0);
    }
  }

  const customerRecords = Array.from(customerAgg.values()).sort(
    (a, b) =>
      b.lifetimeValueInr - a.lifetimeValueInr ||
      b.lastOrderDate.localeCompare(a.lastOrderDate)
  );

  const repeatCustomers: AdminRepeatCustomerItem[] = customerRecords
    .filter((c) => c.ordersCount > 1)
    .map((c) => ({
      key: c.key,
      customerName: c.customerName,
      customerEmail: c.customerEmail,
      customerPhone: c.customerPhone,
      ordersCount: c.ordersCount,
      lifetimeValueInr: c.lifetimeValueInr,
      lastOrderDate: c.lastOrderDate,
      lastOrderNumber: c.lastOrderNumber,
    }));

  // Collection Revenue Breakdown
  const collectionStats = new Map<
    string,
    { revenueInr: number; unitsSold: number }
  >();

  for (const order of paidOrders) {
    const items = order.items ?? [];
    if (items.length === 0) continue;

    const totalLineSum = items.reduce(
      (sum, item) => sum + Math.max(0, item.line_total_inr ?? 0),
      0
    );

    let allocatedRevenue = 0;
    items.forEach((item, index) => {
      const colName =
        productCollectionMap.get(item.product_id) ?? "Heritage Weaves";
      const prev = collectionStats.get(colName) ?? {
        revenueInr: 0,
        unitsSold: 0,
      };

      const isLast = index === items.length - 1;
      const itemRevenue = isLast
        ? Math.max(0, Math.round(order.total_inr) - allocatedRevenue)
        : totalLineSum > 0
          ? Math.round(
              order.total_inr * ((item.line_total_inr ?? 0) / totalLineSum)
            )
          : Math.round(order.total_inr / items.length);

      allocatedRevenue += itemRevenue;

      collectionStats.set(colName, {
        revenueInr: prev.revenueInr + itemRevenue,
        unitsSold: prev.unitsSold + Math.max(1, item.quantity),
      });
    });
  }

  const collectionBreakdown: AdminCollectionBreakdownItem[] = Array.from(
    collectionStats.entries()
  )
    .map(([collectionName, stats]) => ({
      collectionName,
      revenueInr: stats.revenueInr,
      unitsSold: stats.unitsSold,
    }))
    .sort((a, b) => b.revenueInr - a.revenueInr);

  // Low Stock Variants (stock_qty <= 4)
  const lowStockVariants: AdminLowStockVariantItem[] = [];
  for (const product of input.products) {
    for (const variant of product.variants ?? []) {
      const stockQty = variant.stock_qty ?? 0;
      if (stockQty <= 4) {
        lowStockVariants.push({
          productId: product.id,
          productTitle: product.title,
          sku: variant.sku,
          colorName: variant.color_name,
          stockQty,
        });
      }
    }
  }
  lowStockVariants.sort((a, b) => a.stockQty - b.stockQty);

  return {
    mode: input.mode,
    user: input.user,
    generatedAt: now.toISOString(),
    analyticsDays,
    kpis: {
      grossRevenueInr,
      totalDiscountsInr,
      netTaxableSalesInr,
      cogsInr,
      grossMarginInr,
      grossMarginPct,
      gatewayFeesInr,
      courierExpensesInr,
      operatingExpensesInr,
      netProfitInr,
      netProfitPct,
      avgOrderValueInr,
      paidOrdersCount,
      pendingOrdersCount,
      todaysOrdersCount,
      pendingCodInr,
      pendingCodCount,
      delivered30dCount,
      rtoRate30dPct,
    },
    gstSummary: {
      outputCgstInr,
      outputSgstInr,
      outputIgstInr,
      totalOutputGstInr,
      inputTaxCreditInr,
      netGstPayableInr,
    },
    funnel: {
      pageViews,
      productViews,
      addToBag,
      beginCheckout,
      purchases,
      conversionRatePct,
    },
    windowAnalytics,
    topProducts30d,
    repeatCustomers,
    customerRecords,
    collectionBreakdown,
    lowStockVariants,
    orders: normalizedOrders,
    ledger: input.ledger,
    expenses: input.expenses,
    analytics: input.analytics,
    products: input.products,
    collections: input.collections,
    coupons: input.coupons,
    settings: input.settings,
    invoices: input.invoices ?? [],
    returnRequests: input.returnRequests ?? [],
    enquiries: input.enquiries ?? [],
    subscribers: input.subscribers ?? [],
    blockedNumbers,
    signedInCustomers: input.signedInCustomers ?? [],
    activityLogs: input.activityLogs ?? [],
    staffProfiles: input.staffProfiles ?? [],
    dbHealth: input.dbHealth,
    authCapabilities: input.authCapabilities,
  };
}
