import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import type { ShippingAddress } from "@/types/database";

export async function shouldUseSecureCookies(): Promise<boolean> {
  if (process.env.NODE_ENV !== "production") return false;
  try {
    const hdrs = await headers();
    const proto = hdrs
      .get("x-forwarded-proto")
      ?.split(",")[0]
      ?.trim()
      .toLowerCase();
    if (proto) return proto === "https";
    const referer = hdrs.get("referer") ?? hdrs.get("origin") ?? "";
    if (referer.startsWith("http://")) return false;
    if (referer.startsWith("https://")) return true;
    const host = hdrs.get("host") ?? "";
    if (
      host.startsWith("localhost") ||
      host.startsWith("127.0.0.1") ||
      host.startsWith("192.168.")
    ) {
      return false;
    }
  } catch {
    // Fallback to NEXT_PUBLIC_SITE_URL below
  }
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  if (siteUrl.startsWith("http://")) return false;
  return siteUrl.startsWith("https://");
}

export const CUSTOMER_SESSION_COOKIE_NAME = "jiv_customer_session";
export const CUSTOMER_OTP_CHALLENGE_COOKIE_NAME = "jiv_customer_otp_challenge";
export const CHECKOUT_ORDER_COOKIE_NAME = "jiv_checkout_token";

const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
const OTP_CHALLENGE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const CHECKOUT_ORDER_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const OTP_SEND_COOLDOWN_MS = 30 * 1000; // 30 seconds
const OTP_MAX_FAILED_ATTEMPTS = 5;
const OTP_LOCKOUT_MS = 10 * 60 * 1000; // 10 minutes

export interface NormalizedIndianPhone {
  valid: boolean;
  e164: string;
  last10: string;
}

export interface CustomerSessionPayload {
  phoneE164: string;
  last10: string;
  phoneVerified?: boolean;
  emailVerified?: boolean;
  fullName: string | null;
  email: string | null;
  savedAddress?: ShippingAddress | null;
  userId?: string | null;
  exp: number;
}

export type CustomerSessionInput = Omit<CustomerSessionPayload, "exp"> & {
  exp?: number;
};

interface OtpChallengePayload {
  phoneE164: string;
  last10: string;
  nonce: string;
  otpHash: string;
  exp: number;
}

interface OtpNonceRecord {
  last10: string;
  exp: number;
}

interface OtpAttemptRecord {
  failedCount: number;
  lockedUntil: number;
  lastSentAt: number;
}

interface CheckoutOrderTokenPayload {
  orderId: string;
  razorpayOrderId: string;
  userId: string | null;
  phoneLast10: string | null;
  exp: number;
}

const globalForOtp = globalThis as typeof globalThis & {
  __jivDevCustomerSessionSecret?: string;
  __jivOtpNonces?: Map<string, OtpNonceRecord>;
  __jivOtpAttempts?: Map<string, OtpAttemptRecord>;
};

function getOtpNonceStore(): Map<string, OtpNonceRecord> {
  if (!globalForOtp.__jivOtpNonces) {
    globalForOtp.__jivOtpNonces = new Map();
  }
  const now = Date.now();
  for (const [nonce, record] of globalForOtp.__jivOtpNonces.entries()) {
    if (record.exp <= now) {
      globalForOtp.__jivOtpNonces.delete(nonce);
    }
  }
  return globalForOtp.__jivOtpNonces;
}

function getOtpAttemptStore(): Map<string, OtpAttemptRecord> {
  if (!globalForOtp.__jivOtpAttempts) {
    globalForOtp.__jivOtpAttempts = new Map();
  }
  return globalForOtp.__jivOtpAttempts;
}

export function getCustomerSessionSecret(): string {
  const configured = process.env.CUSTOMER_SESSION_SECRET?.trim();
  if (configured) {
    return configured;
  }

  if (!globalForOtp.__jivDevCustomerSessionSecret) {
    if (process.env.NODE_ENV === "production") {
      console.warn(
        "[customer-session] CUSTOMER_SESSION_SECRET is not set; using an ephemeral per-process runtime secret."
      );
    }
    globalForOtp.__jivDevCustomerSessionSecret = randomBytes(32).toString("hex");
  }
  return globalForOtp.__jivDevCustomerSessionSecret;
}

