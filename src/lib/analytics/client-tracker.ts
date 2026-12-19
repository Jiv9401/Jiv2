"use client";

export type ClientAnalyticsEventType =
  | "page_view"
  | "product_view"
  | "swatch_switch"
  | "wishlist_add"
  | "add_to_bag";

export interface AnalyticsAttributionPayload {
  sessionId: string;
  visitorId: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  clickId: string;
  referrer: string;
  deviceType: "mobile" | "tablet" | "desktop";
  isReturning: boolean;
}

const VISITOR_KEY = "jiv_origin_visitor_v1";
const VISITOR_SEEN_DAY_KEY = "jiv_origin_seen_day_v1";
const SESSION_KEY = "jiv_origin_session_v1";
const ATTRIBUTION_KEY = "jiv_origin_utm_v1";
const SESSION_IDLE_MS = 30 * 60 * 1000;

function randomId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  }
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function isAutomatedBrowser(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") {
    return true;
  }
  if (navigator.webdriver) return true;
  const ua = navigator.userAgent ?? "";
  return /bot|crawl|spider|headless|lighthouse|pingdom|uptime/i.test(ua);
}

function detectDeviceType(): "mobile" | "tablet" | "desktop" {
  if (typeof window === "undefined") return "desktop";
  const w = window.innerWidth || 1280;
  if (w < 640) return "mobile";
  if (w < 1024) return "tablet";
  return "desktop";
}

function normalizeReferrerHost(rawReferrer: string): string {
  if (!rawReferrer) return "";
  try {
    const parsed = new URL(rawReferrer);
    const host = parsed.hostname.replace(/^www\./i, "").toLowerCase();
    if (
      typeof window !== "undefined" &&
      host === window.location.hostname.replace(/^www\./i, "").toLowerCase()
    ) {
      return "";
    }
    return host;
  } catch {
    return "";
  }
}

function inferSourceFromReferrer(refHost: string): {
  utmSource: string;
  utmMedium: string;
} {
  if (!refHost) {
    return { utmSource: "direct", utmMedium: "none" };
  }
  if (refHost.includes("instagram.")) {
    return { utmSource: "instagram", utmMedium: "social" };
  }
  if (refHost.includes("facebook.") || refHost.includes("fb.")) {
    return { utmSource: "facebook", utmMedium: "social" };
  }
  if (refHost.includes("whatsapp.") || refHost.includes("wa.me")) {
    return { utmSource: "whatsapp", utmMedium: "social" };
  }
  if (refHost.includes("youtube.") || refHost.includes("youtu.be")) {
    return { utmSource: "youtube", utmMedium: "social" };
  }
  if (refHost.includes("google.")) {
    return { utmSource: "google", utmMedium: "organic" };
  }
  return { utmSource: refHost, utmMedium: "referral" };
}

function resolveVisitorAndSession(): {
  visitorId: string;
  sessionId: string;
  isReturning: boolean;
} {
  let visitorId = "";
  let isReturning = false;
  const todayStr = new Date().toISOString().slice(0, 10);

  try {
    const storedVisitor = window.localStorage.getItem(VISITOR_KEY);
    if (storedVisitor) {
      visitorId = storedVisitor;
      const firstSeenDay = window.localStorage.getItem(VISITOR_SEEN_DAY_KEY);
      if (firstSeenDay && firstSeenDay !== todayStr) {
        isReturning = true;
      }
    } else {
      visitorId = randomId("vis");
      window.localStorage.setItem(VISITOR_KEY, visitorId);
      window.localStorage.setItem(VISITOR_SEEN_DAY_KEY, todayStr);
    }
  } catch {
    visitorId = randomId("vis");
  }

  let sessionId = "";
  const now = Date.now();
  try {
    const rawSession = window.sessionStorage.getItem(SESSION_KEY);
    if (rawSession) {
      const parsed = JSON.parse(rawSession) as { id?: string; lastAt?: number };
      if (
        parsed?.id &&
        typeof parsed.lastAt === "number" &&
        now - parsed.lastAt < SESSION_IDLE_MS
      ) {
        sessionId = parsed.id;
      }
    }
    if (!sessionId) {
      sessionId = randomId("sess");
    }
    window.sessionStorage.setItem(
      SESSION_KEY,
      JSON.stringify({ id: sessionId, lastAt: now })
    );
  } catch {
    sessionId = randomId("sess");
  }

  return { visitorId, sessionId, isReturning };
}

