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

const SHIPMOZO_BASE_URL =
  process.env.SHIPMOZO_BASE_URL?.trim() ||
  "https://shipping-api.com/app/api/v1";

function isShipmozoConfigured(): boolean {
  return Boolean(
    process.env.SHIPMOZO_PUBLIC_KEY?.trim() &&
      process.env.SHIPMOZO_PRIVATE_KEY?.trim()
  );
}

function getShipmozoHeaders(): Record<string, string> {
  return {
    "Content-Type": "application/json",
    "public-key": process.env.SHIPMOZO_PUBLIC_KEY!.trim(),
    "private-key": process.env.SHIPMOZO_PRIVATE_KEY!.trim(),
    ...(process.env.SHIPMOZO_API_KEY?.trim()
      ? { "api-key": process.env.SHIPMOZO_API_KEY.trim() }
      : {}),
  };
}

function buildShipmozoFallbackTracking(
  awbCode: string,
  context?: TrackingContext
): TrackingResult {
  return buildDemoTrackingResult({
    provider: "shipmozo",
    awbCode,
    defaultCourierName: "Shipmozo Aggregator Express (Insured)",
    trackingUrl: `https://app.shipmozo.com/track-order?awb=${encodeURIComponent(awbCode)}`,
    context,
  });
}

export class ShipmozoAdapter implements CourierAdapter {
  readonly provider = "shipmozo" as const;

  async createShipment(
    input: CreateShipmentInput
  ): Promise<CreateShipmentResult> {
    if (!isShipmozoConfigured()) {
      const suffix = deterministicCodeSuffix(input.orderNumber, 7);
      const awbCode = `SMJIV${suffix}`;
      return {
        provider: this.provider,
        shipmentId: `SM-${suffix}`,
        awbCode,
        courierName: "Shipmozo Aggregator Express (Insured)",
        trackingUrl: `https://app.shipmozo.com/track-order?awb=${encodeURIComponent(awbCode)}`,
        shippingCostInr: 340,
        status: "manifested",
        estimatedDelivery: addDaysIsoDate(4),
        demoMode: true,
      };
    }

    const res = await fetch(`${SHIPMOZO_BASE_URL}/push-order`, {
      method: "POST",
      headers: getShipmozoHeaders(),
      body: JSON.stringify({
        order_id: input.orderNumber,
        order_date: new Date().toISOString().slice(0, 10),
        order_type: "ESSENTIALS",
        consignee_name: input.customerName,
        consignee_phone: input.customerPhone,
        consignee_email: input.customerEmail,
        consignee_address_line_one: input.shippingAddress.line1,
        consignee_address_line_two: input.shippingAddress.line2 ?? "",
        consignee_pin_code: input.shippingAddress.pincode,
        consignee_city: input.shippingAddress.city,
        consignee_state: input.shippingAddress.state,
        product_detail: input.items.map((item) => ({
          name: item.title,
          sku_number: item.sku,
          quantity: item.quantity,
          unit_price: item.unitPriceInr,
        })),
        payment_type: input.paymentMode === "cod" ? "COD" : "PREPAID",
        cod_amount: input.paymentMode === "cod" ? input.totalInr : 0,
        weight: 850,
        length: 38,
        width: 30,
        height: 6,
        warehouse_id: process.env.SHIPMOZO_WAREHOUSE_ID?.trim() || undefined,
      }),
      cache: "no-store",
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(
        `Shipmozo shipment creation failed (${res.status}): ${errText || res.statusText}`
      );
    }

    const data = (await res.json()) as {
      result?: string | number | boolean;
      data?: {
        order_id?: string;
        awb_number?: string;
        courier_name?: string;
        tracking_url?: string;
      } | null;
      message?: string;
    };

    if (
      data.result === "0" ||
      data.result === 0 ||
      data.result === false ||
      !data.data ||
      Array.isArray(data.data)
    ) {
      throw new Error(
        `Shipmozo rejected order dispatch: ${data.message || "Profile verification or courier allocation incomplete."}`
      );
    }

    const awbCode = data.data.awb_number?.trim() || "";
    const shipmentId = data.data.order_id?.trim() || `SM-${input.orderNumber}`;
    if (!awbCode && !data.data.order_id?.trim()) {
      throw new Error(
        `Shipmozo did not return an order or AWB reference: ${data.message || "Check warehouse ID and wallet balance."}`
      );
    }

    const resolvedAwb =
      awbCode || `SM-${deterministicCodeSuffix(input.orderNumber, 7)}`;
    const trackingUrl =
      (data.data.tracking_url
        ? sanitizeSafeUrl(data.data.tracking_url, { allowRelative: false })
        : null) ??
      `https://app.shipmozo.com/track-order?awb=${encodeURIComponent(resolvedAwb)}`;

    return {
      provider: this.provider,
      shipmentId,
      awbCode: resolvedAwb,
      courierName: data.data.courier_name || "Shipmozo Express",
      trackingUrl,
      shippingCostInr: 340,
      status: awbCode ? "manifested" : "label_pending",
      estimatedDelivery: addDaysIsoDate(4),
      demoMode: false,
    };
  }

  async getTracking(
    awbOrShipmentId: string,
    context?: TrackingContext
  ): Promise<TrackingResult> {
    const cleanedCode = awbOrShipmentId.trim();
    if (!isShipmozoConfigured()) {
      return buildShipmozoFallbackTracking(cleanedCode, context);
    }

    try {
      const res = await fetch(
        `${SHIPMOZO_BASE_URL}/track-order?awb_number=${encodeURIComponent(cleanedCode)}`,
        {
          method: "GET",
          headers: getShipmozoHeaders(),
          cache: "no-store",
        }
      );

      if (!res.ok) {
        return buildShipmozoFallbackTracking(cleanedCode, context);
      }

      const data = (await res.json()) as {
        data?: {
          current_status?: string;
          expected_delivery_date?: string;
          courier_name?: string;
          tracking_url?: string;
          scan_detail?: Array<{
            date?: string;
            status?: string;
            location?: string;
            instructions?: string;
          }>;
        };
      };

      const currentStatus = normalizeExternalShipmentStatus(
        data.data?.current_status ?? context?.status
      );

      const events: TrackingEvent[] = (data.data?.scan_detail ?? []).map(
        (scan) => ({
          timestamp: scan.date ?? new Date().toISOString(),
          status: scan.status ?? "Transit Update",
          location: scan.location ?? "Transit Hub",
          description: scan.instructions ?? scan.status ?? "Parcel scanned",
        })
      );

      const fallbackEvents =
        events.length > 0
          ? events
          : buildShipmozoFallbackTracking(cleanedCode, {
              ...context,
              status: currentStatus,
            }).events;

      const trackingUrl =
        (data.data?.tracking_url
          ? sanitizeSafeUrl(data.data.tracking_url, { allowRelative: false })
          : null) ??
        `https://app.shipmozo.com/track-order?awb=${encodeURIComponent(cleanedCode)}`;

      return {
        provider: this.provider,
        awbCode: cleanedCode,
        courierName:
          data.data?.courier_name ??
          context?.courierName ??
          "Shipmozo Aggregator Express",
        currentStatus,
        statusLabel: getShipmentStatusLabel(currentStatus),
        estimatedDelivery:
          data.data?.expected_delivery_date ??
          context?.estimatedDelivery ??
          addDaysIsoDate(3),
        trackingUrl,
        events: fallbackEvents,
        demoMode: false,
      };
    } catch {
      return buildShipmozoFallbackTracking(cleanedCode, context);
    }
  }
}
