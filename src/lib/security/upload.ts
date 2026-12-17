import { randomUUID } from "node:crypto";

export const ALLOWED_MEDIA_FOLDERS = ["drapes", "macros", "videos"] as const;
export type AllowedMediaFolder = (typeof ALLOWED_MEDIA_FOLDERS)[number];

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_VIDEO_BYTES = 50 * 1024 * 1024; // 50 MB

export type MediaValidationResult =
  | {
      ok: true;
      folder: AllowedMediaFolder;
      mimeType: string;
      extension: string;
      safeFilename: string;
    }
  | {
      ok: false;
      error: string;
      status: number;
    };

const BLOCKED_EXTENSIONS = new Set([
  "svg",
  "svgz",
  "html",
  "htm",
  "xhtml",
  "js",
  "mjs",
  "cjs",
  "jsx",
  "ts",
  "tsx",
  "zip",
  "rar",
  "7z",
  "tar",
  "gz",
  "exe",
  "dll",
  "bat",
  "cmd",
  "sh",
  "ps1",
  "php",
  "jsp",
  "asp",
  "aspx",
  "xml",
]);

const BLOCKED_MIME_PATTERNS = [
  /svg/i,
  /html/i,
  /javascript/i,
  /ecmascript/i,
  /zip/i,
  /executable/i,
  /msdownload/i,
  /xml/i,
  /x-sh/i,
  /x-php/i,
];

interface MagicMatch {
  mimeType: string;
  extension: string;
  kind: "image" | "video";
}

function readAscii(bytes: Uint8Array, start: number, length: number): string {
  if (bytes.length < start + length) return "";
  let out = "";
  for (let i = 0; i < length; i += 1) {
    out += String.fromCharCode(bytes[start + i]);
  }
  return out;
}

function detectMagicType(
  bytes: Uint8Array,
  declaredMime: string,
  declaredExt: string,
  folder: AllowedMediaFolder
): MagicMatch | { blockedReason: string } | null {
  if (bytes.length < 4) {
    return null;
  }

  // Block ZIP (PK\x03\x04 / PK\x05\x06) and PE/EXE (MZ)
  if (
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    (bytes[2] === 0x03 || bytes[2] === 0x05)
  ) {
    return { blockedReason: "ZIP/archive payloads are not permitted." };
  }
  if (bytes[0] === 0x4d && bytes[1] === 0x5a) {
    return { blockedReason: "Executable payloads are not permitted." };
  }

  // Block HTML/SVG/XML text payloads (leading '<' or BOM/whitespace + '<')
  const asciiPrefix = readAscii(bytes, 0, Math.min(bytes.length, 16))
    .replace(/^\uFEFF/, "")
    .trimStart()
    .toLowerCase();
  if (
    asciiPrefix.startsWith("<svg") ||
    asciiPrefix.startsWith("<!doctype") ||
    asciiPrefix.startsWith("<html") ||
    asciiPrefix.startsWith("<?xml") ||
    asciiPrefix.startsWith("<script")
  ) {
    return { blockedReason: "SVG, HTML, and XML payloads are not permitted." };
  }

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { mimeType: "image/jpeg", extension: "jpg", kind: "image" };
  }

  // PNG: 89 50 4E 47
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47
  ) {
    return { mimeType: "image/png", extension: "png", kind: "image" };
  }

  // WebP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    readAscii(bytes, 0, 4) === "RIFF" &&
    readAscii(bytes, 8, 4) === "WEBP"
  ) {
    return { mimeType: "image/webp", extension: "webp", kind: "image" };
  }

  // WebM (EBML): 1A 45 DF A3
  if (
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3
  ) {
    return { mimeType: "video/webm", extension: "webm", kind: "video" };
  }

  // ISO BMFF (AVIF / MP4): "ftyp" at offset 4
  if (bytes.length >= 8 && readAscii(bytes, 4, 4) === "ftyp") {
    const brand = readAscii(bytes, 8, 4).toLowerCase();
    if (brand === "avif" || brand === "avis") {
      return { mimeType: "image/avif", extension: "avif", kind: "image" };
    }
    if (
      (brand === "mif1" || brand === "msf1") &&
      (declaredMime === "image/avif" || declaredExt === "avif")
    ) {
      return { mimeType: "image/avif", extension: "avif", kind: "image" };
    }
    // Common MP4 major brands: mp41, mp42, isom, iso2, avc1, M4V , qt
    if (
      brand === "mp41" ||
      brand === "mp42" ||
      brand === "isom" ||
      brand === "iso2" ||
      brand === "avc1" ||
      brand === "m4v " ||
      brand === "dash" ||
      folder === "videos" ||
      declaredMime === "video/mp4"
    ) {
      return { mimeType: "video/mp4", extension: "mp4", kind: "video" };
    }
    // Generic ftyp in image folder without avif brand -> reject ambiguous/video container
    return { mimeType: "video/mp4", extension: "mp4", kind: "video" };
  }

  return null;
}

