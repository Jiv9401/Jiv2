import { NextResponse } from "next/server";
import {
  checkAdminRecoverySendRateLimit,
  createAdminRecoveryChallengeCookie,
  generateSixDigitRecoveryCode,
  getAdminRecoveryEmail,
  maskEmailAddress,
} from "@/lib/auth/admin-session";
import {
  EmailServiceNotConfiguredError,
  isAdminEmailTransportConfigured,
  sendAdminRecoveryCodeEmail,
} from "@/lib/email/mailer";

export async function POST() {
  const targetEmail = getAdminRecoveryEmail();

  const rateLimit = checkAdminRecoverySendRateLimit();
  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        error: `Please wait ${rateLimit.retryAfterSeconds} seconds before requesting another verification code.`,
        retryAfterSeconds: rateLimit.retryAfterSeconds,
      },
      {
        status: 429,
        headers: { "Retry-After": String(rateLimit.retryAfterSeconds) },
      }
    );
  }

  if (!isAdminEmailTransportConfigured()) {
    return NextResponse.json(
      {
        error:
          "Email delivery is not configured yet. Add SMTP_USER and SMTP_PASS (Gmail App Password) or RESEND_API_KEY in .env.local so the 6-digit verification code can be sent to " +
          targetEmail +
          ".",
      },
      { status: 503 }
    );
  }

  const code = generateSixDigitRecoveryCode();

  try {
    await sendAdminRecoveryCodeEmail({
      toEmail: targetEmail,
      code,
      expiresMinutes: 10,
    });
    await createAdminRecoveryChallengeCookie(code);

    return NextResponse.json({
      sent: true,
      recipientEmail: targetEmail,
      maskedEmail: maskEmailAddress(targetEmail),
      expiresMinutes: 10,
    });
  } catch (err) {
    if (err instanceof EmailServiceNotConfiguredError) {
      return NextResponse.json({ error: err.message }, { status: 503 });
    }
    console.error("[admin/auth/send-recovery-code] Email send error:", err);
    return NextResponse.json(
      {
        error:
          "Failed to send verification code email. Check SMTP_USER/SMTP_PASS or RESEND_API_KEY credentials.",
      },
      { status: 500 }
    );
  }
}
