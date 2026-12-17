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

const DELHIVERY_BASE_URL = "https://track.delhivery.com";

function getDelhiveryToken(): string {
  return process.env.DELHIVERY_API_TOKEN?.trim() || "";
}

export class DelhiveryAdapter implements CourierAdapter {
  readonly provider = "delhivery" as const;

  async createShipment(
    input: CreateShipmentInput
  ): Promise<CreateShipmentResult> {
    const token = getDelhiveryToken();
    const suffix = deterministicCodeSuffix(input.orderNumber, 8);
    const fallbackAwb = `DLV${suffix}`;

    if (!token) {
      return {
        provider: this.provider,
        shipmentId: `DLV-SHP-${suffix}`,
        awbCode: fallbackAwb,
        courierName: "Delhivery Priority Air",
        trackingUrl: `https://www.delhivery.com/track/package/${fallbackAwb}`,
        shippingCostInr: 360,
        status: "manifested",
        estimatedDelivery: addDaysIsoDate(4),
        demoMode: true,
      };
    }

    const shipmentBody = {
      shipments: [
        {
          name: input.customerName,
          add: [input.shippingAddress.line1, input.shippingAddress.line2]
            .filter(Boolean)
            .join(", "),
          pin: input.shippingAddress.pincode,
          city: input.shippingAddress.city,
          state: input.shippingAddress.state,
          country: input.shippingAddress.country || "India",
          phone: input.customerPhone,
          order: input.orderNumber,
          payment_mode: input.paymentMode === "cod" ? "COD" : "Prepaid",
          products_desc: input.items
            .map((i) => `${i.title} (${i.quantity})`)
            .join(", "),
          total_amount: input.totalInr,
          quantity: String(
            input.items.reduce((sum, item) => sum + item.quantity, 0)
          ),
          weight: String(Math.round((input.weightKg ?? 1.2) * 1000)),
        },
      ],
      pickup_location: {
        name: process.env.DELHIVERY_PICKUP_LOCATION?.trim() || "JIV Atelier Mumbai",
      },
    };

    const formData = new URLSearchParams({
      format: "json",
      data: JSON.stringify(shipmentBody),
    });

    const res = await fetch(`${DELHIVERY_BASE_URL}/api/cmu/create.json`, {
      method: "POST",
      headers: {
        Authorization: `Token ${token}`,
        "Content-Type": "application/x-www-form-urlencoded",
      },
      body: formData.toString(),
      cache: "no-store",
    });

    if (!res.ok) {
      const errorText = await res.text().catch(() => "");
      throw new Error(
        `Delhivery shipment creation failed (${res.status}): ${errorText}`
      );
    }

    const data = (await res.json()) as {
      packages?: Array<{ waybill?: string; refnum?: string }>;
    };
    const awbCode = data.packages?.[0]?.waybill?.trim() || fallbackAwb;

    return {
      provider: this.provider,
      shipmentId: data.packages?.[0]?.refnum || `DLV-${suffix}`,
      awbCode,
      courierName: "Delhivery Priority Air",
      trackingUrl: `https://www.delhivery.com/track/package/${awbCode}`,
      shippingCostInr: 360,
      status: "manifested",
      estimatedDelivery: addDaysIsoDate(4),
      demoMode: false,
    };
  }

  async getTracking(
    awbCode: string,
    context?: TrackingContext
  ): Promise<TrackingResult> {
    const cleanAwb = awbCode.trim();
    const trackingUrl = `https://www.delhivery.com/track/package/${encodeURIComponent(cleanAwb)}`;
    const token = getDelhiveryToken();

    if (!token) {
      return buildDemoTrackingResult({
        provider: this.provider,
        awbCode: cleanAwb,
        defaultCourierName: "Delhivery Priority Air",
        trackingUrl,
        context,
      });
    }

    const res = await fetch(
      `${DELHIVERY_BASE_URL}/api/v1/packages/json/?waybill=${encodeURIComponent(
        cleanAwb
      )}`,
      {
        method: "GET",
        headers: { Authorization: `Token ${token}` },
        cache: "no-store",
      }
    );

    if (!res.ok) {
      return buildDemoTrackingResult({
        provider: this.provider,
        awbCode: cleanAwb,
        defaultCourierName: "Delhivery Priority Air",
        trackingUrl,
        context,
      });
    }

    const data = (await res.json()) as {
      ShipmentData?: Array<{
        Shipment?: {
          Status?: { Status?: string; StatusLocation?: string };
          ExpectedDeliveryDate?: string;
          Scans?: Array<{
            ScanDetail?: {
              ScanDateTime?: string;
              Scan?: string;
              ScannedLocation?: string;
              Instructions?: string;
            };
          }>;
        };
      }>;
    };

    const shipment = data.ShipmentData?.[0]?.Shipment;
    if (!shipment) {
      return buildDemoTrackingResult({
        provider: this.provider,
        awbCode: cleanAwb,
        defaultCourierName: "Delhivery Priority Air",
        trackingUrl,
        context,
      });
    }

    const currentStatus = normalizeExternalShipmentStatus(
      shipment.Status?.Status ?? context?.status
    );
    const events: TrackingEvent[] = (shipment.Scans ?? [])
      .map((entry) => entry.ScanDetail)
      .filter((detail): detail is NonNullable<typeof detail> => Boolean(detail))
      .map((detail) => ({
        timestamp: detail.ScanDateTime || new Date().toISOString(),
        status: detail.Scan || "In Transit",
        location: detail.ScannedLocation || "Delhivery Hub",
        description: detail.Instructions || detail.Scan || "Parcel scanned",
      }))
      .reverse();

    return {
      provider: this.provider,
      awbCode: cleanAwb,
      courierName: context?.courierName || "Delhivery Priority Air",
      currentStatus,
      statusLabel: getShipmentStatusLabel(currentStatus),
      estimatedDelivery:
        shipment.ExpectedDeliveryDate?.slice(0, 10) ||
        context?.estimatedDelivery ||
        null,
      trackingUrl,
      events,
      demoMode: false,
    };
  }
}
