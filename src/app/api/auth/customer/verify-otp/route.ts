import { NextRequest, NextResponse } from "next/server";
import {
  resolveSmsOtpProvider,
  verifyTwilioVerifyCode,
} from "@/lib/auth/customer-otp-providers";
import {
  checkOtpVerifyLockout,
  clearOtpChallengeCookie,
  extractPhoneLast10,
  normalizeIndianPhone,
  recordOtpVerifyFailure,
  resetOtpVerifyAttempts,
  setCustomerSessionCookie,
  verifyOtpChallengeCookie,
} from "@/lib/auth/customer-session";
import { getOrdersForVerifiedCustomer } from "@/lib/data/store";
import { recordCustomerSignIn } from "@/lib/data/customer-signins";
import { isAdminEmailTransportConfigured } from "@/lib/email/mailer";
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

  const { channel, otp } = parsed.data;
  const providedFullName = pickTrimmedString(parsed.data.fullName);

  // 1. Email OTP Verification Channel
  if (channel === "email") {
    const cleanEmail = parsed.data.email!.trim().toLowerCase();
    const challengeKey = `email:${cleanEmail}`;

    const lockout = checkOtpVerifyLockout(challengeKey);
    if (!lockout.allowed) {
      return NextResponse.json(
        {
          verified: false,
          error: `Too many failed OTP attempts. Please try again in ${lockout.retryAfterSeconds} seconds.`,
          retryAfterSeconds: lockout.retryAfterSeconds,
        },
        {
          status: 429,
          headers: { "Retry-After": String(lockout.retryAfterSeconds) },
        }
      );
    }

    let userId: string | null = null;
    let supabaseFullName: string | null = null;

    if (isAdminEmailTransportConfigured()) {
      const ok = await verifyOtpChallengeCookie(challengeKey, otp);
      if (!ok) {
        return NextResponse.json(
          { verified: false, error: "Invalid or expired Email OTP." },
          { status: 401 }
        );
      }
      await clearOtpChallengeCookie();
    } else if (isSupabaseConfigured()) {
      const supabase = await createSupabaseServerClient();
      if (!supabase) {
        return NextResponse.json(
          { verified: false, error: "Supabase client is not configured." },
          { status: 500 }
        );
      }

      const { data, error } = await supabase.auth.verifyOtp({
        email: cleanEmail,
        token: otp,
        type: "email",
      });

      if (error || !data.user) {
        const failure = recordOtpVerifyFailure(challengeKey);
        return NextResponse.json(
          {
            verified: false,
            error: error?.message || "Invalid or expired Email OTP.",
            remainingAttempts: failure.remainingAttempts,
          },
          { status: failure.locked ? 429 : 401 }
        );
      }

      resetOtpVerifyAttempts(challengeKey);
      userId = data.user.id;
      supabaseFullName = pickTrimmedString(data.user.user_metadata?.full_name);
    } else {
      return NextResponse.json(
        {
          verified: false,
          error: "Email verification service is not configured.",
        },
        { status: 503 }
      );
    }

    let hydratedFullName: string | null = null;
    let hydratedPhoneE164 = "";
    let hydratedLast10 = "";
    let hydratedAddress: ShippingAddress | null = null;

    try {
      const matchedOrders = await getOrdersForVerifiedCustomer({
        userId,
        verifiedEmail: cleanEmail,
      });
      const matchedOrder = matchedOrders[0];
      if (matchedOrder) {
        hydratedFullName =
          pickTrimmedString(matchedOrder.customer_name) ??
          pickTrimmedString(matchedOrder.shipping_address?.full_name);
        const phoneDigits = extractPhoneLast10(
          matchedOrder.customer_phone || matchedOrder.shipping_address?.phone
        );
        if (phoneDigits) {
          hydratedLast10 = phoneDigits;
          hydratedPhoneE164 = `+91${phoneDigits}`;
        }
        if (
          matchedOrder.shipping_address &&
          typeof matchedOrder.shipping_address === "object"
        ) {
          hydratedAddress = matchedOrder.shipping_address;
        }
      }
    } catch {
      // Non-fatal
    }

    const session = await setCustomerSessionCookie({
      phoneE164: hydratedPhoneE164,
      last10: hydratedLast10,
      phoneVerified: false,
      emailVerified: true,
      fullName: providedFullName ?? hydratedFullName ?? supabaseFullName ?? null,
      email: cleanEmail,
      savedAddress: hydratedAddress,
      userId,
    });

    await recordCustomerSignIn({
      userId: session.userId ?? null,
      phoneE164: session.phoneE164,
      phoneLast10: session.last10,
      email: session.email,
      fullName: session.fullName,
      authChannel: "email",
      phoneVerified: false,
      emailVerified: true,
      savedAddress: session.savedAddress ?? null,
    });

    return NextResponse.json({
      verified: true,
      channel: "email",
      demoMode: false,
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

  // 2. Mobile SMS OTP Verification Channel
  const normalized = normalizeIndianPhone(parsed.data.phone ?? "");
  if (!normalized.valid) {
    return NextResponse.json(
      {
        verified: false,
        error: "Please enter a valid 10-digit Indian mobile number.",
      },
      { status: 400 }
    );
  }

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

  const smsStatus = await resolveSmsOtpProvider();
  let userId: string | null = null;
  let supabaseEmail: string | null = null;
  let supabaseFullName: string | null = null;

  if (smsStatus.provider === "twilio_verify") {
    const ok = await verifyTwilioVerifyCode({
      e164: normalized.e164,
      otp,
    });
    if (!ok) {
      const failure = recordOtpVerifyFailure(normalized.last10);
      return NextResponse.json(
        {
          verified: false,
          error: "Invalid or expired OTP.",
          remainingAttempts: failure.remainingAttempts,
        },
        { status: failure.locked ? 429 : 401 }
      );
    }
    resetOtpVerifyAttempts(normalized.last10);
  } else if (
    smsStatus.provider !== "none" &&
    smsStatus.provider !== "supabase_phone"
  ) {
    const ok = await verifyOtpChallengeCookie(normalized.last10, otp);
    if (!ok) {
      return NextResponse.json(
        { verified: false, error: "Invalid or expired OTP." },
        { status: 401 }
      );
    }
    await clearOtpChallengeCookie();
  } else if (smsStatus.provider === "supabase_phone") {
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
      return NextResponse.json(
        {
          verified: false,
          error: error?.message || "Invalid or expired OTP.",
          remainingAttempts: failure.remainingAttempts,
        },
        { status: failure.locked ? 429 : 401 }
      );
    }

    resetOtpVerifyAttempts(normalized.last10);
    userId = data.user.id;
    supabaseEmail = pickTrimmedString(data.user.email)?.toLowerCase() ?? null;
    supabaseFullName = pickTrimmedString(data.user.user_metadata?.full_name);
  } else {
    return NextResponse.json(
      {
        verified: false,
        error:
          "Live SMS OTP service is not configured yet. Please sign in with Email OTP.",
      },
      { status: 503 }
    );
  }

  const rawEmail = pickTrimmedString(parsed.data.email)?.toLowerCase() ?? null;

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
    // Non-fatal
  }

  const resolvedFullName =
    providedFullName ?? hydratedFullName ?? supabaseFullName ?? null;
  const resolvedEmail = rawEmail ?? hydratedEmail ?? supabaseEmail ?? null;

  const session = await setCustomerSessionCookie({
    phoneE164: normalized.e164,
    last10: normalized.last10,
    phoneVerified: true,
    emailVerified: false,
    fullName: resolvedFullName,
    email: resolvedEmail,
    savedAddress: hydratedAddress,
    userId,
  });

  await recordCustomerSignIn({
    userId: session.userId ?? null,
    phoneE164: session.phoneE164,
    phoneLast10: session.last10,
    email: session.email,
    fullName: session.fullName,
    authChannel: "sms",
    phoneVerified: true,
    emailVerified: false,
    savedAddress: session.savedAddress ?? null,
  });

  return NextResponse.json({
    verified: true,
    channel: "sms",
    demoMode: false,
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
