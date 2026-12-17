import { sanitizeSafeUrl } from "@/lib/security/sanitize";
import {
  addDaysIsoDate,
  buildDemoTrackingResult,
  deterministicCodeSuffix,
  getShipmentStatusLabel,
  normalizeExternalShipmentStatus,
  type CourierAdapter,
  type CreateShipmentInput,
  type CreateShipmentResult,
  type TrackingContext,
  type TrackingEvent,
  type TrackingResult,
} from "@/lib/shipping/types";

const SHIPROCKET_BASE_URL = "https://apiv2.shiprocket.in/v1/external";

interface CachedToken {
  token: string;
  expiresAtMs: number;
}

let cachedShiprocketToken: CachedToken | null = null;

function isShiprocketConfigured(): boolean {
  return Boolean(
    process.env.SHIPROCKET_EMAIL?.trim() &&
      process.env.SHIPROCKET_PASSWORD?.trim()
  );
}

async function getShiprocketToken(forceRefresh = false): Promise<string> {
  if (
    !forceRefresh &&
    cachedShiprocketToken &&
    cachedShiprocketToken.expiresAtMs > Date.now()
  ) {
    return cachedShiprocketToken.token;
  }

  const email = process.env.SHIPROCKET_EMAIL!.trim();
  const password = process.env.SHIPROCKET_PASSWORD!.trim();

  const res = await fetch(`${SHIPROCKET_BASE_URL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
    cache: "no-store",
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(
      `Shiprocket authentication failed (${res.status}): ${body || res.statusText}`
    );
  }

  const data = (await res.json()) as { token?: string };
  if (!data.token) {
    throw new Error("Shiprocket authentication returned no token.");
  }

  // Shiprocket tokens remain valid ~10 days; cache for 8 days to stay well inside window
  cachedShiprocketToken = {
    token: data.token,
    expiresAtMs: Date.now() + 8 * 24 * 60 * 60 * 1000,
  };

  return data.token;
}

async function shiprocketFetch(
  path: string,
  init: RequestInit
): Promise<Response> {
  let token = await getShiprocketToken(false);
  let res = await fetch(`${SHIPROCKET_BASE_URL}${path}`, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
      Authorization: `Bearer ${token}`,
    },
    cache: "no-store",
  });

  if (res.status === 401) {
    token = await getShiprocketToken(true);
    res = await fetch(`${SHIPROCKET_BASE_URL}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init.headers ?? {}),
        Authorization: `Bearer ${token}`,
      },
      cache: "no-store",
    });
  }

  return res;
}

export class ShiprocketAdapter implements CourierAdapter {
  readonly provider = "shiprocket" as const;

