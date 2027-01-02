import { randomInt } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  resolveSmsOtpProvider,
  sendDirectSmsOrWhatsAppOtp,
} from "@/lib/auth/customer-otp-providers";
import {
  checkOtpSendRateLimit,
  normalizeIndianPhone,
  recordOtpSent,
  setOtpChallengeCookie,
} from "@/lib/auth/customer-session";
import {
  isAdminEmailTransportConfigured,
  sendCustomerLoginOtpEmail,
} from "@/lib/email/mailer";
import {
  formatZodError,
  SendOtpBodySchema,
} from "@/lib/security/validation";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { createSupabaseServerClient } from "@/lib/supabase/server";

function generateSixDigitOtp(): string {
  return String(randomInt(100000, 1000000));
}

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

  const { channel } = parsed.data;

  // 1. Email OTP Sign-In Channel
  if (channel === "email") {
    const cleanEmail = parsed.data.email!.trim().toLowerCase();
    const challengeKey = `email:${cleanEmail}`;
    const rateLimit = checkOtpSendRateLimit(challengeKey);
    if (!rateLimit.allowed) {
      return NextResponse.json(
        {
          error: `Please wait ${rateLimit.retryAfterSeconds} seconds before requesting another OTP.`,
          retryAfterSeconds: rateLimit.retryAfterSeconds,
        },
        {
          status: 429,
          headers: { "Retry-After": String(rateLimit.retryAfterSeconds) },
        }
      );
    }

    if (isAdminEmailTransportConfigured()) {
      const otp = generateSixDigitOtp();
      try {
        await sendCustomerLoginOtpEmail({
          toEmail: cleanEmail,
          code: otp,
          expiresMinutes: 10,
        });
        await setOtpChallengeCookie("", challengeKey, otp);
        return NextResponse.json({
          sent: true,
          channel: "email",
          email: cleanEmail,
          delivery: "mailer",
          demoMode: false,
        });
      } catch (err) {
        console.error("[customer/send-otp] Mailer email OTP error:", err);
        return NextResponse.json(
          { error: "Unable to send email OTP. Check SMTP/Resend settings." },
          { status: 500 }
        );
      }
    }

    if (isSupabaseConfigured()) {
      const supabase = await createSupabaseServerClient();
      if (!supabase) {
        return NextResponse.json(
          { error: "Supabase client is not configured." },
          { status: 500 }
        );
      }

      const { error } = await supabase.auth.signInWithOtp({
        email: cleanEmail,
        options: { shouldCreateUser: true },
      });

      if (error) {
        return NextResponse.json(
          { error: error.message || "Unable to send email verification OTP." },
          { status: 400 }
        );
      }

      recordOtpSent(challengeKey);
      return NextResponse.json({
        sent: true,
        channel: "email",
        email: cleanEmail,
        delivery: "supabase",
        demoMode: false,
      });
    }

    return NextResponse.json(
      {
        error:
          "Email OTP delivery is not configured. Configure Supabase Email Auth or SMTP_PASS / RESEND_API_KEY.",
      },
      { status: 503 }
    );
  }

  // 2. Mobile SMS OTP Channel (MSG91 / 2Factor / Fast2SMS / Twilio / WhatsApp Cloud / Supabase Phone)
  const normalized = normalizeIndianPhone(parsed.data.phone ?? "");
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

  const smsStatus = await resolveSmsOtpProvider();

  if (
    smsStatus.provider !== "none" &&
    smsStatus.provider !== "supabase_phone"
  ) {
    const otp = generateSixDigitOtp();
    try {
      await sendDirectSmsOrWhatsAppOtp({
        provider: smsStatus.provider,
        last10: normalized.last10,
        e164: normalized.e164,
        otp,
      });
      if (smsStatus.provider === "twilio_verify") {
        recordOtpSent(normalized.last10);
      } else {
        await setOtpChallengeCookie(normalized.e164, normalized.last10, otp);
      }
      return NextResponse.json({
        sent: true,
        channel: "sms",
        phoneE164: normalized.e164,
        last10: normalized.last10,
        delivery: smsStatus.provider,
        demoMode: false,
      });
    } catch (err) {
      console.error("[customer/send-otp] SMS gateway error:", err);
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? err.message
              : "Unable to send SMS OTP. Check your SMS gateway keys or use Email OTP.",
        },
        { status: 502 }
      );
    }
  }

  if (smsStatus.provider !== "supabase_phone") {
    return NextResponse.json(
      {
        error:
          "Mobile SMS OTP requires an active SMS provider (MSG91, 2Factor, Fast2SMS, Twilio, or Supabase Phone Auth). Switch to Email OTP above to sign in right away.",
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
    const msgLower = error.message.toLowerCase();
    const isProviderDisabled =
      msgLower.includes("phone") ||
      msgLower.includes("provider") ||
      msgLower.includes("sms");
    return NextResponse.json(
      {
        error: isProviderDisabled
          ? "Mobile SMS OTP provider is currently disabled in Supabase. Use Email OTP above to sign in right away, or add Twilio / MSG91 / 2Factor / Fast2SMS keys in Vercel."
          : error.message || "Unable to send OTP via SMS.",
      },
      { status: isProviderDisabled ? 503 : 400 }
    );
  }

  recordOtpSent(normalized.last10);

  return NextResponse.json({
    sent: true,
    channel: "sms",
    phoneE164: normalized.e164,
    last10: normalized.last10,
    delivery: "supabase_phone",
    demoMode: false,
  });
}
