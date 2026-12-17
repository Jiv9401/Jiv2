import { NextRequest, NextResponse } from "next/server";
import {
  checkOtpVerifyLockout,
  normalizeIndianPhone,
  recordOtpVerifyFailure,
  resetOtpVerifyAttempts,
  setCustomerSessionCookie,
} from "@/lib/auth/customer-session";
import { getOrdersForVerifiedCustomer } from "@/lib/data/store";
import {
  formatZodError,
  VerifyOtpBodySchema,
} from "@/lib/security/validation";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { ShippingAddress } from "@/types/database";

function pickTrimmedString(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export async function POST(request: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { verified: false, error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const parsed = VerifyOtpBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { verified: false, error: formatZodError(parsed.error) },
      { status: 400 }
    );
  }

  const normalized = normalizeIndianPhone(parsed.data.phone);
  if (!normalized.valid) {
    return NextResponse.json(
      {
        verified: false,
        error: "Please enter a valid 10-digit Indian mobile number.",
      },
      { status: 400 }
    );
  }

  const otp = parsed.data.otp;

  const lockout = checkOtpVerifyLockout(normalized.last10);
  if (!lockout.allowed) {
    return NextResponse.json(
      {
        verified: false,
        error: `Too many failed OTP attempts. Please try again in ${lockout.retryAfterSeconds} seconds.`,
        retryAfterSeconds: lockout.retryAfterSeconds,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(lockout.retryAfterSeconds),
        },
      }
    );
  }

  const useSupabasePhoneOtp =
    isSupabaseConfigured() && process.env.ENABLE_SUPABASE_PHONE_OTP === "true";

  if (!useSupabasePhoneOtp) {
    return NextResponse.json(
      {
        verified: false,
        error:
          "Live SMS OTP service is not configured. Please enable Supabase Phone Auth.",
      },
      { status: 503 }
    );
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      { verified: false, error: "Supabase client is not configured." },
      { status: 500 }
    );
  }

  const { data, error } = await supabase.auth.verifyOtp({
    phone: normalized.e164,
    token: otp,
    type: "sms",
  });

  if (error || !data.user) {
    const failure = recordOtpVerifyFailure(normalized.last10);
    if (failure.locked) {
      return NextResponse.json(
        {
          verified: false,
          error: `Too many failed OTP attempts. Please try again in ${failure.retryAfterSeconds} seconds.`,
          retryAfterSeconds: failure.retryAfterSeconds,
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(failure.retryAfterSeconds),
          },
        }
      );
    }

    return NextResponse.json(
      {
        verified: false,
        error: error?.message || "Invalid or expired OTP.",
        remainingAttempts: failure.remainingAttempts,
      },
      { status: 401 }
    );
  }

  resetOtpVerifyAttempts(normalized.last10);
  const userId = data.user.id;
  const supabaseEmail = pickTrimmedString(data.user.email)?.toLowerCase() ?? null;
  const supabaseFullName = pickTrimmedString(data.user.user_metadata?.full_name);

  const providedFullName = pickTrimmedString(parsed.data.fullName);
  const rawEmail = pickTrimmedString(parsed.data.email)?.toLowerCase() ?? null;

  // Auto-hydrate customer details & saved shipping address from verified customer orders only
  let hydratedFullName: string | null = null;
  let hydratedEmail: string | null = null;
  let hydratedAddress: ShippingAddress | null = null;

  try {
    const matchedOrders = await getOrdersForVerifiedCustomer({
      userId,
      verifiedPhoneLast10: normalized.last10,
    });
    const matchedOrder = matchedOrders[0];

    if (matchedOrder) {
      hydratedFullName =
        pickTrimmedString(matchedOrder.customer_name) ??
        pickTrimmedString(matchedOrder.shipping_address?.full_name);
      hydratedEmail =
        pickTrimmedString(matchedOrder.customer_email)?.toLowerCase() ??
        pickTrimmedString(matchedOrder.shipping_address?.email)?.toLowerCase() ??
        null;
      if (
        matchedOrder.shipping_address &&
        typeof matchedOrder.shipping_address === "object"
      ) {
        hydratedAddress = matchedOrder.shipping_address;
      }
    }
  } catch {
    // Non-fatal: proceed without order auto-hydration
  }

  const resolvedFullName =
    providedFullName ?? hydratedFullName ?? supabaseFullName ?? null;
  const resolvedEmail = rawEmail ?? hydratedEmail ?? supabaseEmail ?? null;

  const session = await setCustomerSessionCookie({
    phoneE164: normalized.e164,
    last10: normalized.last10,
    fullName: resolvedFullName,
    email: resolvedEmail,
    savedAddress: hydratedAddress,
    userId,
  });

  return NextResponse.json({
    verified: true,
    demoMode: !useSupabasePhoneOtp,
    customer: {
      phoneE164: session.phoneE164,
      last10: session.last10,
      fullName: session.fullName,
      email: session.email,
      savedAddress: session.savedAddress ?? null,
      userId: session.userId ?? null,
    },
  });
}
