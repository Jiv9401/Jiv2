"use client";

import {
  useCallback,
  useEffect,
  useState,
  type ComponentType,
  type FormEvent,
} from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  BarChart3,
  BookOpenCheck,
  CreditCard,
  ExternalLink,
  FileText,
  History,
  LayoutDashboard,
  LayoutTemplate,
  Lock,
  LogOut,
  Mail,
  Megaphone,
  MessageCircle,
  Palette,
  Plus,
  RefreshCw,
  Repeat,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Tag,
  Trash2,
  Truck,
  UserCheck,
  Users,
} from "lucide-react";
import type {
  AdminDashboardPayload,
  AnalyticsWindowDays,
} from "@/lib/admin/analytics";
import type { Coupon } from "@/types/database";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { AdminAccountingTab } from "@/components/admin/AdminAccountingTab";
import { AdminCatalogTab } from "@/components/admin/AdminCatalogTab";
import {
  AdminAnalyticsSection,
  AdminOverviewSection,
} from "@/components/admin/sections/OverviewAnalyticsSection";
import { AdminMarketingPixelSection } from "@/components/admin/sections/MarketingPixelSection";
import {
  AdminInvoicesQuotationsSection,
  AdminOrdersSection,
  AdminRepeatOrdersSection,
  AdminReturnsExchangesSection,
} from "@/components/admin/sections/OrdersInvoicesReturnsSection";
import { AdminCustomersSection } from "@/components/admin/sections/CustomersSection";
import { SignedInCustomersSection } from "@/components/admin/sections/SignedInCustomersSection";
import { AdminHomeBuilderSection } from "@/components/admin/sections/HomeBuilderSection";
import { AdminBrandingThemeSection } from "@/components/admin/sections/BrandingThemeSection";
import {
  AdminCouriersSection,
  AdminPaymentsCodSection,
  AdminWhatsAppSection,
} from "@/components/admin/sections/ChannelsPaymentsCourierSection";
import { AdminAccountActivitySection } from "@/components/admin/sections/AccountActivitySection";
import { notifyStorefrontUpdated } from "@/components/storefront/StorefrontConfigProvider";
import { Card } from "@/components/ui/card";
import { cn, formatINR } from "@/lib/utils";

type AdminSectionId =
  | "overview"
  | "analytics"
  | "marketing"
  | "orders"
  | "invoices"
  | "repeat-orders"
  | "returns"
  | "accounting"
  | "products"
  | "customers"
  | "signed-in-customers"
  | "coupons"
  | "home-builder"
  | "branding"
  | "whatsapp"
  | "payments"
  | "couriers"
  | "account";

interface AdminSectionDefinition {
  id: AdminSectionId;
  label: string;
  group: string;
  icon: ComponentType<{ className?: string }>;
}

const ADMIN_SECTION_GROUPS: readonly {
  title: string;
  items: readonly AdminSectionDefinition[];
}[] = [
  {
    title: "Insights & Growth",
    items: [
      {
        id: "overview",
        label: "Overview",
        group: "Insights & Growth",
        icon: LayoutDashboard,
      },
      {
        id: "analytics",
        label: "Analytics",
        group: "Insights & Growth",
        icon: BarChart3,
      },
      {
        id: "marketing",
        label: "Marketing & Pixel",
        group: "Insights & Growth",
        icon: Megaphone,
      },
    ],
  },
  {
    title: "Orders & Finance",
    items: [
      {
        id: "orders",
        label: "Orders",
        group: "Orders & Finance",
        icon: ShoppingBag,
      },
      {
        id: "invoices",
        label: "Invoices & Quotations",
        group: "Orders & Finance",
        icon: FileText,
      },
      {
        id: "repeat-orders",
        label: "Repeat Orders",
        group: "Orders & Finance",
        icon: Repeat,
      },
      {
        id: "returns",
        label: "Returns & Exchanges",
        group: "Orders & Finance",
        icon: RotateCcw,
      },
      {
        id: "accounting",
        label: "Accounting & GST",
        group: "Orders & Finance",
        icon: BookOpenCheck,
      },
    ],
  },
  {
    title: "Catalog & Patrons",
    items: [
      {
        id: "products",
        label: "Products",
        group: "Catalog & Patrons",
        icon: Sparkles,
      },
      {
        id: "customers",
        label: "Customers",
        group: "Catalog & Patrons",
        icon: Users,
      },
      {
        id: "signed-in-customers",
        label: "Active Sign-In Customers",
        group: "Catalog & Patrons",
        icon: UserCheck,
      },
      {
        id: "coupons",
        label: "Coupons",
        group: "Catalog & Patrons",
        icon: Tag,
      },
    ],
  },
  {
    title: "Storefront & Channels",
    items: [
      {
        id: "home-builder",
        label: "Home Page Builder",
        group: "Storefront & Channels",
        icon: LayoutTemplate,
      },
      {
        id: "branding",
        label: "Branding & Theme",
        group: "Storefront & Channels",
        icon: Palette,
      },
      {
        id: "whatsapp",
        label: "WhatsApp & Alerts",
        group: "Storefront & Channels",
        icon: MessageCircle,
      },
      {
        id: "payments",
        label: "Payments & COD Safety",
        group: "Storefront & Channels",
        icon: CreditCard,
      },
      {
        id: "couriers",
        label: "Courier Partners",
        group: "Storefront & Channels",
        icon: Truck,
      },
    ],
  },
  {
    title: "Security & Audit",
    items: [
      {
        id: "account",
        label: "Account & Activity Log",
        group: "Security & Audit",
        icon: History,
      },
    ],
  },
];

const ALL_ADMIN_SECTIONS: readonly AdminSectionDefinition[] =
  ADMIN_SECTION_GROUPS.flatMap((group) => group.items);

function isValidSectionId(value: string): value is AdminSectionId {
  return ALL_ADMIN_SECTIONS.some((s) => s.id === value);
}

