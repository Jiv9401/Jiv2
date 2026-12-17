/**
 * Client-safe URL, href, media src, email href, and slug encoding helpers.
 * Blocks javascript:, data:text/html, data:image/svg+xml, vbscript:, file:,
 * protocol-relative //, and malformed schemes before binding to DOM attributes.
 */

const CONTROL_CHAR_REGEX = /[\u0000-\u001F\u007F]/g;

const BLOCKED_HREF_SCHEME_REGEX =
  /^(javascript|data|vbscript|file|blob):/i;

const BLOCKED_MEDIA_SCHEME_REGEX =
  /^(javascript|vbscript|file|blob):/i;

const SAFE_MEDIA_DATA_URL_REGEX =
  /^data:(image\/(?:jpeg|png|webp|avif)|video\/(?:mp4|webm));base64,[A-Za-z0-9+/=]+$/i;

const EMAIL_ADDRESS_REGEX = /^[^\s@<>"]{1,64}@[^\s@<>"]{1,253}\.[^\s@<>"]{2,}$/;

function cleanUrlString(value: string | null | undefined): string {
  if (typeof value !== "string") return "";
  return value.replace(CONTROL_CHAR_REGEX, "").trim();
}

function hasObfuscatedBlockedScheme(
  cleaned: string,
  pattern: RegExp
): boolean {
  const collapsed = cleaned.replace(/[\s\u0000-\u001F]+/g, "");
  return pattern.test(collapsed);
}

/**
 * Validates and returns a safe href for <a href> or Next <Link href> bindings.
 * Allows https:, single-leading-slash relative paths (/...), mailto:, and tel:.
 */
export function safeClientHref(
  url: string | null | undefined,
  fallback = "#"
): string {
  const cleaned = cleanUrlString(url);
  if (!cleaned) return fallback;

  if (hasObfuscatedBlockedScheme(cleaned, BLOCKED_HREF_SCHEME_REGEX)) {
    return fallback;
  }

  // Reject protocol-relative and backslash bypass forms
  if (
    cleaned.startsWith("//") ||
    cleaned.startsWith("/\\") ||
    cleaned.startsWith("\\")
  ) {
    return fallback;
  }

  if (cleaned.startsWith("/")) {
    return cleaned;
  }

  const lower = cleaned.toLowerCase();
  if (lower.startsWith("mailto:")) {
    const addr = cleaned.slice(7).split("?")[0]?.trim() ?? "";
    if (!addr || addr.length > 254 || !EMAIL_ADDRESS_REGEX.test(addr)) {
      return fallback;
    }
    return cleaned;
  }

  if (lower.startsWith("tel:")) {
    const phone = cleaned.slice(4).trim();
    if (!phone || !/^\+?[0-9\s().-]{6,24}$/.test(phone)) {
      return fallback;
    }
    return `tel:${phone}`;
  }

  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol.toLowerCase() === "https:") {
      return parsed.toString();
    }
    return fallback;
  } catch {
    return fallback;
  }
}

/**
 * Validates and returns a safe src for <img>, <Image>, <video>, or poster bindings.
 * Allows https:, single-leading-slash relative paths (/...), and strictly scoped
 * raster/video base64 data URLs (never data:text/html or data:image/svg+xml).
 */
export function safeClientMediaSrc(
  url: string | null | undefined,
  fallback = ""
): string {
  const cleaned = cleanUrlString(url);
  if (!cleaned) return fallback;

  if (hasObfuscatedBlockedScheme(cleaned, BLOCKED_MEDIA_SCHEME_REGEX)) {
    return fallback;
  }

  const collapsed = cleaned.replace(/[\s\u0000-\u001F]+/g, "");
  if (/^data:/i.test(collapsed)) {
    return SAFE_MEDIA_DATA_URL_REGEX.test(cleaned) ? cleaned : fallback;
  }

  if (
    cleaned.startsWith("//") ||
    cleaned.startsWith("/\\") ||
    cleaned.startsWith("\\")
  ) {
    return fallback;
  }

  if (cleaned.startsWith("/")) {
    return cleaned;
  }

  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol.toLowerCase() === "https:") {
      return parsed.toString();
    }
    return fallback;
  } catch {
    return fallback;
  }
}

/**
 * Validates an email address and returns a safe mailto: href, or fallback.
 */
export function safeEmailHref(
  email: string | null | undefined,
  fallback = "#"
): string {
  const cleaned = cleanUrlString(email);
  if (!cleaned || cleaned.length > 254 || !EMAIL_ADDRESS_REGEX.test(cleaned)) {
    return fallback;
  }
  return `mailto:${cleaned}`;
}

/**
 * Safely encodes a dynamic product/collection slug segment for URL paths.
 */
export function safeSlugSegment(slug: string | null | undefined): string {
  if (typeof slug !== "string") return "";
  const cleaned = slug.replace(CONTROL_CHAR_REGEX, "").trim();
  return cleaned ? encodeURIComponent(cleaned) : "";
}