export function isDemoOtpBypassAllowed(): boolean {
  return false;
}

function signBase64Url(encodedPayload: string, secret: string): string {
  return createHmac("sha256", secret)
    .update(encodedPayload, "utf8")
    .digest("base64url");
}

function timingSafeStringEquals(expected: string, provided: string): boolean {
  if (!expected || !provided || expected.length !== provided.length) {
    return false;
  }
  const expectedBuf = Buffer.from(expected, "utf8");
  const providedBuf = Buffer.from(provided, "utf8");
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return timingSafeEqual(expectedBuf, providedBuf);
}

function normalizeExpiryMs(exp?: number): number {
  if (typeof exp === "number" && Number.isFinite(exp)) {
    return exp < 1e12 ? exp * 1000 : exp;
  }
  return Date.now() + SESSION_TTL_MS;
}

export function normalizeIndianPhone(input: string): NormalizedIndianPhone {
  if (typeof input !== "string") {
    return { valid: false, e164: "", last10: "" };
  }

  const trimmed = input.trim();
  if (!trimmed) {
    return { valid: false, e164: "", last10: "" };
  }

  const digits = trimmed.replace(/\D/g, "");
  let tenDigits = "";

  if (digits.length === 10) {
    tenDigits = digits;
  } else if (digits.length === 11 && digits.startsWith("0")) {
    tenDigits = digits.slice(1);
  } else if (digits.length === 12 && digits.startsWith("91")) {
    tenDigits = digits.slice(2);
  } else if (digits.length === 13 && digits.startsWith("091")) {
    tenDigits = digits.slice(3);
  } else if (digits.length === 14 && digits.startsWith("0091")) {
    tenDigits = digits.slice(4);
  }

  if (!/^[6-9]\d{9}$/.test(tenDigits)) {
    return { valid: false, e164: "", last10: "" };
  }

  return {
    valid: true,
    e164: `+91${tenDigits}`,
    last10: tenDigits,
  };
}

export function extractPhoneLast10(input: string | null | undefined): string {
  if (!input || typeof input !== "string") return "";
  const normalized = normalizeIndianPhone(input);
  if (normalized.valid) return normalized.last10;
  const digits = input.replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : "";
}

export function createCustomerSessionToken(
  payload: CustomerSessionInput
): string {
  const fullPayload: CustomerSessionPayload = {
    phoneE164: payload.phoneE164,
    last10: payload.last10,
    phoneVerified:
      payload.phoneVerified ?? /^\d{10}$/.test(payload.last10 ?? ""),
    emailVerified: payload.emailVerified ?? false,
    fullName: payload.fullName ?? null,
    email: payload.email ?? null,
    savedAddress: payload.savedAddress ?? null,
    userId: payload.userId ?? null,
    exp: normalizeExpiryMs(payload.exp),
  };

  const encodedPayload = Buffer.from(
    JSON.stringify(fullPayload),
    "utf8"
  ).toString("base64url");
  const signature = signBase64Url(encodedPayload, getCustomerSessionSecret());
  return `${encodedPayload}.${signature}`;
}

export function verifyCustomerSessionToken(
  token: string | null | undefined
): CustomerSessionPayload | null {
  if (!token || typeof token !== "string") {
    return null;
  }

  const parts = token.split(".");
  if (parts.length !== 2) {
    return null;
  }

  const [encodedPayload, providedSignature] = parts;
  if (!encodedPayload || !providedSignature) {
    return null;
  }

  let secret: string;
  try {
    secret = getCustomerSessionSecret();
  } catch {
    return null;
  }

  const expectedSignature = signBase64Url(encodedPayload, secret);
  if (!timingSafeStringEquals(expectedSignature, providedSignature)) {
    return null;
  }

  try {
    const rawJson = Buffer.from(encodedPayload, "base64url").toString("utf8");
    const parsed = JSON.parse(rawJson) as Partial<CustomerSessionPayload>;
    if (
      !parsed ||
      typeof parsed !== "object" ||
      typeof parsed.phoneE164 !== "string" ||
      typeof parsed.last10 !== "string" ||
      typeof parsed.exp !== "number" ||
      !Number.isFinite(parsed.exp)
    ) {
      return null;
    }

    const expMs = normalizeExpiryMs(parsed.exp);
    if (expMs <= Date.now()) {
      return null;
    }

    return {
      phoneE164: parsed.phoneE164,
      last10: parsed.last10,
      phoneVerified:
        typeof parsed.phoneVerified === "boolean"
          ? parsed.phoneVerified
          : /^\d{10}$/.test(parsed.last10),
      emailVerified: parsed.emailVerified === true,
      fullName: typeof parsed.fullName === "string" ? parsed.fullName : null,
      email: typeof parsed.email === "string" ? parsed.email : null,
      savedAddress:
        parsed.savedAddress && typeof parsed.savedAddress === "object"
          ? (parsed.savedAddress as ShippingAddress)
          : null,
      userId: typeof parsed.userId === "string" ? parsed.userId : null,
      exp: expMs,
    };
  } catch {
    return null;
  }
}

