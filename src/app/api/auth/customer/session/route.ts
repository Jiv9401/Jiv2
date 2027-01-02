import { NextRequest, NextResponse } from "next/server";
import { getCustomerAuthCapabilities } from "@/lib/auth/customer-otp-providers";
import {
  clearCustomerSessionCookie,
  clearOtpChallengeCookie,
  getCustomerSessionFromCookies,
  normalizeIndianPhone,
  setCustomerSessionCookie,
} from "@/lib/auth/customer-session";
import { getOrdersForVerifiedCustomer } from "@/lib/data/store";
import {
  markCustomerSignedOut,
  recordCustomerSignIn,
} from "@/lib/data/customer-signins";
import { sanitizeSafeUrl } from "@/lib/security/sanitize";
import {
  CustomerProfilePatchSchema,
  formatZodError,
} from "@/lib/security/validation";
import { getCurrentUserContext, isStaffRole } from "@/lib/supabase/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type {
  Order,
  OrderItem,
  OrderStatus,
  Shipment,
  ShippingAddress,
} from "@/types/database";

const CURRENT_ORDER_STATUSES: ReadonlySet<OrderStatus> = new Set([
  "pending",
  "paid",
  "confirmed",
  "packed",
  "shipped",
]);

const PREVIOUS_ORDER_STATUSES: ReadonlySet<OrderStatus> = new Set([
  "delivered",
  "cancelled",
  "refunded",
]);

function resolveShipmentRecord(
  raw: Shipment | Shipment[] | null | undefined
): Shipment | null {
  if (!raw) return null;
  const shipment = Array.isArray(raw) ? raw[0] ?? null : raw;
  if (!shipment) return null;
  return {
    ...shipment,
    tracking_url: shipment.tracking_url
      ? sanitizeSafeUrl(shipment.tracking_url, {
          allowRelative: false,
          allowHttpInDev: false,
        })
      : null,
  };
}

function sanitizeOrderForCustomer(order: Order) {
  const sanitizedItems = (order.items ?? []).map((item) => {
    const publicItem = { ...item } as Omit<OrderItem, "unit_cogs_inr"> & {
      unit_cogs_inr?: number;
    };
    delete publicItem.unit_cogs_inr;
    return publicItem as Omit<OrderItem, "unit_cogs_inr">;
  });

  return {
    ...order,
    shipment: resolveShipmentRecord(
      order.shipment as Shipment | Shipment[] | null | undefined
    ),
    items: sanitizedItems,
  };
}

export async function GET() {
  const [session, authCapabilities] = await Promise.all([
    getCustomerSessionFromCookies(),
    getCustomerAuthCapabilities(),
  ]);

  if (!session) {
    return NextResponse.json({
      authenticated: false,
      customer: null,
      currentOrders: [],
      previousOrders: [],
      authCapabilities,
    });
  }

  const matchingOrders = await getOrdersForVerifiedCustomer({
    userId: session.userId,
    verifiedPhoneLast10:
      session.phoneVerified !== false ? session.last10 : null,
    verifiedEmail: session.emailVerified ? session.email : null,
  });

  const currentOrders = matchingOrders
    .filter((order) => CURRENT_ORDER_STATUSES.has(order.order_status))
    .map(sanitizeOrderForCustomer);

  const previousOrders = matchingOrders
    .filter((order) => PREVIOUS_ORDER_STATUSES.has(order.order_status))
    .map(sanitizeOrderForCustomer);

  const latestMatchedOrder = matchingOrders[0];

  return NextResponse.json({
    authenticated: true,
    customer: {
      phoneE164: session.phoneE164,
      last10: session.last10,
      fullName: session.fullName ?? latestMatchedOrder?.customer_name ?? null,
      email: session.email ?? latestMatchedOrder?.customer_email ?? null,
      savedAddress:
        session.savedAddress ?? latestMatchedOrder?.shipping_address ?? null,
      userId: session.userId ?? null,
    },
    currentOrders,
    previousOrders,
    authCapabilities,
  });
}

export async function PATCH(request: NextRequest) {
  const session = await getCustomerSessionFromCookies();
  if (!session) {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 }
    );
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const parsed = CustomerProfilePatchSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: formatZodError(parsed.error) },
      { status: 400 }
    );
  }

  const body = parsed.data;

  let nextFullName = session.fullName;
  if (body.fullName !== undefined) {
    nextFullName = body.fullName ? body.fullName.trim() || null : null;
  }

  let nextEmail = session.email;
  if (body.email !== undefined) {
    nextEmail = body.email ? body.email.trim().toLowerCase() || null : null;
  }

  let nextSavedAddress = session.savedAddress ?? null;
  if (body.savedAddress !== undefined) {
    if (body.savedAddress === null) {
      nextSavedAddress = null;
    } else {
      const addr = body.savedAddress;
      const normalizedPhone = addr.phone
        ? normalizeIndianPhone(addr.phone)
        : { valid: false, e164: "" };

      const sanitizedAddress: ShippingAddress = {
        full_name: addr.full_name || nextFullName || "",
        email: addr.email || nextEmail || "",
        phone: normalizedPhone.valid ? normalizedPhone.e164 : session.phoneE164,
        line1: addr.line1 || "",
        ...(addr.line2 ? { line2: addr.line2 } : {}),
        city: addr.city || "",
        state: addr.state || "",
        pincode: addr.pincode || "",
        country: addr.country || "India",
      };

      nextSavedAddress = sanitizedAddress;
      if (!nextFullName && sanitizedAddress.full_name) {
        nextFullName = sanitizedAddress.full_name;
      }
      if (!nextEmail && sanitizedAddress.email) {
        nextEmail = sanitizedAddress.email;
      }
    }
  }

  const emailStillVerified =
    Boolean(session.emailVerified) &&
    Boolean(session.email) &&
    nextEmail === session.email;

  const updated = await setCustomerSessionCookie({
    phoneE164: session.phoneE164,
    last10: session.last10,
    phoneVerified: session.phoneVerified,
    emailVerified: emailStillVerified,
    fullName: nextFullName,
    email: nextEmail,
    savedAddress: nextSavedAddress,
    userId: session.userId ?? null,
  });

  await recordCustomerSignIn({
    userId: updated.userId ?? null,
    phoneE164: updated.phoneE164,
    phoneLast10: updated.last10,
    email: updated.email,
    fullName: updated.fullName,
    phoneVerified: updated.phoneVerified,
    emailVerified: updated.emailVerified,
    savedAddress: updated.savedAddress ?? null,
    incrementCount: false,
  });

  return NextResponse.json({
    updated: true,
    customer: {
      phoneE164: updated.phoneE164,
      last10: updated.last10,
      fullName: updated.fullName,
      email: updated.email,
      savedAddress: updated.savedAddress ?? null,
      userId: updated.userId ?? null,
    },
  });
}

export async function DELETE() {
  const existingSession = await getCustomerSessionFromCookies();
  await clearCustomerSessionCookie();
  await clearOtpChallengeCookie();

  if (existingSession) {
    await markCustomerSignedOut({
      phoneLast10: existingSession.last10,
      email: existingSession.email,
    });
  }

  if (isSupabaseConfigured()) {
    try {
      const ctx = await getCurrentUserContext();
      if (ctx.mode === "supabase" && ctx.userId && !isStaffRole(ctx.role)) {
        const supabase = await createSupabaseServerClient();
        if (supabase) {
          await supabase.auth.signOut();
        }
      }
    } catch {
      // Non-fatal on logout
    }
  }

  return NextResponse.json({
    signedOut: true,
    authenticated: false,
  });
}
