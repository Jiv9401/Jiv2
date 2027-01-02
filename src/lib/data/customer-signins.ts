import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import {
  isDemoModeAllowed,
  isSupabaseConfigured,
} from "@/lib/supabase/config";
import type { ShippingAddress, SignedInCustomerRecord } from "@/types/database";

const SIGNINS_ROW_ID = "customer_signins";
const MAX_SIGNIN_RECORDS = 500;

const globalForSignins = globalThis as typeof globalThis & {
  __jivSignedInCustomers?: SignedInCustomerRecord[];
};

function getMemorySignins(): SignedInCustomerRecord[] {
  if (!globalForSignins.__jivSignedInCustomers) {
    globalForSignins.__jivSignedInCustomers = [];
  }
  return globalForSignins.__jivSignedInCustomers;
}

function setMemorySignins(records: SignedInCustomerRecord[]) {
  globalForSignins.__jivSignedInCustomers = records;
}

function sortRecordsDesc(
  records: SignedInCustomerRecord[]
): SignedInCustomerRecord[] {
  return [...records].sort((a, b) =>
    (b.last_signed_in_at || "").localeCompare(a.last_signed_in_at || "")
  );
}

function normalizeEmail(value?: string | null): string | null {
  const cleaned = value?.trim().toLowerCase() ?? "";
  return cleaned.length > 0 ? cleaned : null;
}

function normalizeLast10(value?: string | null): string {
  const digits = (value ?? "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function parseRecordsFromRow(raw: unknown): SignedInCustomerRecord[] {
  if (!raw || typeof raw !== "object") return [];
  const storeConfig = (raw as { store_config?: unknown }).store_config;
  if (!storeConfig || typeof storeConfig !== "object") return [];
  const list = (storeConfig as { records?: unknown }).records;
  if (!Array.isArray(list)) return [];

  const parsed: SignedInCustomerRecord[] = [];
  for (const item of list) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Partial<SignedInCustomerRecord>;
    if (typeof rec.id !== "string" || !rec.id.trim()) continue;
    parsed.push({
      id: rec.id,
      user_id: typeof rec.user_id === "string" ? rec.user_id : null,
      phone_e164: typeof rec.phone_e164 === "string" ? rec.phone_e164 : "",
      phone_last10:
        typeof rec.phone_last10 === "string" ? rec.phone_last10 : "",
      email: typeof rec.email === "string" ? rec.email : null,
      full_name: typeof rec.full_name === "string" ? rec.full_name : null,
      auth_channel: rec.auth_channel === "email" ? "email" : "sms",
      phone_verified: Boolean(rec.phone_verified),
      email_verified: Boolean(rec.email_verified),
      saved_address:
        rec.saved_address && typeof rec.saved_address === "object"
          ? rec.saved_address
          : null,
      status: rec.status === "signed_out" ? "signed_out" : "active",
      sign_in_count:
        typeof rec.sign_in_count === "number" && rec.sign_in_count > 0
          ? rec.sign_in_count
          : 1,
      first_signed_in_at:
        typeof rec.first_signed_in_at === "string"
          ? rec.first_signed_in_at
          : new Date().toISOString(),
      last_signed_in_at:
        typeof rec.last_signed_in_at === "string"
          ? rec.last_signed_in_at
          : new Date().toISOString(),
      signed_out_at:
        typeof rec.signed_out_at === "string" ? rec.signed_out_at : null,
    });
  }

  return sortRecordsDesc(parsed);
}