export async function getCustomerSessionFromCookies(): Promise<CustomerSessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(CUSTOMER_SESSION_COOKIE_NAME)?.value;
  return verifyCustomerSessionToken(token);
}

export async function setCustomerSessionCookie(
  payload: CustomerSessionInput
): Promise<CustomerSessionPayload> {
  const exp = normalizeExpiryMs(payload.exp);
  const fullPayload: CustomerSessionPayload = {
    phoneE164: payload.phoneE164,
    last10: payload.last10,
    phoneVerified:
      payload.phoneVerified ?? /^\d{10}$/.test(payload.last10 ?? ""),
    emailVerified: payload.emailVerified ?? false,
    fullName: payload.fullName ?? null,
    email: payload.email ?? null,
    savedAddress: payload.savedAddress ?? null,
    userId: payload.userId ?? null,
    exp,
  };

  const token = createCustomerSessionToken(fullPayload);
  const [cookieStore, secure] = await Promise.all([
    cookies(),
    shouldUseSecureCookies(),
  ]);
  const maxAge = Math.max(1, Math.floor((exp - Date.now()) / 1000));

  cookieStore.set(CUSTOMER_SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge,
  });

  return fullPayload;
}

export async function clearCustomerSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(CUSTOMER_SESSION_COOKIE_NAME);
}

export function checkOtpSendRateLimit(
  last10: string
): { allowed: true } | { allowed: false; retryAfterSeconds: number } {
  const store = getOtpAttemptStore();
  const record = store.get(last10);
  if (!record) return { allowed: true };

  const now = Date.now();
  if (record.lockedUntil > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((record.lockedUntil - now) / 1000)),
    };
  }

  const nextAllowedAt = record.lastSentAt + OTP_SEND_COOLDOWN_MS;
  if (record.lastSentAt > 0 && nextAllowedAt > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((nextAllowedAt - now) / 1000)),
    };
  }

  return { allowed: true };
}

export function recordOtpSent(last10: string): void {
  const store = getOtpAttemptStore();
  const existing = store.get(last10);
  store.set(last10, {
    failedCount: existing?.failedCount ?? 0,
    lockedUntil: existing?.lockedUntil ?? 0,
    lastSentAt: Date.now(),
  });
}

export function checkOtpVerifyLockout(
  last10: string
): { allowed: true } | { allowed: false; retryAfterSeconds: number } {
  const store = getOtpAttemptStore();
  const record = store.get(last10);
  if (!record) return { allowed: true };

  const now = Date.now();
  if (record.lockedUntil > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((record.lockedUntil - now) / 1000)),
    };
  }

  // Clear expired lockout window
  if (record.lockedUntil > 0 && record.lockedUntil <= now) {
    store.set(last10, {
      failedCount: 0,
      lockedUntil: 0,
      lastSentAt: record.lastSentAt,
    });
  }

  return { allowed: true };
}

