import { randomInt } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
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

async function sendSmsViaMsg91(params: {
  last10: string;
  otp: string;
}): Promise<void> {
  const authKey = process.env.MSG91_AUTH_KEY!.trim();
  const templateId = process.env.MSG91_TEMPLATE_ID!.trim();

  const res = await fetch("https://control.msg91.com/api/v5/otp", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      authkey: authKey,
    },
    body: JSON.stringify({
      template_id: templateId,
      mobile: `91${params.last10}`,
      otp: params.otp,
    }),
    cache: "no-store",
  });

  const data = (await res.json().catch(() => null)) as {
    type?: string;
    message?: string;
  } | null;

  if (!res.ok || data?.type === "error") {
    throw new Error(data?.message || `MSG91 SMS OTP failed (${res.status}).`);
  }
}

async function sendSmsViaFast2Sms(params: {
  last10: string;
  otp: string;
}): Promise<void> {
  const apiKey = process.env.FAST2SMS_API_KEY!.trim();
  const route = process.env.FAST2SMS_ROUTE?.trim() || "otp";

  const res = await fetch("https://www.fast2sms.com/dev/bulkV2", {
    method: "POST",
    headers: {
      authorization: apiKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      route,
      variables_values: params.otp,
      numbers: params.last10,
    }),
    cache: "no-store",
  });

  const data = (await res.json().catch(() => null)) as {
    return?: boolean;
    message?: string | string[];
  } | null;

  if (!res.ok || data?.return === false) {
    const msg = Array.isArray(data?.message)
      ? data?.message.join(" ")
      : data?.message;
    throw new Error(msg || `Fast2SMS OTP delivery failed (${res.status}).`);
  }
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

  // 2. Mobile SMS OTP Channel (MSG91 -> Fast2SMS -> Supabase Phone Auth)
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

  const hasMsg91 = Boolean(
    process.env.MSG91_AUTH_KEY?.trim() && process.env.MSG91_TEMPLATE_ID?.trim()
  );
  const hasFast2Sms = Boolean(process.env.FAST2SMS_API_KEY?.trim());

  if (hasMsg91 || hasFast2Sms) {
    const otp = generateSixDigitOtp();
    try {
      if (hasMsg91) {
        await sendSmsViaMsg91({ last10: normalized.last10, otp });
      } else {
        await sendSmsViaFast2Sms({ last10: normalized.last10, otp });
      }
      await setOtpChallengeCookie(normalized.e164, normalized.last10, otp);
      return NextResponse.json({
        sent: true,
        channel: "sms",
        phoneE164: normalized.e164,
        last10: normalized.last10,
        delivery: hasMsg91 ? "msg91" : "fast2sms",
        demoMode: false,
      });
    } catch (err) {
      console.error("[customer/send-otp] SMS gateway error:", err);
      return NextResponse.json(
        {
          error:
            err instanceof Error
              ? err.message
              : "Unable to send SMS OTP. Please verify your SMS gateway credentials or use Email OTP.",
        },
        { status: 502 }
      );
    }
  }

  const useSupabasePhoneOtp =
    isSupabaseConfigured() && process.env.ENABLE_SUPABASE_PHONE_OTP === "true";

  if (!useSupabasePhoneOtp) {
    return NextResponse.json(
      {
        error:
          "SMS OTP provider is not configured yet. Configure MSG91 / Fast2SMS or Supabase Phone Auth (Twilio), or sign in using Email OTP.",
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
          ? "Mobile SMS OTP requires an active SMS provider (Twilio in Supabase Auth -> Providers -> Phone, or MSG91 / Fast2SMS in env). Meanwhile, switch to Email OTP above to sign in right away."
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
    delivery: "supabase",
    demoMode: false,
  });
}