async function saveSignedInCustomerRecords(
  records: SignedInCustomerRecord[]
): Promise<void> {
  const trimmed = sortRecordsDesc(records).slice(0, MAX_SIGNIN_RECORDS);
  setMemorySignins(trimmed);

  if (!isSupabaseConfigured()) {
    return;
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return;

  const { error } = await admin.from("site_settings").upsert(
    {
      id: SIGNINS_ROW_ID,
      active_theme_id: "default",
      store_config: { records: trimmed },
      updated_at: new Date().toISOString(),
    },
    { onConflict: "id" }
  );

  if (error) {
    console.error("[customer-signins] Failed to persist sign-ins:", error.message);
  }
}

export async function getSignedInCustomers(): Promise<
  SignedInCustomerRecord[]
> {
  if (!isSupabaseConfigured()) {
    if (!isDemoModeAllowed()) return [];
    return sortRecordsDesc(getMemorySignins());
  }

  const admin = createSupabaseAdminClient();
  if (!admin) return sortRecordsDesc(getMemorySignins());

  const { data, error } = await admin
    .from("site_settings")
    .select("store_config")
    .eq("id", SIGNINS_ROW_ID)
    .maybeSingle();

  if (error) {
    console.error("[customer-signins] Failed to load sign-ins:", error.message);
    return sortRecordsDesc(getMemorySignins());
  }

  const records = parseRecordsFromRow(data);
  setMemorySignins(records);
  return records;
}

export async function recordCustomerSignIn(input: {
  userId?: string | null;
  phoneE164?: string | null;
  phoneLast10?: string | null;
  email?: string | null;
  fullName?: string | null;
  authChannel?: "sms" | "email";
  phoneVerified?: boolean;
  emailVerified?: boolean;
  savedAddress?: ShippingAddress | null;
  incrementCount?: boolean;
}): Promise<SignedInCustomerRecord | null> {
  try {
    const cleanLast10 = normalizeLast10(input.phoneLast10 || input.phoneE164);
    const cleanEmail = normalizeEmail(input.email);
    const cleanPhoneE164 =
      input.phoneE164?.trim() || (cleanLast10 ? `+91${cleanLast10}` : "");
    const cleanFullName = input.fullName?.trim() || null;

    if (!cleanLast10 && !cleanEmail) {
      return null;
    }

    const existing = await getSignedInCustomers();
    const matchIndex = existing.findIndex((rec) => {
      if (cleanLast10 && rec.phone_last10 === cleanLast10) return true;
      if (cleanEmail && rec.email?.toLowerCase() === cleanEmail) return true;
      return false;
    });

    const now = new Date().toISOString();
    let updatedRecord: SignedInCustomerRecord;

    if (matchIndex >= 0) {
      const current = existing[matchIndex];
      const nextCount =
        input.incrementCount === false
          ? current.sign_in_count
          : (current.sign_in_count || 1) + 1;

      updatedRecord = {
        ...current,
        user_id: input.userId ?? current.user_id,
        phone_e164: cleanPhoneE164 || current.phone_e164,
        phone_last10: cleanLast10 || current.phone_last10,
        email: cleanEmail ?? current.email,
        full_name: cleanFullName ?? current.full_name,
        auth_channel:
          input.authChannel ??
          (input.phoneVerified
            ? "sms"
            : input.emailVerified
              ? "email"
              : current.auth_channel),
        phone_verified:
          input.phoneVerified !== undefined
            ? Boolean(input.phoneVerified || current.phone_verified)
            : current.phone_verified,
        email_verified:
          input.emailVerified !== undefined
            ? Boolean(input.emailVerified || current.email_verified)
            : current.email_verified,
        saved_address: input.savedAddress ?? current.saved_address,
        status: "active",
        sign_in_count: nextCount,
        last_signed_in_at: input.incrementCount === false
          ? current.last_signed_in_at
          : now,
        signed_out_at: null,
      };
      existing[matchIndex] = updatedRecord;
    } else {
      updatedRecord = {
        id: `signin-${crypto.randomUUID()}`,
        user_id: input.userId ?? null,
        phone_e164: cleanPhoneE164,
        phone_last10: cleanLast10,
        email: cleanEmail,
        full_name: cleanFullName,
        auth_channel:
          input.authChannel ?? (input.emailVerified ? "email" : "sms"),
        phone_verified: Boolean(input.phoneVerified),
        email_verified: Boolean(input.emailVerified),
        saved_address: input.savedAddress ?? null,
        status: "active",
        sign_in_count: 1,
        first_signed_in_at: now,
        last_signed_in_at: now,
        signed_out_at: null,
      };
      existing.unshift(updatedRecord);
    }

    await saveSignedInCustomerRecords(existing);
    return updatedRecord;
  } catch (err) {
    console.error("[customer-signins] Failed to record sign-in:", err);
    return null;
  }
}

export async function markCustomerSignedOut(input: {
  phoneLast10?: string | null;
  email?: string | null;
}): Promise<void> {
  try {
    const cleanLast10 = normalizeLast10(input.phoneLast10);
    const cleanEmail = normalizeEmail(input.email);
    if (!cleanLast10 && !cleanEmail) return;

    const existing = await getSignedInCustomers();
    const now = new Date().toISOString();
    let changed = false;

    const updated = existing.map((rec) => {
      const matched =
        (cleanLast10 && rec.phone_last10 === cleanLast10) ||
        (cleanEmail && rec.email?.toLowerCase() === cleanEmail);
      if (!matched) return rec;
      changed = true;
      return {
        ...rec,
        status: "signed_out" as const,
        signed_out_at: now,
      };
    });

    if (changed) {
      await saveSignedInCustomerRecords(updated);
    }
  } catch (err) {
    console.error("[customer-signins] Failed to mark signed out:", err);
  }
}

export async function deleteSignedInCustomer(id: string): Promise<boolean> {
  const existing = await getSignedInCustomers();
  const next = existing.filter((rec) => rec.id !== id);
  if (next.length === existing.length) {
    return false;
  }
  await saveSignedInCustomerRecords(next);
  return true;
}