  async createShipment(
    input: CreateShipmentInput
  ): Promise<CreateShipmentResult> {
    if (!isShiprocketConfigured()) {
      const suffix = deterministicCodeSuffix(input.orderNumber, 7);
      const awbCode = `SRJIV${suffix}`;
      return {
        provider: this.provider,
        shipmentId: `SR-${suffix}`,
        awbCode,
        courierName: "Shiprocket Priority Air (Insured)",
        trackingUrl: `https://shiprocket.co/tracking/${encodeURIComponent(awbCode)}`,
        shippingCostInr: 380,
        status: "manifested",
        estimatedDelivery: addDaysIsoDate(4),
        demoMode: true,
      };
    }

    const nameParts = input.customerName.trim().split(/\s+/);
    const firstName = nameParts[0] || input.customerName;
    const lastName = nameParts.slice(1).join(" ") || "Client";

    const payload = {
      order_id: input.orderNumber,
      order_date: new Date().toISOString().slice(0, 16).replace("T", " "),
      pickup_location: process.env.SHIPROCKET_PICKUP_LOCATION?.trim() || "Primary",
      billing_customer_name: firstName,
      billing_last_name: lastName,
      billing_address: input.shippingAddress.line1,
      billing_address_2: input.shippingAddress.line2 ?? "",
      billing_city: input.shippingAddress.city,
      billing_pincode: input.shippingAddress.pincode,
      billing_state: input.shippingAddress.state,
      billing_country: input.shippingAddress.country || "India",
      billing_email: input.customerEmail,
      billing_phone: input.customerPhone.replace(/\D/g, "").slice(-10),
      shipping_is_billing: true,
      order_items: input.items.map((item) => ({
        name: item.title,
        sku: item.sku,
        units: item.quantity,
        selling_price: item.unitPriceInr,
      })),
      payment_method: input.paymentMode === "cod" ? "COD" : "Prepaid",
      sub_total: input.totalInr,
      length: 36,
      breadth: 28,
      height: 8,
      weight: input.weightKg ?? 1.2,
    };

    const res = await shiprocketFetch("/orders/create/adhoc", {
      method: "POST",
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errorText = await res.text().catch(() => "");
      throw new Error(
        `Shiprocket shipment creation failed (${res.status}): ${errorText}`
      );
    }

    const data = (await res.json()) as {
      shipment_id?: number | string;
      order_id?: number | string;
      awb_code?: string;
      courier_name?: string;
    };

    const shipmentId = String(
      data.shipment_id ?? data.order_id ?? deterministicCodeSuffix(input.orderNumber)
    );
    const awbCode =
      data.awb_code?.trim() || `SR${deterministicCodeSuffix(shipmentId, 8)}`;

    return {
      provider: this.provider,
      shipmentId,
      awbCode,
      courierName: data.courier_name?.trim() || "Shiprocket Priority Air",
      trackingUrl: `https://shiprocket.co/tracking/${encodeURIComponent(awbCode)}`,
      shippingCostInr: 380,
      status: data.awb_code ? "manifested" : "label_pending",
      estimatedDelivery: addDaysIsoDate(4),
      demoMode: false,
    };
  }

  async getTracking(
    awbCode: string,
    context?: TrackingContext
  ): Promise<TrackingResult> {
    const cleanAwb = awbCode.trim();
    const trackingUrl = `https://shiprocket.co/tracking/${encodeURIComponent(cleanAwb)}`;

    if (!isShiprocketConfigured()) {
      return buildDemoTrackingResult({
        provider: this.provider,
        awbCode: cleanAwb,
        defaultCourierName: "Shiprocket Priority Air (Insured)",
        trackingUrl,
        context,
      });
    }

    const res = await shiprocketFetch(
      `/courier/track/awb/${encodeURIComponent(cleanAwb)}`,
      { method: "GET" }
    );

    if (!res.ok) {
      return buildDemoTrackingResult({
        provider: this.provider,
        awbCode: cleanAwb,
        defaultCourierName: "Shiprocket Priority Air (Insured)",
        trackingUrl,
        context,
      });
    }

    const payload = (await res.json()) as {
      tracking_data?: {
        track_status?: number;
        shipment_status?: number;
        etd?: string;
        track_url?: string;
        shipment_track?: Array<{
          current_status?: string;
          courier_name?: string;
          edd?: string;
        }>;
        shipment_track_activities?: Array<{
          date?: string;
          status?: string;
          activity?: string;
          location?: string;
        }>;
      };
    };

    const td = payload.tracking_data;
    const summary = td?.shipment_track?.[0];
    const activities = td?.shipment_track_activities ?? [];

    if (!td || (activities.length === 0 && !summary)) {
      return buildDemoTrackingResult({
        provider: this.provider,
        awbCode: cleanAwb,
        defaultCourierName: "Shiprocket Priority Air (Insured)",
        trackingUrl,
        context,
      });
    }

    const currentStatus = normalizeExternalShipmentStatus(
      summary?.current_status ?? context?.status
    );
    const events: TrackingEvent[] = activities.map((act) => ({
      timestamp: act.date || new Date().toISOString(),
      status: act.status || "Update",
      location: act.location || "Transit Hub",
      description: act.activity || act.status || "Shipment scan recorded",
    }));

    const sanitizedTrackUrl = td.track_url
      ? sanitizeSafeUrl(td.track_url, {
          allowRelative: false,
          allowHttpInDev: false,
        })
      : null;

    return {
      provider: this.provider,
      awbCode: cleanAwb,
      courierName:
        summary?.courier_name?.trim() ||
        context?.courierName ||
        "Shiprocket Priority Air",
      currentStatus,
      statusLabel: getShipmentStatusLabel(currentStatus),
      estimatedDelivery:
        summary?.edd || td.etd || context?.estimatedDelivery || null,
      trackingUrl: sanitizedTrackUrl || trackingUrl,
      events,
      demoMode: false,
    };
  }
}