export function recordOtpVerifyFailure(last10: string): {
  locked: boolean;
  remainingAttempts: number;
  retryAfterSeconds: number;
} {
  const store = getOtpAttemptStore();
  const now = Date.now();
  const existing = store.get(last10);

  if (existing && existing.lockedUntil > now) {
    return {
      locked: true,
      remainingAttempts: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.lockedUntil - now) / 1000)),
    };
  }

  const prevFailures =
    existing && existing.lockedUntil <= now && existing.lockedUntil > 0
      ? 0
      : (existing?.failedCount ?? 0);
  const failedCount = prevFailures + 1;

  if (failedCount >= OTP_MAX_FAILED_ATTEMPTS) {
    const lockedUntil = now + OTP_LOCKOUT_MS;
    store.set(last10, {
      failedCount,
      lockedUntil,
      lastSentAt: existing?.lastSentAt ?? 0,
    });
    return {
      locked: true,
      remainingAttempts: 0,
      retryAfterSeconds: Math.ceil(OTP_LOCKOUT_MS / 1000),
    };
  }

  store.set(last10, {
    failedCount,
    lockedUntil: 0,
    lastSentAt: existing?.lastSentAt ?? 0,
  });

  return {
    locked: false,
    remainingAttempts: OTP_MAX_FAILED_ATTEMPTS - failedCount,
    retryAfterSeconds: 0,
  };
}

export function resetOtpVerifyAttempts(last10: string): void {
  const store = getOtpAttemptStore();
  const existing = store.get(last10);
  if (existing) {
    store.set(last10, {
      failedCount: 0,
      lockedUntil: 0,
      lastSentAt: existing.lastSentAt,
    });
  }
}

function hashOtp(last10: string, otp: string, nonce: string): string {
  return createHmac("sha256", getCustomerSessionSecret())
    .update(`otp:${last10}:${nonce}:${otp}`, "utf8")
    .digest("hex");
}

export async function setOtpChallengeCookie(
  phoneE164: string,
  last10: string,
  otp: string
): Promise<void> {
  const nonce = randomBytes(16).toString("hex");
  const exp = Date.now() + OTP_CHALLENGE_TTL_MS;
  const challenge: OtpChallengePayload = {
    phoneE164,
    last10,
    nonce,
    otpHash: hashOtp(last10, otp, nonce),
    exp,
  };

  getOtpNonceStore().set(nonce, { last10, exp });
  recordOtpSent(last10);

  const encoded = Buffer.from(JSON.stringify(challenge), "utf8").toString(
    "base64url"
  );
  const sig = signBase64Url(encoded, getCustomerSessionSecret());
  const [cookieStore, secure] = await Promise.all([
    cookies(),
    shouldUseSecureCookies(),
  ]);

  cookieStore.set(CUSTOMER_OTP_CHALLENGE_COOKIE_NAME, `${encoded}.${sig}`, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: Math.floor(OTP_CHALLENGE_TTL_MS / 1000),
  });
}

export async function verifyOtpChallengeCookie(
  last10: string,
  otp: string
): Promise<boolean> {
  const lockout = checkOtpVerifyLockout(last10);
  if (!lockout.allowed) {
    return false;
  }

  const cookieStore = await cookies();
  const raw = cookieStore.get(CUSTOMER_OTP_CHALLENGE_COOKIE_NAME)?.value;
  if (!raw) {
    recordOtpVerifyFailure(last10);
    return false;
  }

  const parts = raw.split(".");
  if (parts.length !== 2) {
    recordOtpVerifyFailure(last10);
    return false;
  }

  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) {
    recordOtpVerifyFailure(last10);
    return false;
  }

  let secret: string;
  try {
    secret = getCustomerSessionSecret();
  } catch {
    return false;
  }

  const expectedSig = signBase64Url(encoded, secret);
  if (!timingSafeStringEquals(expectedSig, providedSig)) {
    recordOtpVerifyFailure(last10);
    return false;
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as Partial<OtpChallengePayload>;

    if (
      !parsed ||
      parsed.last10 !== last10 ||
      typeof parsed.nonce !== "string" ||
      !parsed.nonce ||
      typeof parsed.otpHash !== "string" ||
      typeof parsed.exp !== "number" ||
      parsed.exp <= Date.now()
    ) {
      recordOtpVerifyFailure(last10);
      return false;
    }

    // Enforce single-use challenge nonce
    const nonceStore = getOtpNonceStore();
    const activeNonce = nonceStore.get(parsed.nonce);
    if (
      !activeNonce ||
      activeNonce.last10 !== last10 ||
      activeNonce.exp <= Date.now()
    ) {
      recordOtpVerifyFailure(last10);
      return false;
    }

    const candidateHash = hashOtp(last10, otp, parsed.nonce);
    if (!timingSafeStringEquals(parsed.otpHash, candidateHash)) {
      recordOtpVerifyFailure(last10);
      return false;
    }

    // Consume single-use nonce and reset failed attempts
    nonceStore.delete(parsed.nonce);
    resetOtpVerifyAttempts(last10);
    return true;
  } catch {
    recordOtpVerifyFailure(last10);
    return false;
  }
}

