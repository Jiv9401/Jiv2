import { NextRequest, NextResponse } from "next/server";
import {
  checkOtpSendRateLimit,
  normalizeIndianPhone,
  recordOtpSent,
} from "@/lib/auth/customer-session";
import {
  formatZodError,
  SendOtpBodySchema,
} from "@/lib/security/validation";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const parsed = SendOtpBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: formatZodError(parsed.error) },
      { status: 400 }
    );
  }

  const normalized = normalizeIndianPhone(parsed.data.phone);
  if (!normalized.valid) {
    return NextResponse.json(
      { error: "Please enter a valid 10-digit Indian mobile number." },
      { status: 400 }
    );
  }

  const rateLimit = checkOtpSendRateLimit(normalized.last10);
  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        error: `Please wait ${rateLimit.retryAfterSeconds} seconds before requesting another OTP.`,
        retryAfterSeconds: rateLimit.retryAfterSeconds,
      },
      {
        status: 429,
        headers: {
          "Retry-After": String(rateLimit.retryAfterSeconds),
        },
      }
    );
  }

  const useSupabasePhoneOtp =
    isSupabaseConfigured() && process.env.ENABLE_SUPABASE_PHONE_OTP === "true";

  if (!useSupabasePhoneOtp) {
    return NextResponse.json(
      {
        error:
          "Live SMS OTP service is not configured. Configure Supabase Phone Auth (ENABLE_SUPABASE_PHONE_OTP=true).",
      },
      { status: 503 }
    );
  }

  const supabase = await createSupabaseServerClient();
  if (!supabase) {
    return NextResponse.json(
      { error: "Supabase client is not configured." },
      { status: 500 }
    );
  }

  const { error } = await supabase.auth.signInWithOtp({
    phone: normalized.e164,
  });

  if (error) {
    return NextResponse.json(
      { error: error.message || "Unable to send OTP via SMS." },
      { status: 400 }
    );
  }

  recordOtpSent(normalized.last10);

  return NextResponse.json({
    sent: true,
    phoneE164: normalized.e164,
    last10: normalized.last10,
    demoMode: false,
  });
}
