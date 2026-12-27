import nodemailer from "nodemailer";

export class EmailServiceNotConfiguredError extends Error {
  constructor(message?: string) {
    super(
      message ??
        "Email delivery is not configured. Add SMTP_USER and SMTP_PASS (Gmail App Password) or RESEND_API_KEY in .env.local."
    );
    this.name = "EmailServiceNotConfiguredError";
  }
}

function getSmtpConfig() {
  const user = process.env.SMTP_USER?.trim() ?? "";
  const pass = process.env.SMTP_PASS?.trim() ?? "";
  if (!user || !pass) {
    return null;
  }

  const host =
    process.env.SMTP_HOST?.trim() ||
    (user.toLowerCase().endsWith("@gmail.com") ? "smtp.gmail.com" : "");
  if (!host) {
    return null;
  }

  const parsedPort = Number(process.env.SMTP_PORT ?? "465");
  const port = Number.isFinite(parsedPort) && parsedPort > 0 ? parsedPort : 465;

  return {
    host,
    port,
    secure: port === 465,
    user,
    pass,
  };
}

export function isAdminEmailTransportConfigured(): boolean {
  return Boolean(getSmtpConfig() || process.env.RESEND_API_KEY?.trim());
}

async function sendTransactionalEmail(params: {
  toEmail: string;
  subject: string;
  textBody: string;
  htmlBody: string;
  fromName?: string;
}): Promise<{ provider: "smtp" | "resend" }> {
  const fromName = params.fromName?.trim() || "JIV FASHION";
  const smtp = getSmtpConfig();
  if (smtp) {
    const transporter = nodemailer.createTransport({
      host: smtp.host,
      port: smtp.port,
      secure: smtp.secure,
      auth: {
        user: smtp.user,
        pass: smtp.pass,
      },
    });

    const fromHeader =
      process.env.ADMIN_EMAIL_FROM?.trim() || `${fromName} <${smtp.user}>`;

    await transporter.sendMail({
      from: fromHeader,
      to: params.toEmail,
      subject: params.subject,
      text: params.textBody,
      html: params.htmlBody,
    });

    return { provider: "smtp" };
  }

  const resendKey = process.env.RESEND_API_KEY?.trim();
  if (resendKey) {
    const fromHeader =
      process.env.ADMIN_EMAIL_FROM?.trim() ||
      `${fromName} <onboarding@resend.dev>`;

    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${resendKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: fromHeader,
        to: [params.toEmail],
        subject: params.subject,
        text: params.textBody,
        html: params.htmlBody,
      }),
      cache: "no-store",
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      throw new Error(
        `Email delivery failed via Resend (${response.status}): ${
          errText || response.statusText
        }`
      );
    }

    return { provider: "resend" };
  }

  throw new EmailServiceNotConfiguredError();
}

/**
 * Sends a 6-digit Admin recovery verification code strictly via configured
 * live SMTP or Resend email transport. Never fakes success or leaks codes.
 */
export async function sendAdminRecoveryCodeEmail(params: {
  toEmail: string;
  code: string;
  expiresMinutes: number;
}): Promise<{ provider: "smtp" | "resend" }> {
  const subject = `JIV FASHION Admin Verification Code: ${params.code}`;
  const textBody = [
    "JIV FASHION — Admin Panel Security Verification",
    "",
    `Your 6-digit Admin access verification code is: ${params.code}`,
    "",
    `This code expires in ${params.expiresMinutes} minutes and can be used only once.`,
    "If you did not request Admin password recovery, ignore this email immediately.",
  ].join("\n");

  const htmlBody = `
    <div style="font-family: Georgia, serif; max-width: 520px; margin: 0 auto; background: #FCF9F3; border: 1px solid #E7DED2; padding: 28px; color: #2D2020;">
      <p style="font-family: sans-serif; font-size: 11px; letter-spacing: 0.22em; text-transform: uppercase; color: #874E2B; margin: 0 0 8px;">
        JIV FASHION &bull; Security Verification
      </p>
      <h1 style="font-size: 22px; color: #461D28; margin: 0 0 14px;">
        Admin Panel Recovery Code
      </h1>
      <p style="font-family: sans-serif; font-size: 14px; line-height: 1.6; color: #2D2020; margin: 0 0 18px;">
        Enter the verification code below on the JIV FASHION Admin Sign-In screen to approve Admin CMS access:
      </p>
      <div style="background: #31121B; color: #F8EDDA; text-align: center; padding: 18px; font-family: monospace; font-size: 30px; font-weight: 700; letter-spacing: 0.3em; margin-bottom: 18px;">
        ${params.code}
      </div>
      <p style="font-family: sans-serif; font-size: 12px; line-height: 1.5; color: #695B53; margin: 0;">
        Valid for ${params.expiresMinutes} minutes (single use). Do not share this code with anyone.
      </p>
    </div>
  `;

  return sendTransactionalEmail({
    toEmail: params.toEmail,
    subject,
    textBody,
    htmlBody,
    fromName: "JIV FASHION Security",
  });
}

/**
 * Sends a 6-digit Customer Sign-In OTP email via live SMTP or Resend transport.
 */
export async function sendCustomerLoginOtpEmail(params: {
  toEmail: string;
  code: string;
  expiresMinutes: number;
}): Promise<{ provider: "smtp" | "resend" }> {
  const subject = `JIV FASHION Sign-In OTP: ${params.code}`;
  const textBody = [
    "JIV FASHION — Patron Account Sign-In",
    "",
    `Your 6-digit verification OTP is: ${params.code}`,
    "",
    `This code expires in ${params.expiresMinutes} minutes and can be used only once.`,
  ].join("\n");

  const htmlBody = `
    <div style="font-family: Georgia, serif; max-width: 520px; margin: 0 auto; background: #FCF9F3; border: 1px solid #E7DED2; padding: 28px; color: #2D2020;">
      <p style="font-family: sans-serif; font-size: 11px; letter-spacing: 0.22em; text-transform: uppercase; color: #874E2B; margin: 0 0 8px;">
        JIV FASHION &bull; Patron Account
      </p>
      <h1 style="font-size: 22px; color: #461D28; margin: 0 0 14px;">
        Your Verification Code
      </h1>
      <p style="font-family: sans-serif; font-size: 14px; line-height: 1.6; color: #2D2020; margin: 0 0 18px;">
        Use the 6-digit OTP below to sign in to your JIV FASHION orders, tracking &amp; GST invoices:
      </p>
      <div style="background: #31121B; color: #F8EDDA; text-align: center; padding: 18px; font-family: monospace; font-size: 30px; font-weight: 700; letter-spacing: 0.3em; margin-bottom: 18px;">
        ${params.code}
      </div>
      <p style="font-family: sans-serif; font-size: 12px; line-height: 1.5; color: #695B53; margin: 0;">
        Valid for ${params.expiresMinutes} minutes. Do not share this code with anyone.
      </p>
    </div>
  `;

  return sendTransactionalEmail({
    toEmail: params.toEmail,
    subject,
    textBody,
    htmlBody,
    fromName: "JIV FASHION Concierge",
  });
}