export async function clearOtpChallengeCookie(): Promise<void> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(CUSTOMER_OTP_CHALLENGE_COOKIE_NAME)?.value;
  if (raw) {
    const [encoded] = raw.split(".");
    if (encoded) {
      try {
        const parsed = JSON.parse(
          Buffer.from(encoded, "base64url").toString("utf8")
        ) as Partial<OtpChallengePayload>;
        if (typeof parsed.nonce === "string" && parsed.nonce) {
          getOtpNonceStore().delete(parsed.nonce);
        }
      } catch {
        // Ignore malformed cookie on clear
      }
    }
  }
  cookieStore.delete(CUSTOMER_OTP_CHALLENGE_COOKIE_NAME);
}

/**
 * Creates a short-lived signed HttpOnly cookie proving the caller initiated
 * the checkout order and owns it during /api/checkout/verify.
 */
export async function createCheckoutOrderCookie(input: {
  orderId: string;
  razorpayOrderId: string;
  userId?: string | null;
  phoneLast10?: string | null;
}): Promise<string> {
  const payload: CheckoutOrderTokenPayload = {
    orderId: input.orderId,
    razorpayOrderId: input.razorpayOrderId,
    userId: input.userId ?? null,
    phoneLast10: input.phoneLast10 ?? null,
    exp: Date.now() + CHECKOUT_ORDER_TTL_MS,
  };

  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = signBase64Url(encoded, getCustomerSessionSecret());
  const token = `${encoded}.${sig}`;

  const [cookieStore, secure] = await Promise.all([
    cookies(),
    shouldUseSecureCookies(),
  ]);
  cookieStore.set(CHECKOUT_ORDER_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: Math.floor(CHECKOUT_ORDER_TTL_MS / 1000),
  });

  return token;
}

/**
 * Verifies caller ownership of an order during /api/checkout/verify via
 * either the signed jiv_checkout_token cookie OR an authenticated customer session.
 */
export async function verifyCheckoutOrderAccess(input: {
  orderId: string;
  razorpayOrderId?: string;
  orderUserId?: string | null;
  orderPhone?: string | null;
}): Promise<boolean> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(CHECKOUT_ORDER_COOKIE_NAME)?.value;

  if (raw) {
    const parts = raw.split(".");
    if (parts.length === 2) {
      const [encoded, providedSig] = parts;
      if (encoded && providedSig) {
        try {
          const expectedSig = signBase64Url(
            encoded,
            getCustomerSessionSecret()
          );
          if (timingSafeStringEquals(expectedSig, providedSig)) {
            const parsed = JSON.parse(
              Buffer.from(encoded, "base64url").toString("utf8")
            ) as Partial<CheckoutOrderTokenPayload>;
            if (
              parsed &&
              typeof parsed.orderId === "string" &&
              typeof parsed.razorpayOrderId === "string" &&
              typeof parsed.exp === "number" &&
              parsed.exp > Date.now() &&
              parsed.orderId === input.orderId &&
              (!input.razorpayOrderId ||
                parsed.razorpayOrderId === input.razorpayOrderId)
            ) {
              return true;
            }
          }
        } catch {
          // Fall through to customer session check
        }
      }
    }
  }

  const session = await getCustomerSessionFromCookies();
  if (!session) return false;

  if (session.userId && input.orderUserId && session.userId === input.orderUserId) {
    return true;
  }

  const orderPhoneLast10 = extractPhoneLast10(input.orderPhone);
  if (orderPhoneLast10 && session.last10 === orderPhoneLast10) {
    return true;
  }

  return false;
}

export async function clearCheckoutOrderCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(CHECKOUT_ORDER_COOKIE_NAME);
}
