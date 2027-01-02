import { NextRequest, NextResponse, connection } from "next/server";
import {
  buildAdminDashboardPayload,
  type AnalyticsWindowDays,
} from "@/lib/admin/analytics";
import {
  checkDatabaseHealth,
  getActivityLogs,
  getAnalyticsEvents,
  getBlockedNumbers,
  getCollections,
  getCoupons,
  getCustomerEnquiries,
  getExpenses,
  getLedgerEntries,
  getManualInvoices,
  getNewsletterSubscribers,
  getOrders,
  getProducts,
  getReturnRequests,
  getSiteSettings,
  getStaffProfiles,
} from "@/lib/data/store";
import { getSignedInCustomers } from "@/lib/data/customer-signins";
import { getCustomerAuthCapabilities } from "@/lib/auth/customer-otp-providers";
import { requireRole } from "@/lib/supabase/auth";

export async function GET(request: NextRequest) {
  await connection();
  try {
    const session = await requireRole(["admin", "accountant", "merchandiser"]);

    const { searchParams } = new URL(request.url);
    const rawDays = searchParams.get("days");
    let analyticsDays: AnalyticsWindowDays = 30;

    if (rawDays !== null) {
      const trimmed = rawDays.trim();
      if (trimmed !== "7" && trimmed !== "30" && trimmed !== "60") {
        return NextResponse.json(
          { error: "Invalid days query parameter. Allowed values: 7, 30, 60." },
          { status: 400 }
        );
      }
      analyticsDays = Number(trimmed) as AnalyticsWindowDays;
    }

    const [
      orders,
      ledger,
      expenses,
      analytics,
      products,
      collections,
      coupons,
      settings,
      invoices,
      returnRequests,
      enquiries,
      subscribers,
      blockedNumbers,
      signedInCustomers,
      activityLogs,
      staffProfiles,
      dbHealth,
      authCapabilities,
    ] = await Promise.all([
      getOrders(),
      getLedgerEntries(),
      getExpenses(),
      getAnalyticsEvents(),
      getProducts({ includeInactive: true, includeInternal: true }),
      getCollections(),
      getCoupons(),
      getSiteSettings(),
      getManualInvoices(),
      getReturnRequests(),
      getCustomerEnquiries(),
      getNewsletterSubscribers(),
      getBlockedNumbers(),
      getSignedInCustomers(),
      getActivityLogs(),
      getStaffProfiles(),
      checkDatabaseHealth(),
      getCustomerAuthCapabilities(),
    ]);

    const payload = buildAdminDashboardPayload({
      orders,
      ledger,
      expenses,
      analytics,
      products,
      collections,
      coupons,
      settings,
      analyticsDays,
      invoices,
      returnRequests,
      enquiries,
      subscribers,
      blockedNumbers,
      signedInCustomers,
      activityLogs,
      staffProfiles,
      dbHealth,
      authCapabilities,
      mode: session.mode,
      user: {
        id: session.userId,
        email: session.email,
        fullName: session.profile?.full_name ?? null,
        role: session.role,
      },
    });

    return NextResponse.json(payload, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED_STAFF_ACCESS") {
      return NextResponse.json(
        { error: "Unauthorized staff access." },
        { status: 401 }
      );
    }
    if (err instanceof Error && err.message === "FORBIDDEN_ROLE") {
      return NextResponse.json(
        { error: "Forbidden: insufficient role permissions." },
        { status: 403 }
      );
    }
    console.error("[admin/dashboard] Unexpected error:", err);
    return NextResponse.json(
      { error: "Failed to load admin dashboard." },
      { status: 500 }
    );
  }
}
