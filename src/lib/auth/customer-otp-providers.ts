import { isAdminEmailTransportConfigured } from "@/lib/email/mailer";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export type SmsOtpProviderKey =
  | "msg91"
  | "twofactor"
  | "fast2sms"
  | "twilio_verify"
  | "twilio_sms"
  | "whatsapp_cloud"
  | "supabase_phone"
  | "none";

export interface SmsOtpProviderStatus {
  provider: SmsOtpProviderKey;
  label: string;
  available: boolean;
}

export interface CustomerAuthCapabilities {
  smsOtpAvailable: boolean;
  smsProvider: SmsOtpProviderKey;
  smsProviderLabel: string;
  emailOtpAvailable: boolean;
  emailProvider: "mailer" | "supabase" | "none";
}

interface SupabasePhoneCache {
  enabled: boolean;
  expiresAt: number;
}

let cachedSupabasePhoneSetting: SupabasePhoneCache | null = null;

/**
 * Checks whether Supabase Auth actually has its external Phone provider enabled
 * (cached for 2 minutes so live UI and APIs never misreport disabled Phone Auth).
 */
export async function isSupabasePhoneAuthEnabled(): Promise<boolean> {
  if (
    !isSupabaseConfigured() ||
    process.env.ENABLE_SUPABASE_PHONE_OTP !== "true"
  ) {
    return false;
  }

  const now = Date.now();
  if (
    cachedSupabasePhoneSetting &&
    cachedSupabasePhoneSetting.expiresAt > now
  ) {
    return cachedSupabasePhoneSetting.enabled;
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  )?.trim();

  if (!supabaseUrl || !anonKey) {
    return false;
  }

  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/settings`, {
      headers: { apikey: anonKey },
      cache: "no-store",
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) {
      return false;
    }
    const data = (await res.json().catch(() => null)) as {
      external?: { phone?: boolean };
    } | null;
    const enabled = data?.external?.phone === true;
    cachedSupabasePhoneSetting = {
      enabled,
      expiresAt: now + 2 * 60 * 1000,
    };
    return enabled;
  } catch {
    return false;
  }
}

export async function resolveSmsOtpProvider(): Promise<SmsOtpProviderStatus> {
  if (
    process.env.MSG91_AUTH_KEY?.trim() &&
    process.env.MSG91_TEMPLATE_ID?.trim()
  ) {
    return { provider: "msg91", label: "MSG91 SMS OTP", available: true };
  }

  if (process.env.TWOFACTOR_API_KEY?.trim()) {
    return {
      provider: "twofactor",
      label: "2Factor.in SMS OTP",
      available: true,
    };
  }

  if (process.env.FAST2SMS_API_KEY?.trim()) {
    return {
      provider: "fast2sms",
      label: "Fast2SMS OTP",
      available: true,
    };
  }

  if (
    process.env.TWILIO_ACCOUNT_SID?.trim() &&
    process.env.TWILIO_AUTH_TOKEN?.trim()
  ) {
    if (process.env.TWILIO_VERIFY_SERVICE_SID?.trim()) {
      return {
        provider: "twilio_verify",
        label: "Twilio Verify SMS",
        available: true,
      };
    }
    if (process.env.TWILIO_PHONE_NUMBER?.trim()) {
      return {
        provider: "twilio_sms",
        label: "Twilio SMS",
        available: true,
      };
    }
  }

  if (
    process.env.META_WHATSAPP_ACCESS_TOKEN?.trim() &&
    process.env.META_WHATSAPP_PHONE_NUMBER_ID?.trim() &&
    process.env.META_WHATSAPP_OTP_TEMPLATE?.trim()
  ) {
    return {
      provider: "whatsapp_cloud",
      label: "WhatsApp Cloud OTP",
      available: true,
    };
  }

  if (await isSupabasePhoneAuthEnabled()) {
    return {
      provider: "supabase_phone",
      label: "Supabase Phone Auth",
      available: true,
    };
  }

  return {
    provider: "none",
    label: "Not Connected",
    available: false,
  };
}

export async function getCustomerAuthCapabilities(): Promise<CustomerAuthCapabilities> {
  const sms = await resolveSmsOtpProvider();
  const hasMailer = isAdminEmailTransportConfigured();
  const hasSupabase = isSupabaseConfigured();

  return {
    smsOtpAvailable: sms.available,
    smsProvider: sms.provider,
    smsProviderLabel: sms.label,
    emailOtpAvailable: hasMailer || hasSupabase,
    emailProvider: hasMailer ? "mailer" : hasSupabase ? "supabase" : "none",
  };
}

function getTwilioBasicAuthHeader(): string {
  const sid = process.env.TWILIO_ACCOUNT_SID!.trim();
  const token = process.env.TWILIO_AUTH_TOKEN!.trim();
  return `Basic ${Buffer.from(`${sid}:${token}`, "utf8").toString("base64")}`;
}

export async function sendDirectSmsOrWhatsAppOtp(params: {
  provider: Exclude<SmsOtpProviderKey, "supabase_phone" | "none">;
  last10: string;
  e164: string;
  otp: string;
}): Promise<void> {
  switch (params.provider) {
    case "msg91": {
      const res = await fetch("https://control.msg91.com/api/v5/otp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          authkey: process.env.MSG91_AUTH_KEY!.trim(),
        },
        body: JSON.stringify({
          template_id: process.env.MSG91_TEMPLATE_ID!.trim(),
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
        throw new Error(
          data?.message || `MSG91 SMS OTP failed (${res.status}).`
        );
      }
      return;
    }

    case "twofactor": {
      const apiKey = encodeURIComponent(process.env.TWOFACTOR_API_KEY!.trim());
      const template = process.env.TWOFACTOR_TEMPLATE_NAME?.trim();
      const base = `https://2factor.in/API/V1/${apiKey}/SMS/${encodeURIComponent(
        params.e164
      )}/${encodeURIComponent(params.otp)}`;
      const endpoint = template
        ? `${base}/${encodeURIComponent(template)}`
        : base;
      const res = await fetch(endpoint, { method: "GET", cache: "no-store" });
      const data = (await res.json().catch(() => null)) as {
        Status?: string;
        Details?: string;
      } | null;
      if (!res.ok || data?.Status === "Error") {
        throw new Error(
          data?.Details || `2Factor SMS OTP failed (${res.status}).`
        );
      }
      return;
    }

    case "fast2sms": {
      const route = process.env.FAST2SMS_ROUTE?.trim() || "otp";
      const res = await fetch("https://www.fast2sms.com/dev/bulkV2", {
        method: "POST",
        headers: {
          authorization: process.env.FAST2SMS_API_KEY!.trim(),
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
          ? data.message.join(" ")
          : data?.message;
        throw new Error(msg || `Fast2SMS OTP delivery failed (${res.status}).`);
      }
      return;
    }

    case "twilio_verify": {
      const serviceSid = encodeURIComponent(
        process.env.TWILIO_VERIFY_SERVICE_SID!.trim()
      );
      const body = new URLSearchParams({
        To: params.e164,
        Channel: "sms",
      });
      const res = await fetch(
        `https://verify.twilio.com/v2/Services/${serviceSid}/Verifications`,
        {
          method: "POST",
          headers: {
            Authorization: getTwilioBasicAuthHeader(),
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: body.toString(),
          cache: "no-store",
        }
      );
      if (!res.ok) {
        const err = (await res.json().catch(() => null)) as {
          message?: string;
        } | null;
        throw new Error(
          err?.message || `Twilio Verify OTP send failed (${res.status}).`
        );
      }
      return;
    }

    case "twilio_sms": {
      const accountSid = encodeURIComponent(
        process.env.TWILIO_ACCOUNT_SID!.trim()
      );
      const body = new URLSearchParams({
        To: params.e164,
        From: process.env.TWILIO_PHONE_NUMBER!.trim(),
        Body: `Your JIV FASHION verification OTP is ${params.otp}. Valid for 10 minutes. Do not share it with anyone.`,
      });
      const res = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`,
        {
          method: "POST",
          headers: {
            Authorization: getTwilioBasicAuthHeader(),
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: body.toString(),
          cache: "no-store",
        }
      );
      if (!res.ok) {
        const err = (await res.json().catch(() => null)) as {
          message?: string;
        } | null;
        throw new Error(
          err?.message || `Twilio SMS send failed (${res.status}).`
        );
      }
      return;
    }

    case "whatsapp_cloud": {
      const phoneNumberId = encodeURIComponent(
        process.env.META_WHATSAPP_PHONE_NUMBER_ID!.trim()
      );
      const templateName = process.env.META_WHATSAPP_OTP_TEMPLATE!.trim();
      const lang = process.env.META_WHATSAPP_OTP_LANG?.trim() || "en_US";
      const res = await fetch(
        `https://graph.facebook.com/v21.0/${phoneNumberId}/messages`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${process.env.META_WHATSAPP_ACCESS_TOKEN!.trim()}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            to: `91${params.last10}`,
            type: "template",
            template: {
              name: templateName,
              language: { code: lang },
              components: [
                {
                  type: "body",
                  parameters: [{ type: "text", text: params.otp }],
                },
              ],
            },
          }),
          cache: "no-store",
        }
      );
      if (!res.ok) {
        const err = (await res.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        throw new Error(
          err?.error?.message ||
            `WhatsApp Cloud OTP send failed (${res.status}).`
        );
      }
      return;
    }
  }
}

export async function verifyTwilioVerifyCode(params: {
  e164: string;
  otp: string;
}): Promise<boolean> {
  const serviceSid = encodeURIComponent(
    process.env.TWILIO_VERIFY_SERVICE_SID!.trim()
  );
  const body = new URLSearchParams({
    To: params.e164,
    Code: params.otp,
  });
  const res = await fetch(
    `https://verify.twilio.com/v2/Services/${serviceSid}/VerificationCheck`,
    {
      method: "POST",
      headers: {
        Authorization: getTwilioBasicAuthHeader(),
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
      cache: "no-store",
    }
  );
  if (!res.ok) return false;
  const data = (await res.json().catch(() => null)) as {
    status?: string;
    valid?: boolean;
  } | null;
  return data?.status === "approved" || data?.valid === true;
}
