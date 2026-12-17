export const SAREE_MEDIA_BUCKET = "saree-media";

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}

export function isSupabaseAdminConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.SUPABASE_SERVICE_ROLE_KEY
  );
}

/**
 * Live-only mode is enforced across all environments: Demo Mode is disabled.
 */
export function isDemoModeAllowed(): boolean {
  return false;
}

/**
 * Allows the public storefront catalog, checkout, order tracking, and review
 * flows to operate against the built-in catalog store when Supabase env vars
 * have not yet been configured, unless REQUIRE_LIVE_DB="true" is set.
 */
export function isPublicStoreFallbackAllowed(): boolean {
  if (isSupabaseConfigured()) return false;
  return process.env.REQUIRE_LIVE_DB !== "true";
}

export function getSupabasePublicEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error(
      "Supabase public environment variables are not configured."
    );
  }
  return { url, anonKey };
}
