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

const BLUEDART_BASE_URL = "https://apigateway.bluedart.com/in/transportation";

function isBlueDartConfigured(): boolean {
  return Boolean(
    process.env.BLUEDART_API_KEY?.trim() &&
      process.env.BLUEDART_LOGIN_ID?.trim() &&
      process.env.BLUEDART_LICENSE_KEY?.trim()
  );
}

export class BlueDartAdapter implements CourierAdapter {
  readonly provider = "bluedart" as const;

  async createShipment(
    input: CreateShipmentInput
  ): Promise<CreateShipmentResult> {
    const suffix = deterministicCodeSuffix(input.orderNumber, 7);
    const fallbackAwb = `BLUEDART${suffix}`;

    if (!isBlueDartConfigured()) {
      return {
        provider: this.provider,
        shipmentId: `BD-${suffix}`,
        awbCode: fallbackAwb,
        courierName: "BlueDart Air Express (Insured)",
        trackingUrl: `https://www.bluedart.com/tracking?trackFor=0&trackNo=${fallbackAwb}`,
        shippingCostInr: 420,
        status: "manifested",
        estimatedDelivery: addDaysIsoDate(3),
        demoMode: true,
      };
    }

    const res = await fetch(`${BLUEDART_BASE_URL}/waybill/v1/GenerateWayBill`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: process.env.BLUEDART_API_KEY!.trim(),
      },
      body: JSON.stringify({
        Request: {
          Consignee: {
            ConsigneeName: input.customerName,
            ConsigneeAddress1: input.shippingAddress.line1,
            ConsigneeAddress2: input.shippingAddress.line2 ?? "",
            ConsigneePincode: input.shippingAddress.pincode,
            ConsigneeMobile: input.customerPhone,
            ConsigneeEmailID: input.customerEmail,
          },
          Services: {
            ProductCode: "A",
            ProductType: 2,
            PieceCount: "1",
            ActualWeight: String(input.weightKg ?? 1.2),
            DeclaredValue: input.totalInr,
            CreditReferenceNo: input.orderNumber,
          },
        },
        Profile: {
          Api_type: "S",
          LicenceKey: process.env.BLUEDART_LICENSE_KEY!.trim(),
          LoginID: process.env.BLUEDART_LOGIN_ID!.trim(),
        },
      }),
      cache: "no-store",
    });

    if (!res.ok) {
      const errorText = await res.text().catch(() => "");
      throw new Error(
        `BlueDart waybill creation failed (${res.status}): ${errorText}`
      );
    }

    const data = (await res.json()) as {
      GenerateWayBillResult?: { AWBNo?: string; TokenNumber?: string };
    };
    const awbCode = data.GenerateWayBillResult?.AWBNo?.trim() || fallbackAwb;

    return {
      provider: this.provider,
      shipmentId: data.GenerateWayBillResult?.TokenNumber || `BD-${suffix}`,
      awbCode,
      courierName: "BlueDart Air Express (Insured)",
      trackingUrl: `https://www.bluedart.com/tracking?trackFor=0&trackNo=${awbCode}`,
      shippingCostInr: 420,
      status: "manifested",
      estimatedDelivery: addDaysIsoDate(3),
      demoMode: false,
    };
  }

  async getTracking(
    awbCode: string,
    context?: TrackingContext
  ): Promise<TrackingResult> {
    const cleanAwb = awbCode.trim();
    const trackingUrl = `https://www.bluedart.com/tracking?trackFor=0&trackNo=${encodeURIComponent(
      cleanAwb
    )}`;

    if (!isBlueDartConfigured()) {
      return buildDemoTrackingResult({
        provider: this.provider,
        awbCode: cleanAwb,
        defaultCourierName: "BlueDart Air Express (Insured)",
        trackingUrl,
        context,
      });
    }

    const query = new URLSearchParams({
      handler: "tnt",
      action: "custawbquery",
      loginid: process.env.BLUEDART_LOGIN_ID!.trim(),
      lickey: process.env.BLUEDART_LICENSE_KEY!.trim(),
      awb: "awb",
      numbers: cleanAwb,
      format: "json",
      scan: "1",
    });

    const res = await fetch(
      `${BLUEDART_BASE_URL}/tracking/v1/shipment?${query.toString()}`,
      {
        method: "GET",
        headers: { apikey: process.env.BLUEDART_API_KEY!.trim() },
        cache: "no-store",
      }
    );

    if (!res.ok) {
      return buildDemoTrackingResult({
        provider: this.provider,
        awbCode: cleanAwb,
        defaultCourierName: "BlueDart Air Express (Insured)",
        trackingUrl,
        context,
      });
    }

    const data = (await res.json()) as {
      ShipmentData?: {
        Shipment?: Array<{
          Status?: string;
          ExpectedDeliveryDate?: string;
          Scans?: {
            ScanDetail?: Array<{
              ScanDate?: string;
              ScanTime?: string;
              Scan?: string;
              ScannedLocation?: string;
            }>;
          };
        }>;
      };
    };

    const shipment = data.ShipmentData?.Shipment?.[0];
    if (!shipment) {
      return buildDemoTrackingResult({
        provider: this.provider,
        awbCode: cleanAwb,
        defaultCourierName: "BlueDart Air Express (Insured)",
        trackingUrl,
        context,
      });
    }

    const currentStatus = normalizeExternalShipmentStatus(
      shipment.Status ?? context?.status
    );
    const events: TrackingEvent[] = (shipment.Scans?.ScanDetail ?? []).map(
      (scan) => ({
        timestamp:
          [scan.ScanDate, scan.ScanTime].filter(Boolean).join(" ") ||
          new Date().toISOString(),
        status: scan.Scan || "In Transit",
        location: scan.ScannedLocation || "BlueDart Hub",
        description: scan.Scan || "BlueDart transit scan",
      })
    );

    return {
      provider: this.provider,
      awbCode: cleanAwb,
      courierName: context?.courierName || "BlueDart Air Express (Insured)",
      currentStatus,
      statusLabel: getShipmentStatusLabel(currentStatus),
      estimatedDelivery:
        shipment.ExpectedDeliveryDate || context?.estimatedDelivery || null,
      trackingUrl,
      events,
      demoMode: false,
    };
  }
}
