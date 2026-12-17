/**
 * Core input sanitization, URL/href allowlisting, CSV formula escaping,
 * PostgREST pattern escaping, and identifier validation helpers.
 */

const CONTROL_CHAR_REGEX = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g;

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SEEDED_ENTITY_ID_REGEX =
  /^(prod|col|var|ord|cpn|rev|led|exp|ret|inv|enq|sub|blk|act)-[a-zA-Z0-9_-]{1,40}$/;

const DANGEROUS_SCHEME_PREFIX_REGEX =
  /^(javascript|data|vbscript|file|blob):/i;

const CSV_FORMULA_LEADING_CHAR_REGEX = /^[=+\-@\t\r]/;

/**
 * Strips dangerous ASCII C0/DEL control characters while preserving tabs and newlines.
 */
export function stripControlChars(str: string): string {
  if (typeof str !== "string") return "";
  return str.replace(/\r\n?/g, "\n").replace(CONTROL_CHAR_REGEX, "");
}

/**
 * Sanitizes plain text input by removing control characters, trimming whitespace,
 * and bounding total length.
 */
export function sanitizePlainText(str: string, maxLen = 500): string {
  if (typeof str !== "string") return "";
  const cleaned = stripControlChars(str).trim();
  if (Number.isFinite(maxLen) && maxLen > 0 && cleaned.length > maxLen) {
    return cleaned.slice(0, maxLen).trim();
  }
  return cleaned;
}

/**
 * Validates and normalizes media/asset URLs.
 * Blocks javascript:, data:, vbscript:, file:, blob:, protocol-relative (//),
 * and backslash tricks; enforces https: (or http: in dev if opted in) or / relative paths.
 */
export function sanitizeSafeUrl(
  url: string,
  opts?: { allowRelative?: boolean; allowHttpInDev?: boolean }
): string | null {
  if (typeof url !== "string") return null;
  const allowRelative = opts?.allowRelative ?? true;
  const allowHttpInDev = opts?.allowHttpInDev ?? false;

  const cleaned = stripControlChars(url).trim();
  if (!cleaned) return null;

  // Collapse internal whitespace/control characters when checking for obfuscated schemes
  const collapsed = cleaned.replace(/[\s\u0000-\u001F]+/g, "");
  if (DANGEROUS_SCHEME_PREFIX_REGEX.test(collapsed)) {
    return null;
  }

  // Block protocol-relative URLs (//evil.com) and backslash variants (/\\evil.com)
  if (cleaned.startsWith("//") || cleaned.startsWith("/\\") || cleaned.startsWith("\\")) {
    return null;
  }

  if (cleaned.startsWith("/")) {
    return allowRelative ? cleaned : null;
  }

  try {
    const parsed = new URL(cleaned);
    const protocol = parsed.protocol.toLowerCase();
    if (protocol === "https:") {
      return parsed.toString();
    }
    if (
      protocol === "http:" &&
      allowHttpInDev &&
      process.env.NODE_ENV !== "production"
    ) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Validates and normalizes link href targets.
 * Allows https:, / (relative, non-protocol-relative), mailto:, and tel: only.
 */
export function sanitizeHref(url: string): string | null {
  if (typeof url !== "string") return null;
  const cleaned = stripControlChars(url).trim();
  if (!cleaned) return null;

  const collapsed = cleaned.replace(/[\s\u0000-\u001F]+/g, "");
  if (DANGEROUS_SCHEME_PREFIX_REGEX.test(collapsed)) {
    return null;
  }

  if (cleaned.startsWith("//") || cleaned.startsWith("/\\") || cleaned.startsWith("\\")) {
    return null;
  }

  if (cleaned.startsWith("/")) {
    return cleaned;
  }

  const lower = cleaned.toLowerCase();
  if (lower.startsWith("mailto:")) {
    const addr = cleaned.slice(7).split("?")[0]?.trim() ?? "";
    if (!addr || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr)) {
      return null;
    }
    return cleaned;
  }

  if (lower.startsWith("tel:")) {
    const num = cleaned.slice(4).trim();
    if (!num || !/^\+?[0-9\s().-]{6,24}$/.test(num)) {
      return null;
    }
    return `tel:${num}`;
  }

  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol.toLowerCase() === "https:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Escapes a single CSV cell per RFC-4180 while neutralizing spreadsheet formula
 * injection prefixes (=, +, -, @, \t, \r) with a leading apostrophe.
 */
export function escapeCsvFormulaCell(val: unknown): string {
  const raw =
    val === null || val === undefined ? "" : stripControlChars(String(val));
  const neutralized = CSV_FORMULA_LEADING_CHAR_REGEX.test(raw)
    ? `'${raw}`
    : raw;

  if (/[",\r\n]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}

/**
 * Escapes PostgREST ILIKE / pattern wildcard and escape characters (\, %, _).
 */
export function escapePostgrestPattern(val: string): string {
  if (typeof val !== "string") return "";
  return stripControlChars(val).replace(/[\\%_]/g, (ch) => `\\${ch}`);
}

/**
 * Validates standard RFC-4122 UUID format.
 */
export function isValidUuid(id: string): boolean {
  if (typeof id !== "string") return false;
  return UUID_REGEX.test(id.trim());
}

/**
 * Validates either a UUID or a seeded storefront/admin entity identifier.
 */
export function isValidProductOrCollectionId(id: string): boolean {
  if (typeof id !== "string") return false;
  const trimmed = id.trim();
  return UUID_REGEX.test(trimmed) || SEEDED_ENTITY_ID_REGEX.test(trimmed);
}
