import {
  createHash,
  createHmac,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";
import { cookies } from "next/headers";
import { shouldUseSecureCookies } from "@/lib/auth/customer-session";

export const ADMIN_SESSION_COOKIE_NAME = "jiv_admin_session";
export const ADMIN_RECOVERY_CHALLENGE_COOKIE_NAME =
  "jiv_admin_recovery_challenge";
export const DEFAULT_ADMIN_RECOVERY_EMAIL = "dharmsenjaliya2@gmail.com";

const ADMIN_SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const RECOVERY_CODE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const RECOVERY_SEND_COOLDOWN_MS = 30 * 1000; // 30 seconds
const RECOVERY_MAX_ATTEMPTS = 5;
const RECOVERY_LOCKOUT_MS = 10 * 60 * 1000; // 10 minutes

export interface AdminSessionPayload {
  email: string;
  role: "admin";
  verifiedVia: "email_recovery" | "password";
  exp: number;
}

interface AdminRecoveryChallengePayload {
  email: string;
  nonce: string;
  codeHash: string;
  exp: number;
}

interface RecoveryAttemptRecord {
  failedCount: number;
  lockedUntil: number;
  lastSentAt: number;
}

const globalForAdminAuth = globalThis as typeof globalThis & {
  __jivAdminSessionSecret?: string;
  __jivAdminRecoveryNonces?: Map<string, number>;
  __jivAdminRecoveryAttempts?: Map<string, RecoveryAttemptRecord>;
};

function getAdminSessionSecret(): string {
  const configured =
    process.env.ADMIN_SESSION_SECRET?.trim() ||
    process.env.CUSTOMER_SESSION_SECRET?.trim();
  if (configured) {
    return configured;
  }

  if (!globalForAdminAuth.__jivAdminSessionSecret) {
    if (process.env.NODE_ENV === "production") {
      console.warn(
        "[admin-session] ADMIN_SESSION_SECRET is not set; using an ephemeral per-process runtime secret."
      );
    }
    globalForAdminAuth.__jivAdminSessionSecret = randomBytes(32).toString("hex");
  }
  return globalForAdminAuth.__jivAdminSessionSecret;
}

function getRecoveryNonceStore(): Map<string, number> {
  if (!globalForAdminAuth.__jivAdminRecoveryNonces) {
    globalForAdminAuth.__jivAdminRecoveryNonces = new Map();
  }
  const now = Date.now();
  for (const [nonce, exp] of globalForAdminAuth.__jivAdminRecoveryNonces.entries()) {
    if (exp <= now) {
      globalForAdminAuth.__jivAdminRecoveryNonces.delete(nonce);
    }
  }
  return globalForAdminAuth.__jivAdminRecoveryNonces;
}

function getRecoveryAttemptStore(): Map<string, RecoveryAttemptRecord> {
  if (!globalForAdminAuth.__jivAdminRecoveryAttempts) {
    globalForAdminAuth.__jivAdminRecoveryAttempts = new Map();
  }
  return globalForAdminAuth.__jivAdminRecoveryAttempts;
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
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(provided, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

function hashRecoveryCode(email: string, code: string, nonce: string): string {
  return createHmac("sha256", getAdminSessionSecret())
    .update(`admin-recovery:${email.toLowerCase()}:${nonce}:${code}`, "utf8")
    .digest("hex");
}

export function getAdminRecoveryEmail(): string {
  return (
    process.env.ADMIN_RECOVERY_EMAIL?.trim().toLowerCase() ||
    DEFAULT_ADMIN_RECOVERY_EMAIL
  );
}

export function maskEmailAddress(email: string): string {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}***@${domain}`;
}

export function generateSixDigitRecoveryCode(): string {
  return String(randomInt(100000, 1000000));
}

export function checkAdminRecoverySendRateLimit():
  | { allowed: true }
  | { allowed: false; retryAfterSeconds: number } {
  const key = getAdminRecoveryEmail();
  const record = getRecoveryAttemptStore().get(key);
  if (!record) return { allowed: true };

  const now = Date.now();
  if (record.lockedUntil > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((record.lockedUntil - now) / 1000)
      ),
    };
  }

  const nextAllowedAt = record.lastSentAt + RECOVERY_SEND_COOLDOWN_MS;
  if (record.lastSentAt > 0 && nextAllowedAt > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(1, Math.ceil((nextAllowedAt - now) / 1000)),
    };
  }

  return { allowed: true };
}

export function recordAdminRecoverySent(): void {
  const key = getAdminRecoveryEmail();
  const store = getRecoveryAttemptStore();
  const existing = store.get(key);
  store.set(key, {
    failedCount: existing?.failedCount ?? 0,
    lockedUntil: existing?.lockedUntil ?? 0,
    lastSentAt: Date.now(),
  });
}

export function checkAdminRecoveryLockout():
  | { allowed: true }
  | { allowed: false; retryAfterSeconds: number } {
  const key = getAdminRecoveryEmail();
  const store = getRecoveryAttemptStore();
  const record = store.get(key);
  if (!record) return { allowed: true };

  const now = Date.now();
  if (record.lockedUntil > now) {
    return {
      allowed: false,
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((record.lockedUntil - now) / 1000)
      ),
    };
  }

  if (record.lockedUntil > 0 && record.lockedUntil <= now) {
    store.set(key, {
      failedCount: 0,
      lockedUntil: 0,
      lastSentAt: record.lastSentAt,
    });
  }

  return { allowed: true };
}

function recordAdminRecoveryFailure(): void {
  const key = getAdminRecoveryEmail();
  const store = getRecoveryAttemptStore();
  const now = Date.now();
  const existing = store.get(key);

  const prevFailures =
    existing && existing.lockedUntil <= now && existing.lockedUntil > 0
      ? 0
      : (existing?.failedCount ?? 0);
  const failedCount = prevFailures + 1;

  store.set(key, {
    failedCount,
    lockedUntil:
      failedCount >= RECOVERY_MAX_ATTEMPTS ? now + RECOVERY_LOCKOUT_MS : 0,
    lastSentAt: existing?.lastSentAt ?? 0,
  });
}

function resetAdminRecoveryAttempts(): void {
  getRecoveryAttemptStore().delete(getAdminRecoveryEmail());
}

export async function createAdminRecoveryChallengeCookie(
  code: string
): Promise<void> {
  const email = getAdminRecoveryEmail();
  const nonce = randomBytes(16).toString("hex");
  const exp = Date.now() + RECOVERY_CODE_TTL_MS;

  const challenge: AdminRecoveryChallengePayload = {
    email,
    nonce,
    codeHash: hashRecoveryCode(email, code, nonce),
    exp,
  };

  getRecoveryNonceStore().set(nonce, exp);
  recordAdminRecoverySent();

  const encoded = Buffer.from(JSON.stringify(challenge), "utf8").toString(
    "base64url"
  );
  const sig = signBase64Url(encoded, getAdminSessionSecret());
  const [cookieStore, secure] = await Promise.all([
    cookies(),
    shouldUseSecureCookies(),
  ]);

  cookieStore.set(ADMIN_RECOVERY_CHALLENGE_COOKIE_NAME, `${encoded}.${sig}`, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: Math.floor(RECOVERY_CODE_TTL_MS / 1000),
  });
}

export async function verifyAdminRecoveryChallengeCookie(
  code: string
): Promise<{ ok: true; email: string } | { ok: false; locked?: boolean; retryAfterSeconds?: number }> {
  const lockout = checkAdminRecoveryLockout();
  if (!lockout.allowed) {
    return {
      ok: false,
      locked: true,
      retryAfterSeconds: lockout.retryAfterSeconds,
    };
  }

  const targetEmail = getAdminRecoveryEmail();
  const cookieStore = await cookies();
  const raw = cookieStore.get(ADMIN_RECOVERY_CHALLENGE_COOKIE_NAME)?.value;

  if (!raw) {
    recordAdminRecoveryFailure();
    return { ok: false };
  }

  const parts = raw.split(".");
  if (parts.length !== 2) {
    recordAdminRecoveryFailure();
    return { ok: false };
  }

  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) {
    recordAdminRecoveryFailure();
    return { ok: false };
  }

  const expectedSig = signBase64Url(encoded, getAdminSessionSecret());
  if (!timingSafeStringEquals(expectedSig, providedSig)) {
    recordAdminRecoveryFailure();
    return { ok: false };
  }

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as Partial<AdminRecoveryChallengePayload>;

    if (
      !parsed ||
      parsed.email !== targetEmail ||
      typeof parsed.nonce !== "string" ||
      typeof parsed.codeHash !== "string" ||
      typeof parsed.exp !== "number" ||
      parsed.exp <= Date.now()
    ) {
      recordAdminRecoveryFailure();
      return { ok: false };
    }

    const nonceStore = getRecoveryNonceStore();
    const activeExp = nonceStore.get(parsed.nonce);
    if (!activeExp || activeExp <= Date.now()) {
      recordAdminRecoveryFailure();
      return { ok: false };
    }

    const expectedHash = hashRecoveryCode(
      targetEmail,
      code.trim(),
      parsed.nonce
    );
    if (!timingSafeStringEquals(expectedHash, parsed.codeHash)) {
      recordAdminRecoveryFailure();
      return { ok: false };
    }

    nonceStore.delete(parsed.nonce);
    resetAdminRecoveryAttempts();
    return { ok: true, email: targetEmail };
  } catch {
    recordAdminRecoveryFailure();
    return { ok: false };
  }
}

export async function clearAdminRecoveryChallengeCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(ADMIN_RECOVERY_CHALLENGE_COOKIE_NAME);
}

export async function setAdminSessionCookie(params: {
  email: string;
  verifiedVia: "email_recovery" | "password";
}): Promise<AdminSessionPayload> {
  const payload: AdminSessionPayload = {
    email: params.email.trim().toLowerCase(),
    role: "admin",
    verifiedVia: params.verifiedVia,
    exp: Date.now() + ADMIN_SESSION_TTL_MS,
  };

  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = signBase64Url(encoded, getAdminSessionSecret());
  const [cookieStore, secure] = await Promise.all([
    cookies(),
    shouldUseSecureCookies(),
  ]);

  cookieStore.set(ADMIN_SESSION_COOKIE_NAME, `${encoded}.${sig}`, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: Math.floor(ADMIN_SESSION_TTL_MS / 1000),
  });

  return payload;
}

export async function getAdminSessionFromCookies(): Promise<AdminSessionPayload | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(ADMIN_SESSION_COOKIE_NAME)?.value;
  if (!raw) return null;

  const parts = raw.split(".");
  if (parts.length !== 2) return null;
  const [encoded, providedSig] = parts;
  if (!encoded || !providedSig) return null;

  const expectedSig = signBase64Url(encoded, getAdminSessionSecret());
  if (!timingSafeStringEquals(expectedSig, providedSig)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as Partial<AdminSessionPayload>;

    if (
      !parsed ||
      parsed.role !== "admin" ||
      typeof parsed.email !== "string" ||
      typeof parsed.exp !== "number" ||
      parsed.exp <= Date.now()
    ) {
      return null;
    }

    return {
      email: parsed.email,
      role: "admin",
      verifiedVia:
        parsed.verifiedVia === "password" ? "password" : "email_recovery",
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export async function clearAdminSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(ADMIN_SESSION_COOKIE_NAME);
}

/**
 * Verifies optional ADMIN_ACCESS_PASSWORD from env when signing in without
 * Supabase Auth, strictly matching authorized admin emails.
 */
export function verifyEnvAdminPassword(
  email: string,
  password: string
): boolean {
  const configuredPassword = process.env.ADMIN_ACCESS_PASSWORD?.trim();
  if (!configuredPassword || configuredPassword.length < 8) {
    return false;
  }

  const normalizedEmail = email.trim().toLowerCase();
  const allowedEmails = new Set<string>([getAdminRecoveryEmail()]);
  for (const item of (process.env.JIV_ADMIN_EMAILS ?? "").split(",")) {
    const cleaned = item.trim().toLowerCase();
    if (cleaned) allowedEmails.add(cleaned);
  }

  if (!allowedEmails.has(normalizedEmail)) {
    return false;
  }

  const expectedDigest = createHash("sha256")
    .update(configuredPassword, "utf8")
    .digest("hex");
  const providedDigest = createHash("sha256")
    .update(password, "utf8")
    .digest("hex");
  return timingSafeStringEquals(expectedDigest, providedDigest);
}
