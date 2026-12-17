import type { Shipment, ShippingAddress } from "@/types/database";

export type CourierProviderName =
  | "shiprocket"
  | "shipmozo"
  | "delhivery"
  | "bluedart";

export type ShipmentStatus = Shipment["status"];

export interface TrackingEvent {
  timestamp: string;
  status: string;
  location: string;
  description: string;
}

export interface TrackingContext {
  status?: ShipmentStatus;
  estimatedDelivery?: string | null;
  courierName?: string | null;
  destinationCity?: string | null;
}

export interface TrackingResult {
  provider: CourierProviderName;
  awbCode: string;
  courierName: string;
  currentStatus: ShipmentStatus;
  statusLabel: string;
  estimatedDelivery: string | null;
  trackingUrl: string;
  events: TrackingEvent[];
  demoMode: boolean;
}

export interface CreateShipmentItemInput {
  title: string;
  sku: string;
  quantity: number;
  unitPriceInr: number;
}

export interface CreateShipmentInput {
  orderId: string;
  orderNumber: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: ShippingAddress;
  items: CreateShipmentItemInput[];
  totalInr: number;
  paymentMode?: "prepaid" | "cod";
  weightKg?: number;
}

export interface CreateShipmentResult {
  provider: CourierProviderName;
  shipmentId: string;
  awbCode: string;
  courierName: string;
  trackingUrl: string;
  shippingCostInr: number;
  status: ShipmentStatus;
  estimatedDelivery: string | null;
  demoMode: boolean;
}

export interface CourierAdapter {
  readonly provider: CourierProviderName;
  createShipment(input: CreateShipmentInput): Promise<CreateShipmentResult>;
  getTracking(
    awbCode: string,
    context?: TrackingContext
  ): Promise<TrackingResult>;
}

const STATUS_LABELS: Record<ShipmentStatus, string> = {
  label_pending: "Label Pending",
  manifested: "Manifested at Atelier",
  in_transit: "In Transit",
  out_for_delivery: "Out for Delivery",
  delivered: "Delivered",
  rto: "Return to Origin",
};

export function getShipmentStatusLabel(status: ShipmentStatus): string {
  return STATUS_LABELS[status] ?? "In Transit";
}

export function normalizeExternalShipmentStatus(
  rawStatus?: string | null
): ShipmentStatus {
  const s = (rawStatus ?? "").trim().toLowerCase();
  if (!s) return "in_transit";
  if (s.includes("deliver") && !s.includes("out for")) return "delivered";
  if (s.includes("out for delivery") || s.includes("out_for_delivery") || s === "ofd") {
    return "out_for_delivery";
  }
  if (s.includes("rto") || s.includes("return")) return "rto";
  if (
    s.includes("manifest") ||
    s.includes("pickup") ||
    s.includes("booked") ||
    s.includes("ready")
  ) {
    return "manifested";
  }
  if (s.includes("label") || s.includes("pending") || s.includes("new")) {
    return "label_pending";
  }
  return "in_transit";
}

export function addDaysIsoDate(daysFromNow: number): string {
  const date = new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000);
  return date.toISOString().slice(0, 10);
}

export function deterministicCodeSuffix(seed: string, length = 7): string {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const positive = Math.abs(hash >>> 0).toString();
  return positive.padStart(length, "7").slice(0, length);
}

export function buildDemoTrackingResult(params: {
  provider: CourierProviderName;
  awbCode: string;
  defaultCourierName: string;
  trackingUrl: string;
  context?: TrackingContext;
}): TrackingResult {
  const { provider, awbCode, defaultCourierName, trackingUrl, context } = params;
  const normalizedAwb = awbCode.trim().toUpperCase();

  let status: ShipmentStatus = context?.status ?? "in_transit";
  let destinationCity = context?.destinationCity?.trim() || "New Delhi";
  let estimatedDelivery = context?.estimatedDelivery ?? addDaysIsoDate(3);

  // Align known seed AWBs so seed orders show crisp, domain-authentic timelines
  if (normalizedAwb === "BLUEDART7749201") {
    status = context?.status ?? "in_transit";
    destinationCity = context?.destinationCity?.trim() || "New Delhi";
    estimatedDelivery = context?.estimatedDelivery ?? "2026-12-08";
  } else if (normalizedAwb === "DLV44501928") {
    status = context?.status ?? "delivered";
    destinationCity = context?.destinationCity?.trim() || "Mumbai";
    estimatedDelivery = context?.estimatedDelivery ?? "2026-11-30";
  }

  const courierName = context?.courierName?.trim() || defaultCourierName;
  const baseTime = Date.now() - 48 * 60 * 60 * 1000;
  const isoAtOffset = (hours: number) =>
    new Date(baseTime + hours * 60 * 60 * 1000).toISOString();

  const events: TrackingEvent[] = [
    {
      timestamp: isoAtOffset(0),
      status: "Manifested",
      location: "JIV Atelier, Kala Ghoda, Mumbai",
      description:
        "Handloom silk parcel sealed in cedar-muslin keepsake wrap with Silk Mark tag and insured air manifest.",
    },
  ];

  if (
    status === "in_transit" ||
    status === "out_for_delivery" ||
    status === "delivered"
  ) {
    events.push(
      {
        timestamp: isoAtOffset(8),
        status: "Picked Up",
        location: "Mumbai Chhatrapati Shivaji Air Cargo Hub",
        description: `Collected by ${courierName} priority insured desk.`,
      },
      {
        timestamp: isoAtOffset(24),
        status: "In Transit",
        location: `${destinationCity} Regional Air Hub`,
        description: `Parcel cleared security screening and arrived at ${destinationCity} destination hub.`,
      }
    );
  }

  if (status === "out_for_delivery" || status === "delivered") {
    events.push({
      timestamp: isoAtOffset(38),
      status: "Out for Delivery",
      location: `${destinationCity} Priority Dispatch Centre`,
      description:
        "Assigned to senior insured courier executive for signature-verified delivery.",
    });
  }

  if (status === "delivered") {
    events.push({
      timestamp: isoAtOffset(44),
      status: "Delivered",
      location: destinationCity,
      description:
        "Delivered and signed for by recipient. Thank you for draping with JIV FASHION.",
    });
  }

  if (status === "rto") {
    events.push({
      timestamp: isoAtOffset(36),
      status: "Return to Origin",
      location: `${destinationCity} Hub`,
      description:
        "Parcel scheduled for insured return transit to JIV Mumbai Atelier.",
    });
  }

  return {
    provider,
    awbCode,
    courierName,
    currentStatus: status,
    statusLabel: getShipmentStatusLabel(status),
    estimatedDelivery,
    trackingUrl,
    events: events.reverse(),
    demoMode: true,
  };
}