/**
 * Strictly validates folder name, declared metadata, file byte caps, and real
 * binary magic bytes before accepting a media upload.
 */
export async function validateAndInspectMediaUpload(
  file: File,
  folderRaw: string
): Promise<MediaValidationResult> {
  const normalizedFolder =
    typeof folderRaw === "string" ? folderRaw.trim().toLowerCase() : "";

  if (
    !ALLOWED_MEDIA_FOLDERS.includes(normalizedFolder as AllowedMediaFolder)
  ) {
    return {
      ok: false,
      error: `Invalid media folder "${normalizedFolder || "(empty)"}". Allowed folders: drapes, macros, videos.`,
      status: 400,
    };
  }
  const folder = normalizedFolder as AllowedMediaFolder;

  if (!(file instanceof File) || file.size <= 0) {
    return {
      ok: false,
      error: "A non-empty media file is required.",
      status: 400,
    };
  }

  // Enforce byte-size caps BEFORE reading file bytes
  const maxBytesForFolder =
    folder === "videos" ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
  if (file.size > maxBytesForFolder) {
    const limitMb = Math.round(maxBytesForFolder / (1024 * 1024));
    return {
      ok: false,
      error: `File exceeds the ${limitMb} MB size limit for "${folder}".`,
      status: 413,
    };
  }

  const declaredMime = (file.type || "").trim().toLowerCase();
  const rawName = (file.name || "").trim();
  const extMatch = rawName.match(/\.([a-zA-Z0-9]+)$/);
  const declaredExt = extMatch ? extMatch[1].toLowerCase() : "";

  if (declaredExt && BLOCKED_EXTENSIONS.has(declaredExt)) {
    return {
      ok: false,
      error: `File type ".${declaredExt}" is blocked for security reasons.`,
      status: 415,
    };
  }

  if (
    declaredMime &&
    BLOCKED_MIME_PATTERNS.some((pattern) => pattern.test(declaredMime))
  ) {
    return {
      ok: false,
      error: `MIME type "${declaredMime}" is blocked for security reasons.`,
      status: 415,
    };
  }

  let headerBuffer: ArrayBuffer;
  try {
    headerBuffer = await file.slice(0, 16).arrayBuffer();
  } catch {
    return {
      ok: false,
      error: "Unable to read uploaded file header.",
      status: 400,
    };
  }

  const bytes = new Uint8Array(headerBuffer);
  const detected = detectMagicType(bytes, declaredMime, declaredExt, folder);

  if (!detected) {
    return {
      ok: false,
      error:
        "Unsupported or unrecognized media file signature. Allowed formats: JPEG, PNG, WebP, AVIF, MP4, WebM.",
      status: 415,
    };
  }

  if ("blockedReason" in detected) {
    return {
      ok: false,
      error: detected.blockedReason,
      status: 415,
    };
  }

  if (folder === "videos" && detected.kind !== "video") {
    return {
      ok: false,
      error: "Only MP4 or WebM video files may be uploaded to the 'videos' folder.",
      status: 400,
    };
  }

  if (folder !== "videos" && detected.kind !== "image") {
    return {
      ok: false,
      error: "Only JPEG, PNG, WebP, or AVIF images may be uploaded to image folders.",
      status: 400,
    };
  }

  const maxBytesForKind =
    detected.kind === "video" ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
  if (file.size > maxBytesForKind) {
    const limitMb = Math.round(maxBytesForKind / (1024 * 1024));
    return {
      ok: false,
      error: `File exceeds the ${limitMb} MB limit.`,
      status: 413,
    };
  }

  return {
    ok: true,
    folder,
    mimeType: detected.mimeType,
    extension: detected.extension,
    safeFilename: `${randomUUID()}.${detected.extension}`,
  };
}
