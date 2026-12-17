import { sanitizeSafeUrl } from "@/lib/security/sanitize";
import type { PrimaryCourierKey, StoreConfig } from "@/types/database";

const DEFAULT_PARTNER_TEMPLATES: Record<PrimaryCourierKey, string> = {
  shipmozo: "https://app.shipmozo.com/track-order?awb={awb}",
  shiprocket: "https://shiprocket.co/tracking/{awb}",
  delhivery: "https://www.delhivery.com/track/package/{awb}",
  bluedart: "https://www.bluedart.com/tracking?trackFor=0&trackNo={awb}",
};

const PARTNER_PORTAL_ROOTS: Record<PrimaryCourierKey, string> = {
  shipmozo: "https://app.shipmozo.com/track-order",
  shiprocket: "https://shiprocket.co/tracking/",
  delhivery: "https://www.delhivery.com/track",
  bluedart: "https://www.bluedart.com/tracking",
};

const PARTNER_LABELS: Record<PrimaryCourierKey, string> = {
  shipmozo: "Shipmozo",
  shiprocket: "Shiprocket",
  delhivery: "Delhivery",
  bluedart: "BlueDart",
};

export function normalizePartnerProvider(
  provider?: string | null
): PrimaryCourierKey {
  if (
    provider === "shipmozo" ||
    provider === "shiprocket" ||
    provider === "delhivery" ||
    provider === "bluedart"
  ) {
    return provider;
  }
  return "shipmozo";
}

export function getShippingPartnerLabel(provider?: string | null): string {
  return PARTNER_LABELS[normalizePartnerProvider(provider)];
}

/**
 * Resolves the primary external tracking link controlled by the configured
 * shipping partner (e.g. Shipmozo, Shiprocket, Delhivery, BlueDart).
 */
export function resolvePartnerTrackingUrl(params: {
  provider?: string | null;
  couriersConfig?: StoreConfig["couriers"] | null;
  awbCode?: string | null;
  orderNumber?: string | null;
  existingTrackingUrl?: string | null;
}): string {
  const safeExisting = params.existingTrackingUrl
    ? sanitizeSafeUrl(params.existingTrackingUrl, {
        allowRelative: false,
        allowHttpInDev: false,
      })
    : null;
  if (safeExisting) {
    return safeExisting;
  }

  const key = normalizePartnerProvider(
    params.provider ?? params.couriersConfig?.primary_provider
  );
  const template =
    params.couriersConfig?.[key]?.tracking_url_template?.trim() ||
    DEFAULT_PARTNER_TEMPLATES[key];
  const awb = params.awbCode?.trim() ?? "";

  if (awb) {
    const filled = template
      .replace(/\{awb\}/gi, encodeURIComponent(awb))
      .replace(/\{orderNumber\}/gi, encodeURIComponent(params.orderNumber ?? ""));
    const safeFilled = sanitizeSafeUrl(filled, {
      allowRelative: false,
      allowHttpInDev: false,
    });
    if (safeFilled) {
      return safeFilled;
    }
  }

  return (
    sanitizeSafeUrl(PARTNER_PORTAL_ROOTS[key], {
      allowRelative: false,
      allowHttpInDev: false,
    }) ?? "https://app.shipmozo.com/track-order"
  );
}
