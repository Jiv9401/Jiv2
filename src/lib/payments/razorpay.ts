import { createHmac, timingSafeEqual } from "node:crypto";

export interface RazorpayOrderResult {
  id: string;
  amount: number;
  currency: "INR";
  receipt: string;
  status: string;
  demoMode: boolean;
}

export interface RazorpayPaymentSignatureInput {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

export function isRazorpayConfigured(): boolean {
  return Boolean(
    process.env.RAZORPAY_KEY_ID?.trim() &&
      process.env.RAZORPAY_KEY_SECRET?.trim()
  );
}

export function getRazorpayPublicKey(): string {
  return (
    process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID?.trim() ||
    process.env.RAZORPAY_KEY_ID?.trim() ||
    ""
  );
}

export async function createRazorpayOrder(
  amountPaise: number,
  receipt: string,
  notes?: Record<string, string>
): Promise<RazorpayOrderResult> {
  const normalizedAmount = Math.round(amountPaise);
  if (!Number.isFinite(normalizedAmount) || normalizedAmount < 100) {
    throw new Error(
      "Razorpay order amount must be at least 100 paise (₹1)."
    );
  }

  const normalizedReceipt = receipt.trim().slice(0, 40) || `jiv_${Date.now()}`;

  if (!isRazorpayConfigured()) {
    throw new Error("Razorpay live payment gateway is not configured.");
  }

  const keyId = process.env.RAZORPAY_KEY_ID!.trim();
  const keySecret = process.env.RAZORPAY_KEY_SECRET!.trim();
  const authToken = Buffer.from(`${keyId}:${keySecret}`).toString("base64");

  const response = await fetch("https://api.razorpay.com/v1/orders", {
    method: "POST",
    headers: {
      Authorization: `Basic ${authToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      amount: normalizedAmount,
      currency: "INR",
      receipt: normalizedReceipt,
      notes: notes ?? {},
    }),
    cache: "no-store",
  });

  if (!response.ok) {
    const errorBody = await response.text().catch(() => "");
    throw new Error(
      `Razorpay order creation failed (${response.status}): ${
        errorBody || response.statusText
      }`
    );
  }

  const data = (await response.json()) as {
    id: string;
    amount: number;
    currency?: string;
    receipt?: string;
    status?: string;
  };

  return {
    id: data.id,
    amount: data.amount,
    currency: "INR",
    receipt: data.receipt ?? normalizedReceipt,
    status: data.status ?? "created",
    demoMode: false,
  };
}

function timingSafeHexEquals(expectedHex: string, providedHex: string): boolean {
  const normalizedExpected = expectedHex.trim().toLowerCase();
  const normalizedProvided = providedHex.trim().toLowerCase();

  if (
    !normalizedExpected ||
    !normalizedProvided ||
    normalizedExpected.length !== normalizedProvided.length
  ) {
    return false;
  }

  const expectedBuf = Buffer.from(normalizedExpected, "utf8");
  const providedBuf = Buffer.from(normalizedProvided, "utf8");

  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }

  return timingSafeEqual(expectedBuf, providedBuf);
}

export function verifyRazorpayPaymentSignature({
  razorpay_order_id,
  razorpay_payment_id,
  razorpay_signature,
}: RazorpayPaymentSignatureInput): boolean {
  const secret = process.env.RAZORPAY_KEY_SECRET?.trim();
  if (
    !secret ||
    !razorpay_order_id ||
    !razorpay_payment_id ||
    !razorpay_signature
  ) {
    return false;
  }

  const payload = `${razorpay_order_id}|${razorpay_payment_id}`;
  const expectedSignature = createHmac("sha256", secret)
    .update(payload, "utf8")
    .digest("hex");

  return timingSafeHexEquals(expectedSignature, razorpay_signature);
}

export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signatureHeader: string
): boolean {
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim();
  if (!webhookSecret || !rawBody || !signatureHeader) {
    return false;
  }

  const expectedSignature = createHmac("sha256", webhookSecret)
    .update(rawBody, "utf8")
    .digest("hex");

  return timingSafeHexEquals(expectedSignature, signatureHeader);
}