/* ============================================================================
 * Dedicated Coupons Side Section Panel
 * ========================================================================== */
function AdminCouponsSectionPanel({
  data,
  onRefresh,
}: {
  data: AdminDashboardPayload;
  onRefresh: () => Promise<void>;
}) {
  const [showCouponForm, setShowCouponForm] = useState(false);
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [discountType, setDiscountType] = useState<"percent" | "flat">(
    "percent"
  );
  const [discountValue, setDiscountValue] = useState("10");
  const [minOrderInr, setMinOrderInr] = useState("15000");
  const [maxDiscountInr, setMaxDiscountInr] = useState("");
  const [usageLimit, setUsageLimit] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [savingCoupon, setSavingCoupon] = useState(false);
  const [togglingCouponId, setTogglingCouponId] = useState<string | null>(null);
  const [deletingCouponId, setDeletingCouponId] = useState<string | null>(null);
  const [couponFeedback, setCouponFeedback] = useState<string | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);

  async function handleCreateCoupon(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSavingCoupon(true);
    setCouponFeedback(null);
    setCouponError(null);
    try {
      const res = await fetch("/api/admin/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: code.trim().toUpperCase(),
          description: description.trim(),
          discount_type: discountType,
          discount_value: Number(discountValue),
          min_order_inr: Number(minOrderInr || 0),
          max_discount_inr: maxDiscountInr ? Number(maxDiscountInr) : null,
          usage_limit: usageLimit ? Number(usageLimit) : null,
          expires_at: expiresAt ? new Date(expiresAt).toISOString() : null,
          is_active: true,
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Failed to create coupon.");
      }
      setCode("");
      setDescription("");
      setMaxDiscountInr("");
      setUsageLimit("");
      setExpiresAt("");
      setShowCouponForm(false);
      setCouponFeedback("Promotional privilege code published.");
      notifyStorefrontUpdated("coupons");
      await onRefresh();
    } catch (err) {
      setCouponError(
        err instanceof Error ? err.message : "Failed to create coupon."
      );
    } finally {
      setSavingCoupon(false);
    }
  }

  async function handleToggleCoupon(coupon: Coupon) {
    setTogglingCouponId(coupon.id);
    setCouponFeedback(null);
    setCouponError(null);
    try {
      const res = await fetch(`/api/admin/coupons/${coupon.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: !coupon.is_active }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Failed to toggle coupon.");
      }
      setCouponFeedback(
        `${coupon.code} is now ${!coupon.is_active ? "Active" : "Paused"}.`
      );
      notifyStorefrontUpdated("coupons");
      await onRefresh();
    } catch (err) {
      setCouponError(
        err instanceof Error ? err.message : "Unable to toggle coupon."
      );
    } finally {
      setTogglingCouponId(null);
    }
  }

  async function handleDeleteCoupon(coupon: Coupon) {
    if (!window.confirm(`Delete coupon "${coupon.code}" permanently?`)) {
      return;
    }
    setDeletingCouponId(coupon.id);
    setCouponFeedback(null);
    setCouponError(null);
    try {
      const res = await fetch(`/api/admin/coupons/${coupon.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Failed to delete coupon.");
      }
      setCouponFeedback(`Deleted coupon ${coupon.code}.`);
      notifyStorefrontUpdated("coupons");
      await onRefresh();
    } catch (err) {
      setCouponError(
        err instanceof Error ? err.message : "Unable to delete coupon."
      );
    } finally {
      setDeletingCouponId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.22em] text-[#874E2B] uppercase">
            Client Privilege &amp; Bridal Codes
          </p>
          <h2 className="mt-1 font-serif text-2xl font-medium text-[#2D2020] sm:text-3xl">
            Promotional Coupons ({data.coupons.length})
          </h2>
        </div>

        <button
          type="button"
          onClick={() => {
            setShowCouponForm((prev) => !prev);
            setCouponError(null);
          }}
          className="inline-flex min-h-10 cursor-pointer items-center justify-center gap-2 border border-[#31121B] bg-[#461D28] px-4 py-2 text-xs font-bold tracking-[0.14em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#682D3D]"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{showCouponForm ? "Close Form" : "Create Coupon"}</span>
        </button>
      </div>

      {couponFeedback ? (
        <div className="border border-[#461D28]/30 bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#461D28]">
          {couponFeedback}
        </div>
      ) : null}

      {couponError ? (
        <div
          role="alert"
          className="border border-[#8C4A30] bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#31121B]"
        >
          {couponError}
        </div>
      ) : null}

      <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
        {showCouponForm ? (
          <form
            onSubmit={handleCreateCoupon}
            className="mb-6 space-y-4 border border-[#E7DED2] bg-[#FCF9F3] p-4 sm:p-5"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Coupon Code
                </label>
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="ATELIER10"
                  className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 font-mono text-sm uppercase focus:border-[#461D28] focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Description
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Private Trousseau Privilege — 10% off"
                  className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm focus:border-[#461D28] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Discount Type
                </label>
                <select
                  value={discountType}
                  onChange={(e) =>
                    setDiscountType(e.target.value as "percent" | "flat")
                  }
                  className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm focus:border-[#461D28] focus:outline-none"
                >
                  <option value="percent">Percent (%)</option>
                  <option value="flat">Flat (INR)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Value ({discountType === "percent" ? "%" : "INR"})
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                  className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm focus:border-[#461D28] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Min Order (INR)
                </label>
                <input
                  type="number"
                  min={0}
                  value={minOrderInr}
                  onChange={(e) => setMinOrderInr(e.target.value)}
                  className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm focus:border-[#461D28] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Max Discount Cap (Optional)
                </label>
                <input
                  type="number"
                  min={0}
                  value={maxDiscountInr}
                  onChange={(e) => setMaxDiscountInr(e.target.value)}
                  placeholder="8000"
                  className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm focus:border-[#461D28] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Usage Limit / Expiry
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={1}
                    value={usageLimit}
                    onChange={(e) => setUsageLimit(e.target.value)}
                    placeholder="Limit"
                    className="min-h-10 w-full border border-[#E7DED2] bg-white px-2.5 text-xs focus:border-[#461D28] focus:outline-none"
                  />
                  <input
                    type="date"
                    value={expiresAt}
                    onChange={(e) => setExpiresAt(e.target.value)}
                    className="min-h-10 w-full border border-[#E7DED2] bg-white px-2 text-xs focus:border-[#461D28] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowCouponForm(false)}
                className="min-h-10 cursor-pointer border border-[#E7DED2] bg-white px-4 py-2 text-xs font-semibold tracking-[0.14em] text-[#695B53] uppercase hover:border-[#461D28]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCoupon}
                className="min-h-10 cursor-pointer border border-[#31121B] bg-[#461D28] px-5 py-2 text-xs font-bold tracking-[0.14em] text-[#F8EDDA] uppercase hover:bg-[#682D3D] disabled:opacity-50"
              >
                {savingCoupon ? "Creating..." : "Publish Coupon"}
              </button>
            </div>
          </form>
        ) : null}

        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-[#E7DED2] text-[10px] font-semibold tracking-[0.18em] text-[#695B53] uppercase">
                <th className="py-3 pr-3">Code</th>
                <th className="py-3 pr-3">Description</th>
                <th className="py-3 pr-3">Benefit</th>
                <th className="py-3 pr-3">Min Order</th>
                <th className="py-3 pr-3">Usage</th>
                <th className="py-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7DED2]/70">
              {data.coupons.map((coupon) => (
                <tr key={coupon.id} className="hover:bg-[#FCF9F3]">
                  <td className="py-3 pr-3 font-mono text-xs font-bold text-[#461D28]">
                    {coupon.code}
                  </td>
                  <td className="py-3 pr-3 text-xs text-[#2D2020]">
                    {coupon.description}
                  </td>
                  <td className="py-3 pr-3 font-semibold whitespace-nowrap text-[#874E2B] tabular-nums">
                    {coupon.discount_type === "percent"
                      ? `${coupon.discount_value}% OFF`
                      : `${formatINR(coupon.discount_value)} OFF`}
                    {coupon.max_discount_inr
                      ? ` (max ${formatINR(coupon.max_discount_inr)})`
                      : ""}
                  </td>
                  <td className="py-3 pr-3 whitespace-nowrap text-xs text-[#695B53] tabular-nums">
                    {formatINR(coupon.min_order_inr)}
                  </td>
                  <td className="py-3 pr-3 whitespace-nowrap text-xs text-[#695B53] tabular-nums">
                    {coupon.used_count}
                    {coupon.usage_limit ? ` / ${coupon.usage_limit}` : " / ∞"}
                  </td>
                  <td className="py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        disabled={
                          togglingCouponId === coupon.id ||
                          deletingCouponId === coupon.id
                        }
                        onClick={() => void handleToggleCoupon(coupon)}
                        className={cn(
                          "inline-flex min-h-10 cursor-pointer items-center px-3 py-1.5 text-[11px] font-bold tracking-[0.12em] uppercase transition-colors disabled:opacity-50",
                          coupon.is_active
                            ? "bg-[#461D28] text-[#F8EDDA] hover:bg-[#682D3D]"
                            : "border border-[#E7DED2] bg-[#FCF9F3] text-[#695B53] hover:border-[#461D28] hover:text-[#461D28]"
                        )}
                      >
                        {togglingCouponId === coupon.id
                          ? "Updating..."
                          : coupon.is_active
                            ? "Active · Toggle"
                            : "Paused · Toggle"}
                      </button>

                      <button
                        type="button"
                        disabled={deletingCouponId === coupon.id}
                        onClick={() => void handleDeleteCoupon(coupon)}
                        className="inline-flex min-h-10 cursor-pointer items-center gap-1 border border-red-200 bg-red-50 px-3 py-1.5 text-[11px] font-bold tracking-[0.1em] text-red-700 uppercase hover:bg-red-100 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {deletingCouponId === coupon.id ? "Deleting..." : "Delete"}
                        </span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

/* ============================================================================
 * Dashboard Data Loader
 * ========================================================================== */
type DashboardFetchResult =
  | { kind: "unauthorized" }
  | { kind: "error"; message: string }
  | { kind: "ok"; payload: AdminDashboardPayload };

async function fetchDashboardResult(
  days: AnalyticsWindowDays = 30
): Promise<DashboardFetchResult> {
  try {
    const response = await fetch(`/api/admin/dashboard?days=${days}`, {
      method: "GET",
      cache: "no-store",
    });

    if (response.status === 401) {
      return { kind: "unauthorized" };
    }

    if (!response.ok) {
      const errBody = (await response.json().catch(() => null)) as {
        error?: string;
      } | null;
      return {
        kind: "error",
        message:
          errBody?.error ||
          `Failed to load Atelier CMS dashboard (HTTP ${response.status}).`,
      };
    }

    const payload = (await response.json()) as AdminDashboardPayload;
    return { kind: "ok", payload };
  } catch (err) {
    return {
      kind: "error",
      message:
        err instanceof Error
          ? err.message
          : "Unable to load admin dashboard data.",
    };
  }
}

export interface AdminDashboardClientProps {
  initialNeedsLogin: boolean;
  staffEmail: string | null;
  initialMode?: "supabase" | "demo";
}

export function AdminDashboardClient({
  initialNeedsLogin,
  staffEmail,
  initialMode,
}: AdminDashboardClientProps) {
  const router = useRouter();
  const [activeSection, setActiveSection] =
    useState<AdminSectionId>("overview");
  const [analyticsDays, setAnalyticsDays] = useState<AnalyticsWindowDays>(30);
  const [loadingDays, setLoadingDays] = useState<boolean>(false);

  const [data, setData] = useState<AdminDashboardPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(!initialNeedsLogin);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const [authMode, setAuthMode] = useState<"supabase" | "demo">(
    initialMode ?? (initialNeedsLogin ? "supabase" : "demo")
  );
  const [needsLogin, setNeedsLogin] = useState<boolean>(initialNeedsLogin);
  const [currentEmail, setCurrentEmail] = useState<string | null>(staffEmail);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);

  // Staff sign-in form state
  const [loginEmail, setLoginEmail] = useState<string>(staffEmail ?? "");
  const [loginPassword, setLoginPassword] = useState<string>("");
  const [loginSubmitting, setLoginSubmitting] = useState<boolean>(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [showForgotPassword, setShowForgotPassword] = useState<boolean>(false);
  const [recoveryCodeSent, setRecoveryCodeSent] = useState<boolean>(false);
  const [recoverySending, setRecoverySending] = useState<boolean>(false);
  const [recoveryVerifying, setRecoveryVerifying] = useState<boolean>(false);
  const [recoveryCode, setRecoveryCode] = useState<string>("");
  const [recoveryNewPassword, setRecoveryNewPassword] = useState<string>("");
  const [recoveryMessage, setRecoveryMessage] = useState<string | null>(null);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [copiedRepairSql, setCopiedRepairSql] = useState(false);

  const handleCopyRepairSql = async () => {
    const sql = `-- Run in Supabase SQL Editor to enable Admin CMS & Storefront access
grant usage on schema public to postgres, anon, authenticated, service_role;
insert into public.site_settings (id) values ('global') on conflict (id) do nothing;
grant all privileges on all tables in schema public to postgres, service_role;
grant all privileges on all sequences in schema public to postgres, service_role;
grant all privileges on all functions in schema public to postgres, service_role;
grant select on public.collections, public.products, public.product_variants, public.reviews, public.site_settings, public.coupons to anon, authenticated;
grant insert on public.analytics_events, public.customer_enquiries, public.newsletter_subscribers to anon, authenticated;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
notify pgrst, 'reload schema';`;
    try {
      await navigator.clipboard.writeText(sql);
      setCopiedRepairSql(true);
      setTimeout(() => setCopiedRepairSql(false), 3000);
    } catch {
      setCopiedRepairSql(false);
    }
  };

  const applyDashboardResult = useCallback((result: DashboardFetchResult) => {
    if (result.kind === "unauthorized") {
      setAuthMode("supabase");
      setNeedsLogin(true);
      setData(null);
      return;
    }

    if (result.kind === "error") {
      setError(result.message);
      return;
    }

    const { payload } = result;
    setError(null);
    setData(payload);
    setNeedsLogin(false);
    setLastSyncedAt(new Date());

    if (payload.mode === "supabase" || payload.mode === "demo") {
      setAuthMode(payload.mode);
    }
    if (payload.user?.email) {
      setCurrentEmail(payload.user.email);
    }
  }, []);

  const refresh = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    const result = await fetchDashboardResult(analyticsDays);
    applyDashboardResult(result);
    setLoading(false);
    setRefreshing(false);
  }, [analyticsDays, applyDashboardResult]);

  const handleChangeDays = useCallback(
    async (nextDays: AnalyticsWindowDays) => {
      setAnalyticsDays(nextDays);
      setLoadingDays(true);
      const result = await fetchDashboardResult(nextDays);
      applyDashboardResult(result);
      setLoadingDays(false);
    },
    [applyDashboardResult]
  );

  const handleNavigateSection = useCallback((sectionId: string) => {
    if (isValidSectionId(sectionId)) {
      setActiveSection(sectionId);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }, []);

  useEffect(() => {
    if (initialNeedsLogin) return;
    let cancelled = false;
    void (async () => {
      const result = await fetchDashboardResult(30);
      if (cancelled) return;
      applyDashboardResult(result);
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [initialNeedsLogin, applyDashboardResult]);

  const handleStaffSignIn = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setLoginError(null);
    setLoginSubmitting(true);

    try {
      const supabase = createSupabaseBrowserClient();
      let signedEmail = loginEmail.trim();

      if (supabase) {
        const { data: authData, error: signInError } =
          await supabase.auth.signInWithPassword({
            email: signedEmail,
            password: loginPassword,
          });

        if (signInError) {
          throw new Error(signInError.message);
        }
        signedEmail = authData.user?.email ?? signedEmail;
      } else {
        const loginRes = await fetch("/api/admin/auth/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: signedEmail,
            password: loginPassword,
          }),
        });
        const loginBody = (await loginRes.json().catch(() => null)) as {
          authenticated?: boolean;
          email?: string;
          error?: string;
        } | null;
        if (!loginRes.ok || !loginBody?.authenticated) {
          throw new Error(
            loginBody?.error ?? "Invalid staff credentials or recovery required."
          );
        }
        signedEmail = loginBody.email ?? signedEmail;
      }

      setCurrentEmail(signedEmail);
      setLoginPassword("");

      const result = await fetchDashboardResult(analyticsDays);
      if (result.kind === "unauthorized") {
        setNeedsLogin(true);
        setLoginError(
          `Signed in as ${signedEmail}, but this account does not have staff (admin, accountant, or merchandiser) privileges.`
        );
        return;
      }

      if (result.kind === "error") {
        throw new Error(result.message);
      }

      applyDashboardResult(result);
      setLoading(false);
      router.refresh();
    } catch (err) {
      setLoginError(
        err instanceof Error ? err.message : "Unable to sign in. Please retry."
      );
    } finally {
      setLoginSubmitting(false);
    }
  };

  const handleSendRecoveryCode = async () => {
    setRecoveryError(null);
    setRecoveryMessage(null);
    setRecoverySending(true);
    try {
      const res = await fetch("/api/admin/auth/send-recovery-code", {
        method: "POST",
      });
      const body = (await res.json().catch(() => null)) as {
        sent?: boolean;
        recipientEmail?: string;
        expiresMinutes?: number;
        error?: string;
      } | null;
      if (!res.ok || !body?.sent) {
        throw new Error(
          body?.error ?? "Unable to send verification code email."
        );
      }
      setRecoveryCodeSent(true);
      setRecoveryMessage(
        `6-digit verification code sent to ${
          body.recipientEmail ?? "dharmsenjaliya2@gmail.com"
        }. Valid for ${body.expiresMinutes ?? 10} minutes.`
      );
    } catch (err) {
      setRecoveryError(
        err instanceof Error
          ? err.message
          : "Unable to send verification code."
      );
    } finally {
      setRecoverySending(false);
    }
  };

  const handleVerifyRecoveryCode = async (
    event: FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    setRecoveryError(null);
    setRecoveryMessage(null);
    setRecoveryVerifying(true);
    try {
      const payload: { code: string; newPassword?: string } = {
        code: recoveryCode.trim(),
      };
      if (recoveryNewPassword.trim().length > 0) {
        payload.newPassword = recoveryNewPassword.trim();
      }

      const res = await fetch("/api/admin/auth/verify-recovery-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const body = (await res.json().catch(() => null)) as {
        verified?: boolean;
        approved?: boolean;
        email?: string;
        error?: string;
      } | null;

      if (!res.ok || !body?.verified) {
        throw new Error(
          body?.error ?? "Invalid or expired verification code."
        );
      }

      setCurrentEmail(body.email ?? "dharmsenjaliya2@gmail.com");
      setRecoveryCode("");
      setRecoveryNewPassword("");

      const result = await fetchDashboardResult(analyticsDays);
      if (result.kind === "unauthorized") {
        throw new Error("Admin session could not be activated. Please retry.");
      }
      if (result.kind === "error") {
        throw new Error(result.message);
      }

      applyDashboardResult(result);
      setShowForgotPassword(false);
      setLoading(false);
      router.refresh();
    } catch (err) {
      setRecoveryError(
        err instanceof Error
          ? err.message
          : "Verification failed. Please retry."
      );
    } finally {
      setRecoveryVerifying(false);
    }
  };

  const handleSignOut = async () => {
    const supabase = createSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    await fetch("/api/admin/auth/logout", { method: "POST" }).catch(() => {});
    setData(null);
    setCurrentEmail(null);
    setNeedsLogin(true);
    setLoginPassword("");
    setLoginError(null);
    setRecoveryError(null);
    setRecoveryMessage(null);
    setRecoveryCode("");
    setRecoveryCodeSent(false);
    router.refresh();
  };

  if (authMode === "supabase" && needsLogin) {
    return (
      <div className="flex min-h-screen flex-col justify-center bg-[#FCF9F3] px-4 py-12 text-[#2D2020]">
        <div className="mx-auto w-full max-w-md border border-[#E7DED2] bg-[#FCF9F3] shadow-sm">
          <div className="border-b border-[#461D28] bg-[#31121B] px-6 py-6 text-[#F8EDDA]">
            <div className="mb-3">
              <Image
                src="/images/jiv-fashion-logo-light.png"
                alt="Jiv Fashion"
                width={220}
                height={82}
                unoptimized
                className="h-11 w-auto object-contain"
              />
            </div>
            <p className="text-[11px] font-semibold tracking-[0.26em] text-[#F3EADD] uppercase">
              JIV FASHION Atelier
            </p>
            <h1 className="mt-1.5 font-serif text-2xl font-medium tracking-wide text-[#F8EDDA]">
              {showForgotPassword
                ? "Admin Recovery Verification"
                : "Staff CMS Sign-In"}
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-[#E7DED2]">
              {showForgotPassword
                ? "Request a 6-digit verification code sent directly to dharmsenjaliya2@gmail.com to approve Admin access."
                : "Restricted to authorized Atelier administrators, accountants, and merchandisers."}
            </p>
          </div>

          {!showForgotPassword ? (
            <form onSubmit={handleStaffSignIn} className="space-y-5 p-6">
              {currentEmail && !loginError && (
                <div className="flex items-start gap-2.5 border border-[#874E2B]/40 bg-[#F3EADD] p-3 text-xs text-[#2D2020]">
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#8C4A30]"
                    aria-hidden="true"
                  />
                  <div className="space-y-1.5">
                    <p>
                      Currently signed in as{" "}
                      <span className="font-semibold">{currentEmail}</span>,
                      which lacks staff CMS access. Sign in with a staff account
                      below.
                    </p>
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="inline-flex min-h-9 cursor-pointer items-center gap-1.5 border border-[#874E2B] px-2.5 py-1 text-[11px] font-semibold tracking-wider text-[#874E2B] uppercase transition-colors hover:bg-[#461D28] hover:text-[#F8EDDA]"
                    >
                      <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                      Sign Out Current Session
                    </button>
                  </div>
                </div>
              )}

              {loginError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 border border-[#8C4A30] bg-[#F3EADD] p-3 text-xs text-[#31121B]"
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#8C4A30]"
                    aria-hidden="true"
                  />
                  <span>{loginError}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="staff-email"
                  className="block text-[11px] font-semibold tracking-[0.16em] text-[#695B53] uppercase"
                >
                  Staff Email
                </label>
                <input
                  id="staff-email"
                  type="email"
                  required
                  maxLength={254}
                  autoComplete="email"
                  value={loginEmail}
                  onChange={(event) => setLoginEmail(event.target.value)}
                  placeholder="dharmsenjaliya2@gmail.com"
                  className="min-h-11 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3.5 py-2.5 text-sm text-[#2D2020] placeholder:text-[#695B53]/60 focus:border-[#461D28] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="staff-password"
                    className="block text-[11px] font-semibold tracking-[0.16em] text-[#695B53] uppercase"
                  >
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setShowForgotPassword(true);
                      setLoginError(null);
                      setRecoveryError(null);
                    }}
                    className="cursor-pointer text-[11px] font-semibold text-[#874E2B] underline-offset-4 hover:text-[#461D28] hover:underline"
                  >
                    Forgot Password?
                  </button>
                </div>
                <input
                  id="staff-password"
                  type="password"
                  required
                  maxLength={256}
                  autoComplete="current-password"
                  value={loginPassword}
                  onChange={(event) => setLoginPassword(event.target.value)}
                  placeholder="Enter staff password"
                  className="min-h-11 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3.5 py-2.5 text-sm text-[#2D2020] placeholder:text-[#695B53]/60 focus:border-[#461D28] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={loginSubmitting}
                className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 bg-[#461D28] px-4 py-2.5 text-xs font-semibold tracking-[0.18em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                {loginSubmitting ? "Verifying Staff Access..." : "Sign In to CMS"}
              </button>

              <div className="flex items-center justify-between border-t border-[#E7DED2] pt-4 text-xs text-[#695B53]">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck
                    className="h-4 w-4 text-[#874E2B]"
                    aria-hidden="true"
                  />
                  Live Staff Auth
                </span>
                <Link
                  href="/"
                  className="inline-flex min-h-10 items-center gap-1 font-medium text-[#461D28] underline-offset-4 hover:underline"
                >
                  Return to Storefront
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </form>
          ) : (
            <form onSubmit={handleVerifyRecoveryCode} className="space-y-4 p-6">
              <div className="border border-[#E7DED2] bg-[#F3EADD]/60 p-3.5 text-xs text-[#2D2020]">
                <p className="text-[10px] font-bold tracking-[0.14em] text-[#874E2B] uppercase">
                  Authorized Recovery Email
                </p>
                <p className="mt-1 flex items-center gap-1.5 font-mono text-xs font-semibold text-[#461D28]">
                  <Mail className="h-3.5 w-3.5 text-[#874E2B]" aria-hidden="true" />
                  <span>dharmsenjaliya2@gmail.com</span>
                </p>
              </div>

              {recoveryMessage ? (
                <div className="border border-[#461D28]/30 bg-[#F3EADD] p-3 text-xs font-medium text-[#461D28]">
                  {recoveryMessage}
                </div>
              ) : null}

              {recoveryError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 border border-[#8C4A30] bg-[#F3EADD] p-3 text-xs text-[#31121B]"
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#8C4A30]"
                    aria-hidden="true"
                  />
                  <span>{recoveryError}</span>
                </div>
              ) : null}

              <button
                type="button"
                disabled={recoverySending}
                onClick={() => void handleSendRecoveryCode()}
                className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 border border-[#461D28] bg-[#FCF9F3] px-4 py-2.5 text-xs font-bold tracking-[0.15em] text-[#461D28] uppercase transition-colors hover:bg-[#F3EADD] disabled:opacity-60"
              >
                <Mail className="h-4 w-4" aria-hidden="true" />
                {recoverySending
                  ? "Sending Code..."
                  : recoveryCodeSent
                    ? "Resend Code to dharmsenjaliya2@gmail.com"
                    : "Send Verification Code to Email"}
              </button>

              <div className="space-y-1.5 pt-1">
                <label
                  htmlFor="admin-recovery-code"
                  className="block text-[11px] font-semibold tracking-[0.16em] text-[#695B53] uppercase"
                >
                  6-Digit Email Code
                </label>
                <input
                  id="admin-recovery-code"
                  type="text"
                  inputMode="numeric"
                  required
                  maxLength={6}
                  value={recoveryCode}
                  onChange={(e) =>
                    setRecoveryCode(
                      e.target.value.replace(/\D/g, "").slice(0, 6)
                    )
                  }
                  placeholder="Enter 6-digit code"
                  className="min-h-11 w-full border border-[#E7DED2] bg-white px-3.5 py-2.5 font-mono text-sm tracking-[0.22em] text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="admin-recovery-new-password"
                  className="block text-[11px] font-semibold tracking-[0.16em] text-[#695B53] uppercase"
                >
                  New Password (Optional, min 8 chars)
                </label>
                <input
                  id="admin-recovery-new-password"
                  type="password"
                  maxLength={256}
                  autoComplete="new-password"
                  value={recoveryNewPassword}
                  onChange={(e) => setRecoveryNewPassword(e.target.value)}
                  placeholder="Set new staff password (if using Supabase Auth)"
                  className="min-h-11 w-full border border-[#E7DED2] bg-white px-3.5 py-2.5 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={recoveryVerifying || recoveryCode.length < 6}
                className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 bg-[#461D28] px-4 py-2.5 text-xs font-semibold tracking-[0.18em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                {recoveryVerifying
                  ? "Verifying Code..."
                  : "Verify Code & Approve Admin Access"}
              </button>

              <div className="flex items-center justify-between border-t border-[#E7DED2] pt-3 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setShowForgotPassword(false);
                    setRecoveryError(null);
                  }}
                  className="cursor-pointer font-semibold text-[#461D28] underline-offset-4 hover:underline"
                >
                  Back to Password Login
                </button>
                <Link
                  href="/"
                  className="font-medium text-[#695B53] hover:text-[#461D28]"
                >
                  Storefront
                </Link>
              </div>
            </form>
          )}
        </div>
      </div>
    );
  }

  const activeDefinition =
    ALL_ADMIN_SECTIONS.find((s) => s.id === activeSection) ??
    ALL_ADMIN_SECTIONS[0];

  return (
    <div className="flex min-h-screen bg-[#FCF9F3] text-[#2D2020]">
      {/* Fixed Non-Scrolling Sticky Left Sidebar (Desktop) */}
      <aside className="hidden w-72 shrink-0 flex-col border-r border-[#461D28] bg-[#31121B] text-[#F8EDDA] lg:sticky lg:top-0 lg:flex lg:h-screen lg:overflow-y-auto">
        <div className="shrink-0 border-b border-[#461D28] px-6 py-5">
          <Link href="/admin" className="inline-block">
            <Image
              src={
                !data?.settings.store_config?.store_profile?.logo_url?.trim() ||
                data.settings.store_config.store_profile.logo_url.trim() ===
                  "/images/jiv-fashion-logo.png" ||
                data.settings.store_config.store_profile.logo_url.trim() ===
                  "/images/jiv-fashion-logo.jpg"
                  ? "/images/jiv-fashion-logo-light.png"
                  : data.settings.store_config.store_profile.logo_url.trim()
              }
              alt={
                data?.settings.store_config?.store_profile?.brand_name?.trim() ||
                "JIV FASHION"
              }
              width={220}
              height={82}
              unoptimized
              className="h-11 w-auto object-contain"
            />
          </Link>
          <p className="mt-2 text-[10px] font-semibold tracking-[0.24em] text-[#E7DED2] uppercase">
            Atelier Operations CMS
          </p>
        </div>

        <nav
          aria-label="Admin Dashboard Navigation"
          className="flex-1 space-y-5 px-3 py-4"
        >
          {ADMIN_SECTION_GROUPS.map((group) => (
            <div key={group.title}>
              <p className="mb-1.5 px-3 text-[10px] font-bold tracking-[0.2em] text-[#E7DED2]/65 uppercase">
                {group.title}
              </p>
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleNavigateSection(item.id)}
                      aria-current={isActive ? "page" : undefined}
                      className={cn(
                        "flex min-h-10 w-full cursor-pointer items-center gap-3 border-l-2 px-3 py-2 text-left text-xs font-semibold tracking-[0.06em] transition-colors",
                        isActive
                          ? "border-[#874E2B] bg-[#461D28] text-[#F8EDDA]"
                          : "border-transparent text-[#E7DED2] hover:bg-[#461D28]/60 hover:text-[#F8EDDA]"
                      )}
                    >
                      <Icon
                        className={cn(
                          "h-4 w-4 shrink-0",
                          isActive ? "text-[#F8EDDA]" : "text-[#E7DED2]/85"
                        )}
                        aria-hidden="true"
                      />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="shrink-0 border-t border-[#461D28] p-4">
          <div className="border border-[#461D28] bg-[#461D28]/55 p-3.5 text-xs">
            <p className="text-[10px] font-semibold tracking-[0.18em] text-[#E7DED2] uppercase">
              Active Staff Operator
            </p>
            <p className="mt-1 truncate font-medium text-[#F8EDDA]">
              {currentEmail ?? "admin@jivfashion.in"}
            </p>
            <Link
              href="/"
              prefetch={false}
              onClick={() => notifyStorefrontUpdated("preview")}
              className="mt-3 inline-flex min-h-10 w-full cursor-pointer items-center justify-center gap-1.5 border border-[#874E2B] bg-[#31121B] px-3 py-2 text-[11px] font-semibold tracking-[0.14em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#874E2B]"
            >
              <span>View Live Storefront</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </aside>

      {/* Main Content Column (Scrolls Independently) */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 border-b border-[#E7DED2] bg-[#FCF9F3]/95 backdrop-blur-sm">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6 lg:px-8">
            <div className="flex min-w-0 flex-wrap items-center gap-2.5 sm:gap-3">
              <span className="font-serif text-lg font-semibold tracking-[0.16em] text-[#461D28] lg:hidden">
                JIV CMS
              </span>

              <span
                className={cn(
                  "inline-flex items-center gap-1.5 border px-2.5 py-1 text-[11px] font-semibold tracking-[0.12em] uppercase",
                  authMode === "demo"
                    ? "border-[#874E2B] bg-[#F3EADD] text-[#874E2B]"
                    : "border-[#461D28] bg-[#461D28] text-[#F8EDDA]"
                )}
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {authMode === "demo" ? "Demo CMS Mode" : "Supabase Staff Auth"}
              </span>

              <span className="truncate text-xs text-[#695B53]">
                {currentEmail ?? "admin@jivfashion.in"}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void refresh()}
                disabled={refreshing}
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 border border-[#E7DED2] bg-[#F3EADD] px-3.5 py-2 text-xs font-semibold tracking-[0.08em] text-[#2D2020] transition-colors hover:border-[#874E2B] hover:bg-[#E7DED2] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <RefreshCw
                  className={cn(
                    "h-3.5 w-3.5 text-[#874E2B]",
                    refreshing && "animate-spin"
                  )}
                  aria-hidden="true"
                />
                <span>{refreshing ? "Refreshing..." : "Refresh Data"}</span>
              </button>

              <Link
                href="/"
                prefetch={false}
                onClick={() => notifyStorefrontUpdated("preview")}
                className="inline-flex min-h-10 items-center gap-1.5 border border-[#461D28] bg-[#FCF9F3] px-3.5 py-2 text-xs font-semibold tracking-[0.08em] text-[#461D28] transition-colors hover:bg-[#461D28] hover:text-[#F8EDDA]"
              >
                <span>View Live Storefront</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>

              {authMode === "supabase" && (
                <button
                  type="button"
                  onClick={() => void handleSignOut()}
                  className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 bg-[#461D28] px-3.5 py-2 text-xs font-semibold tracking-[0.08em] text-[#F8EDDA] transition-colors hover:bg-[#31121B]"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              )}
            </div>
          </div>

          {/* Mobile Horizontal Section Switcher */}
          <nav
            aria-label="Mobile Admin Sections"
            className="flex items-center gap-2 overflow-x-auto border-t border-[#E7DED2] bg-[#F3EADD]/60 px-4 py-2 lg:hidden"
          >
            {ALL_ADMIN_SECTIONS.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigateSection(item.id)}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-2 border px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors",
                    isActive
                      ? "border-[#461D28] bg-[#461D28] text-[#F8EDDA]"
                      : "border-[#E7DED2] bg-[#FCF9F3] text-[#2D2020] hover:border-[#874E2B]"
                  )}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </header>

        {/* Main Workspace */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="mb-6 flex flex-col justify-between gap-2 border-b border-[#E7DED2] pb-4 sm:flex-row sm:items-end">
            <div>
              <p className="text-[11px] font-semibold tracking-[0.22em] text-[#874E2B] uppercase">
                JIV FASHION Executive Console · {activeDefinition.group}
              </p>
              <h1 className="mt-1 font-serif text-2xl font-semibold text-[#31121B] sm:text-3xl">
                {activeDefinition.label}
              </h1>
            </div>
            {lastSyncedAt && (
              <p className="text-xs text-[#695B53]">
                Synced{" "}
                {lastSyncedAt.toLocaleTimeString("en-IN", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
              </p>
            )}
          </div>

          {data?.dbHealth && !data.dbHealth.ok ? (
            <div
              role="alert"
              className="mb-6 border border-[#8C4A30] bg-[#F3EADD] px-4 py-4 text-xs text-[#31121B]"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#8C4A30]"
                    aria-hidden="true"
                  />
                  <div className="space-y-1">
                    <p className="font-bold tracking-[0.08em] text-[#461D28] uppercase">
                      Supabase Database Action Required
                      {data.dbHealth.code ? ` (${data.dbHealth.code})` : ""}
                    </p>
                    <p className="leading-relaxed text-[#2D2020]">
                      {data.dbHealth.message}
                    </p>
                    {data.dbHealth.requiresGrantMigration ? (
                      <p className="text-[11px] text-[#695B53]">
                        Open your Supabase Dashboard → SQL Editor and run{" "}
                        <code className="bg-white px-1.5 py-0.5 font-mono text-[#461D28]">
                          {data.dbHealth.fixSqlPath}
                        </code>{" "}
                        so Admin changes save and apply across every Storefront
                        section.
                      </p>
                    ) : null}
                  </div>
                </div>
                {data.dbHealth.requiresGrantMigration ? (
                  <button
                    type="button"
                    onClick={() => void handleCopyRepairSql()}
                    className="inline-flex min-h-9 shrink-0 cursor-pointer items-center gap-1.5 bg-[#461D28] px-3.5 py-1.5 text-[11px] font-bold tracking-[0.12em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B]"
                  >
                    <span>
                      {copiedRepairSql
                        ? "Copied Repair SQL!"
                        : "Copy Repair SQL"}
                    </span>
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}

          {error && (
            <div
              role="alert"
              className="mb-6 flex flex-wrap items-center justify-between gap-3 border border-[#8C4A30] bg-[#F3EADD] px-4 py-3 text-sm text-[#31121B]"
            >
              <div className="flex items-center gap-2.5">
                <AlertCircle
                  className="h-4 w-4 shrink-0 text-[#8C4A30]"
                  aria-hidden="true"
                />
                <span>{error}</span>
              </div>
              <button
                type="button"
                onClick={() => void refresh()}
                className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 bg-[#461D28] px-3.5 py-1.5 text-xs font-semibold tracking-wider text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B]"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry
              </button>
            </div>
          )}

          {loading && !data ? (
            <div className="space-y-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {Array.from({ length: 4 }).map((_, index) => (
                  <div
                    key={index}
                    className="h-28 animate-pulse border border-[#E7DED2] bg-[#F3EADD]"
                  />
                ))}
              </div>
              <div className="h-80 animate-pulse border border-[#E7DED2] bg-[#F3EADD]" />
            </div>
          ) : data ? (
            <>
              {activeSection === "overview" && (
                <AdminOverviewSection
                  data={data}
                  onNavigate={handleNavigateSection}
                  onRefresh={refresh}
                />
              )}
              {activeSection === "analytics" && (
                <AdminAnalyticsSection
                  data={data}
                  onChangeDays={handleChangeDays}
                  loadingDays={loadingDays}
                />
              )}
              {activeSection === "marketing" && (
                <AdminMarketingPixelSection
                  data={data}
                  onRefresh={refresh}
                />
              )}
              {activeSection === "orders" && (
                <AdminOrdersSection data={data} onRefresh={refresh} />
              )}
              {activeSection === "invoices" && (
                <AdminInvoicesQuotationsSection
                  data={data}
                  onRefresh={refresh}
                />
              )}
              {activeSection === "repeat-orders" && (
                <AdminRepeatOrdersSection data={data} />
              )}
              {activeSection === "returns" && (
                <AdminReturnsExchangesSection
                  data={data}
                  onRefresh={refresh}
                />
              )}
              {activeSection === "accounting" && (
                <AdminAccountingTab data={data} onRefresh={refresh} />
              )}
              {activeSection === "products" && (
                <AdminCatalogTab data={data} onRefresh={refresh} />
              )}
              {activeSection === "customers" && (
                <AdminCustomersSection data={data} onRefresh={refresh} />
              )}
              {activeSection === "signed-in-customers" && (
                <SignedInCustomersSection data={data} onRefresh={refresh} />
              )}
              {activeSection === "coupons" && (
                <AdminCouponsSectionPanel data={data} onRefresh={refresh} />
              )}
              {activeSection === "home-builder" && (
                <AdminHomeBuilderSection
                  data={data}
                  onRefresh={refresh}
                />
              )}
              {activeSection === "branding" && (
                <AdminBrandingThemeSection
                  data={data}
                  onRefresh={refresh}
                />
              )}
              {activeSection === "whatsapp" && (
                <AdminWhatsAppSection
                  data={data}
                  onRefresh={refresh}
                />
              )}
              {activeSection === "payments" && (
                <AdminPaymentsCodSection
                  data={data}
                  onRefresh={refresh}
                />
              )}
              {activeSection === "couriers" && (
                <AdminCouriersSection
                  data={data}
                  onRefresh={refresh}
                />
              )}
              {activeSection === "account" && (
                <AdminAccountActivitySection
                  data={data}
                  onRefresh={refresh}
                />
              )}
            </>
          ) : null}
        </main>
      </div>
    </div>
  );
}