function resolveFirstTouchUtm(): {
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  clickId: string;
  referrer: string;
} {
  const params = new URLSearchParams(window.location.search);
  const urlSource = params.get("utm_source")?.trim() || "";
  const urlMedium = params.get("utm_medium")?.trim() || "";
  const urlCampaign = params.get("utm_campaign")?.trim() || "";

  const fbclid = params.get("fbclid")?.trim();
  const gclid = params.get("gclid")?.trim();
  const msclkid = params.get("msclkid")?.trim();
  const gbraid = params.get("gbraid")?.trim();
  const wbraid = params.get("wbraid")?.trim();
  const urlClickId = fbclid
    ? `fbclid:${fbclid.slice(0, 24)}`
    : gclid
      ? `gclid:${gclid.slice(0, 24)}`
      : gbraid
        ? `gbraid:${gbraid.slice(0, 24)}`
        : wbraid
          ? `wbraid:${wbraid.slice(0, 24)}`
          : msclkid
            ? `msclkid:${msclkid.slice(0, 24)}`
            : "";

  const refHost = normalizeReferrerHost(document.referrer || "");

  try {
    const existingRaw = window.sessionStorage.getItem(ATTRIBUTION_KEY);
    if (existingRaw && !urlSource && !urlClickId && !refHost) {
      return JSON.parse(existingRaw);
    }
  } catch {
    // Ignore storage parse issues
  }

  const inferred = inferSourceFromReferrer(refHost);
  const resolved = {
    utmSource: urlSource || (urlClickId.startsWith("fbclid") ? "facebook" : urlClickId.startsWith("gclid") ? "google" : inferred.utmSource),
    utmMedium: urlMedium || (urlClickId ? "cpc" : inferred.utmMedium),
    utmCampaign: urlCampaign,
    clickId: urlClickId,
    referrer: refHost,
  };

  try {
    window.sessionStorage.setItem(ATTRIBUTION_KEY, JSON.stringify(resolved));
  } catch {
    // Ignore storage errors
  }

  return resolved;
}

export function getAnalyticsAttribution(): AnalyticsAttributionPayload | null {
  if (typeof window === "undefined" || isAutomatedBrowser()) {
    return null;
  }
  const { visitorId, sessionId, isReturning } = resolveVisitorAndSession();
  const utm = resolveFirstTouchUtm();
  return {
    sessionId,
    visitorId,
    utmSource: utm.utmSource,
    utmMedium: utm.utmMedium,
    utmCampaign: utm.utmCampaign,
    clickId: utm.clickId,
    referrer: utm.referrer,
    deviceType: detectDeviceType(),
    isReturning,
  };
}

export function trackStorefrontEvent(input: {
  eventType: ClientAnalyticsEventType;
  path?: string;
  productId?: string | null;
  collectionSlug?: string | null;
}) {
  if (typeof window === "undefined" || isAutomatedBrowser()) {
    return;
  }

  const currentPath = input.path ?? window.location.pathname ?? "/";
  if (currentPath.startsWith("/admin") || currentPath.startsWith("/api")) {
    return;
  }

  const attribution = getAnalyticsAttribution();
  if (!attribution) return;

  const payload = JSON.stringify({
    event_type: input.eventType,
    session_id: attribution.sessionId,
    visitor_id: attribution.visitorId,
    path: currentPath,
    product_id: input.productId ?? null,
    collection_slug: input.collectionSlug ?? null,
    utm_source: attribution.utmSource || "direct",
    utm_medium: attribution.utmMedium || "none",
    utm_campaign: attribution.utmCampaign || null,
    click_id: attribution.clickId || null,
    referrer: attribution.referrer || null,
    device_type: attribution.deviceType,
    is_returning: attribution.isReturning,
  });

  try {
    void fetch("/api/analytics/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      keepalive: true,
    }).catch(() => {});
  } catch {
    // Telemetry must never interrupt shopping flow
  }
}
