import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { normalizeOrderRecord } from "@/lib/admin/analytics";
import {
  getDemoStoreMutable,
  getSiteSettings,
  recordAdminActivity,
} from "@/lib/data/store";
import { ensureOrderInvoiceRecord } from "@/lib/invoicing/order-invoice";
import { isValidProductOrCollectionId, isValidUuid } from "@/lib/security/sanitize";
import {
  AdminOrderPatchSchema,
  formatZodError,
} from "@/lib/security/validation";
import {
  addDaysIsoDate,
  deterministicCodeSuffix,
  getCourierAdapter,
  type CourierProviderName,
  type CreateShipmentResult,
} from "@/lib/shipping";
import { resolvePartnerTrackingUrl } from "@/lib/shipping/partner-links";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/supabase/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type {
  AccountingLedgerEntry,
  Order,
  OrderStatus,
  Shipment,
  StoreConfig,
} from "@/types/database";

type RequestedCourierProvider =
  | "shiprocket"
  | "shipmozo"
  | "delhivery"
  | "bluedart"
  | "manual";

interface DispatchProviderMapping {
  adapterProvider: CourierProviderName;
  dbProvider: Shipment["provider"];
  courierLabelOverride?: string;
}

const DISPATCH_PROVIDER_MAP: Record<
  RequestedCourierProvider,
  DispatchProviderMapping
> = {
  shiprocket: {
    adapterProvider: "shiprocket",
    dbProvider: "shiprocket",
  },
  delhivery: {
    adapterProvider: "delhivery",
    dbProvider: "delhivery",
  },
  bluedart: {
    adapterProvider: "bluedart",
    dbProvider: "bluedart",
  },
  shipmozo: {
    adapterProvider: "shipmozo",
    dbProvider: "shipmozo",
    courierLabelOverride: "Shipmozo Aggregator Express",
  },
  manual: {
    adapterProvider: "shiprocket",
    dbProvider: "manual",
    courierLabelOverride: "Atelier Manual Dispatch",
  },
};

const NON_DISPATCHABLE_STATUSES: ReadonlySet<OrderStatus> = new Set([
  "pending",
  "cancelled",
  "refunded",
  "delivered",
]);

const ALLOWED_ORDER_STATUS_TRANSITIONS: Record<
  OrderStatus,
  ReadonlySet<OrderStatus>
> = {
  pending: new Set(["pending", "paid", "confirmed", "packed", "cancelled"]),
  paid: new Set([
    "paid",
    "confirmed",
    "packed",
    "shipped",
    "cancelled",
    "refunded",
  ]),
  confirmed: new Set([
    "confirmed",
    "packed",
    "shipped",
    "cancelled",
    "refunded",
  ]),
  packed: new Set(["packed", "shipped", "delivered", "cancelled", "refunded"]),
  shipped: new Set(["shipped", "delivered", "cancelled", "refunded"]),
  delivered: new Set(["delivered", "refunded"]),
  cancelled: new Set(["cancelled", "refunded"]),
  refunded: new Set(["refunded"]),
};

function canTransitionOrderStatus(from: OrderStatus, to: OrderStatus): boolean {
  const allowed = ALLOWED_ORDER_STATUS_TRANSITIONS[from];
  return Boolean(allowed?.has(to));
}

async function createOrderDispatchShipment(params: {
  order: Order;
  requestedProvider: RequestedCourierProvider;
  manualAwbCode?: string;
  manualCourierName?: string;
  couriersConfig: StoreConfig["couriers"] | null;
}): Promise<
  | {
      ok: true;
      dbProvider: Shipment["provider"];
      shipmentId: string;
      awbCode: string;
      courierName: string;
      trackingUrl: string;
      shippingCostInr: number;
      status: Shipment["status"];
      estimatedDelivery: string | null;
    }
  | { ok: false; error: string }
> {
  const { order, requestedProvider, manualAwbCode, manualCourierName, couriersConfig } = params;
  const mapping = DISPATCH_PROVIDER_MAP[requestedProvider];

  if (requestedProvider === "manual") {
    const suffix = deterministicCodeSuffix(order.order_number, 7);
    const awbCode = manualAwbCode?.trim().toUpperCase() || `JIVMAN${suffix}`;
    const courierName =
      manualCourierName?.trim() || mapping.courierLabelOverride || "Atelier Manual Dispatch";
    const trackingUrl = resolvePartnerTrackingUrl({
      provider: couriersConfig?.primary_provider ?? "shipmozo",
      couriersConfig,
      awbCode,
      orderNumber: order.order_number,
    });
    return {
      ok: true,
      dbProvider: "manual",
      shipmentId: `MAN-${suffix}`,
      awbCode,
      courierName,
      trackingUrl,
      shippingCostInr: 0,
      status: "manifested",
      estimatedDelivery: addDaysIsoDate(4),
    };
  }

  const addr = order.shipping_address ?? {
    full_name: order.customer_name || "Patron",
    email: order.customer_email || "",
    phone: order.customer_phone || "",
    line1: "India",
    city: "Mumbai",
    state: "Maharashtra",
    pincode: "400001",
    country: "India",
  };
  const items = Array.isArray(order.items) ? order.items : [];

  try {
    const adapter = getCourierAdapter(mapping.adapterProvider);
    const result: CreateShipmentResult = await adapter.createShipment({
      orderId: order.id,
      orderNumber: order.order_number,
      customerName: order.customer_name || addr.full_name || "Patron",
      customerEmail: order.customer_email || addr.email || "",
      customerPhone: order.customer_phone || addr.phone || "",
      shippingAddress: {
        ...addr,
        full_name: addr.full_name || order.customer_name || "Patron",
        email: addr.email || order.customer_email || "",
        phone: addr.phone || order.customer_phone || "",
        line1: addr.line1 || "India",
        city: addr.city || "Mumbai",
        state: addr.state || "Maharashtra",
        pincode: addr.pincode || "400001",
        country: addr.country || "India",
      },
      items:
        items.length > 0
          ? items.map((item) => ({
              title: item.title,
              sku: item.sku,
              quantity: item.quantity,
              unitPriceInr: item.unit_price_inr,
            }))
          : [
              {
                title: `JIV FASHION Saree Order ${order.order_number}`,
                sku: order.order_number,
                quantity: 1,
                unitPriceInr: order.total_inr,
              },
            ],
      totalInr: order.total_inr,
      paymentMode: order.payment_status === "captured" ? "prepaid" : "cod",
    });

    const courierName = mapping.courierLabelOverride ?? result.courierName;
    const trackingUrl = resolvePartnerTrackingUrl({
      provider: mapping.dbProvider,
      couriersConfig,
      awbCode: result.awbCode,
      orderNumber: order.order_number,
      existingTrackingUrl: result.trackingUrl,
    });

    return {
      ok: true,
      dbProvider: mapping.dbProvider,
      shipmentId: result.shipmentId,
      awbCode: result.awbCode,
      courierName,
      trackingUrl,
      shippingCostInr: result.shippingCostInr,
      status: result.status,
      estimatedDelivery: result.estimatedDelivery,
    };
  } catch (err) {
    console.error(`[admin/orders/id] ${requestedProvider} dispatch failed:`, err);
    return {
      ok: false,
      error:
        err instanceof Error && err.message.trim()
          ? err.message
          : `Courier dispatch via ${requestedProvider.toUpperCase()} failed.`,
    };
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRole(["admin", "merchandiser"]);
    const actorEmail = session.email ?? "admin@jivfashion.in";
    const { id } = await context.params;

    if (!isValidProductOrCollectionId(id)) {
      return NextResponse.json(
        { error: "Invalid order identifier." },
        { status: 400 }
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload." },
        { status: 400 }
      );
    }

    const parsed = AdminOrderPatchSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: formatZodError(parsed.error) },
        { status: 400 }
      );
    }

    const body = parsed.data;
    const nowIso = new Date().toISOString();

    if (body.action === "dispatch") {
      const settings = await getSiteSettings().catch(() => null);
      const couriersConfig = settings?.store_config?.couriers ?? null;
      const requestedProvider: RequestedCourierProvider =
        body.provider ?? couriersConfig?.primary_provider ?? "shipmozo";

      if (isSupabaseConfigured()) {
        const admin = createSupabaseAdminClient();
        if (!admin) {
          return NextResponse.json(
            { error: "Storage service is not configured." },
            { status: 500 }
          );
        }

        const { data: orderData, error: fetchError } = await admin
          .from("orders")
          .select("*, items:order_items(*), shipment:shipments(*)")
          .eq("id", id)
          .maybeSingle();

        if (fetchError) {
          console.error("[admin/orders/id] Fetch order error:", fetchError);
          return NextResponse.json(
            { error: "Failed to load order." },
            { status: 500 }
          );
        }
        if (!orderData) {
          return NextResponse.json(
            { error: "Order not found." },
            { status: 404 }
          );
        }

        const order = normalizeOrderRecord(orderData as unknown as Order);

        if (
          NON_DISPATCHABLE_STATUSES.has(order.order_status) ||
          order.cod_confirmation_status === "cancelled"
        ) {
          return NextResponse.json(
            {
              error: `Cannot dispatch order with status "${order.order_status}".`,
            },
            { status: 400 }
          );
        }

        const dispatchRes = await createOrderDispatchShipment({
          order,
          requestedProvider,
          manualAwbCode: body.awb_code,
          manualCourierName: body.courier_name,
          couriersConfig,
        });

        if (!dispatchRes.ok) {
          return NextResponse.json(
            { error: dispatchRes.error },
            { status: 502 }
          );
        }

        const shipmentPayload = {
          order_id: order.id,
          provider: dispatchRes.dbProvider,
          shipment_id: dispatchRes.shipmentId,
          awb_code: dispatchRes.awbCode,
          courier_name: dispatchRes.courierName,
          tracking_url: dispatchRes.trackingUrl,
          shipping_cost_inr: dispatchRes.shippingCostInr,
          status: dispatchRes.status,
          estimated_delivery: dispatchRes.estimatedDelivery,
          updated_at: nowIso,
        };

        const { data: upsertedShip, error: shipErr } = await admin
          .from("shipments")
          .upsert(shipmentPayload, { onConflict: "order_id" })
          .select("*")
          .single();

        if (shipErr || !upsertedShip) {
          console.error("[admin/orders/id] Shipment upsert error:", shipErr);
          return NextResponse.json(
            { error: shipErr?.message || "Failed to persist shipment record." },
            { status: 500 }
          );
        }
        const savedShipment = upsertedShip as Shipment;

        const { error: orderErr } = await admin
          .from("orders")
          .update({ order_status: "shipped", updated_at: nowIso })
          .eq("id", order.id);

        if (orderErr) {
          console.error("[admin/orders/id] Order dispatch status error:", orderErr);
          return NextResponse.json(
            { error: "Failed to update order dispatch status." },
            { status: 500 }
          );
        }

        const { data: existingCourierLedger, error: ledgerLookupErr } =
          await admin
            .from("accounting_ledger")
            .select("id")
            .eq("order_id", order.id)
            .eq("entry_type", "courier_expense")
            .limit(1);

        if (ledgerLookupErr) {
          console.error(
            "[admin/orders/id] Ledger lookup error:",
            ledgerLookupErr
          );
        }

        let ledgerEntry: AccountingLedgerEntry | null = null;
        if (
          dispatchRes.shippingCostInr > 0 &&
          (!existingCourierLedger || existingCourierLedger.length === 0)
        ) {
          const { data: insertedLedger, error: ledgerInsErr } = await admin
            .from("accounting_ledger")
            .insert({
              entry_date: nowIso.slice(0, 10),
              order_id: order.id,
              order_number: order.order_number,
              entry_type: "courier_expense",
              category: "Courier & Insured Shipping",
              description: `${dispatchRes.courierName} AWB ${dispatchRes.awbCode} — ${order.order_number}`,
              credit_inr: 0,
              debit_inr: dispatchRes.shippingCostInr,
              gst_component_inr: Math.round(
                (dispatchRes.shippingCostInr * 18) / 118
              ),
              payment_mode: "bank_transfer",
              reconciled: false,
            })
            .select("*")
            .maybeSingle();

          if (ledgerInsErr) {
            console.error(
              "[admin/orders/id] Courier ledger insert error:",
              ledgerInsErr
            );
          }
          ledgerEntry = (insertedLedger as AccountingLedgerEntry | null) ?? null;
        }

        const updatedOrder: Order = {
          ...order,
          order_status: "shipped",
          shipment: savedShipment,
          updated_at: nowIso,
        };

        await ensureOrderInvoiceRecord({
          order: updatedOrder,
          triggerStatus: "shipped",
          adminClient: admin,
        });

        await recordAdminActivity({
          actor_email: actorEmail,
          action: "dispatched_order",
          section: "Orders & Dispatch",
          detail: `Dispatched ${order.order_number} via ${dispatchRes.courierName} (AWB ${dispatchRes.awbCode}).`,
        });

        return NextResponse.json({
          order: updatedOrder,
          shipment: savedShipment,
          ledgerEntry,
        });
      }

      // Demo Store mode
      const demoStore = getDemoStoreMutable();
      const order = demoStore.orders.find((o) => o.id === id);
      if (!order) {
        return NextResponse.json(
          { error: "Order not found." },
          { status: 404 }
        );
      }

      if (
        NON_DISPATCHABLE_STATUSES.has(order.order_status) ||
        order.cod_confirmation_status === "cancelled"
      ) {
        return NextResponse.json(
          {
            error: `Cannot dispatch order with status "${order.order_status}".`,
          },
          { status: 400 }
        );
      }

      const dispatchRes = await createOrderDispatchShipment({
        order,
        requestedProvider,
        manualAwbCode: body.awb_code,
        manualCourierName: body.courier_name,
        couriersConfig,
      });

      if (!dispatchRes.ok) {
        return NextResponse.json(
          { error: dispatchRes.error },
          { status: 502 }
        );
      }

      const savedShipment: Shipment = {
        id: order.shipment?.id ?? `shp-${randomUUID().slice(0, 8)}`,
        order_id: order.id,
        provider: dispatchRes.dbProvider,
        shipment_id: dispatchRes.shipmentId,
        awb_code: dispatchRes.awbCode,
        courier_name: dispatchRes.courierName,
        tracking_url: dispatchRes.trackingUrl,
        shipping_cost_inr: dispatchRes.shippingCostInr,
        status: dispatchRes.status,
        estimated_delivery: dispatchRes.estimatedDelivery,
        updated_at: nowIso,
      };

      order.shipment = savedShipment;
      order.order_status = "shipped";
      order.updated_at = nowIso;

      const hasCourierLedger = demoStore.ledger.some(
        (entry) =>
          entry.order_id === order.id && entry.entry_type === "courier_expense"
      );

      let ledgerEntry: AccountingLedgerEntry | null = null;
      if (dispatchRes.shippingCostInr > 0 && !hasCourierLedger) {
        ledgerEntry = {
          id: `led-${randomUUID().slice(0, 8)}`,
          entry_date: nowIso.slice(0, 10),
          order_id: order.id,
          order_number: order.order_number,
          entry_type: "courier_expense",
          category: "Courier & Insured Shipping",
          description: `${dispatchRes.courierName} AWB ${dispatchRes.awbCode} — ${order.order_number}`,
          credit_inr: 0,
          debit_inr: dispatchRes.shippingCostInr,
          gst_component_inr: Math.round(
            (dispatchRes.shippingCostInr * 18) / 118
          ),
          payment_mode: "bank_transfer",
          reconciled: false,
          created_at: nowIso,
        };
        demoStore.ledger.unshift(ledgerEntry);
      }

      await ensureOrderInvoiceRecord({
        order,
        triggerStatus: "shipped",
      });

      await recordAdminActivity({
        actor_email: actorEmail,
        action: "dispatched_order",
        section: "Orders & Dispatch",
        detail: `Dispatched ${order.order_number} via ${dispatchRes.courierName} (AWB ${dispatchRes.awbCode}).`,
      });

      return NextResponse.json({
        order,
        shipment: savedShipment,
        ledgerEntry,
      });
    }

    // COD Confirmation Status update
    if (body.cod_confirmation_status !== undefined) {
      const typedCodStatus = body.cod_confirmation_status;
      const explicitOrderStatus = body.order_status ?? null;

      if (isSupabaseConfigured()) {
        const admin = createSupabaseAdminClient();
        if (!admin) {
          return NextResponse.json(
            { error: "Storage service is not configured." },
            { status: 500 }
          );
        }

        const { data: existingOrder, error: fetchErr } = await admin
          .from("orders")
          .select("id, order_number, order_status")
          .eq("id", id)
          .maybeSingle();

        if (fetchErr) {
          console.error("[admin/orders/id] COD fetch error:", fetchErr);
          return NextResponse.json(
            { error: "Failed to load order." },
            { status: 500 }
          );
        }
        if (!existingOrder) {
          return NextResponse.json(
            { error: "Order not found." },
            { status: 404 }
          );
        }

        const currentStatus = existingOrder.order_status as OrderStatus;
        if (
          currentStatus === "delivered" ||
          currentStatus === "refunded" ||
          (currentStatus === "cancelled" && typedCodStatus === "confirmed")
        ) {
          return NextResponse.json(
            {
              error: `Cannot mark COD "${typedCodStatus}" for order with status "${currentStatus}".`,
            },
            { status: 400 }
          );
        }

        const nextOrderStatus: OrderStatus =
          explicitOrderStatus ??
          (typedCodStatus === "cancelled"
            ? "cancelled"
            : currentStatus === "pending"
              ? "confirmed"
              : currentStatus);

        if (!canTransitionOrderStatus(currentStatus, nextOrderStatus)) {
          return NextResponse.json(
            {
              error: `Invalid order status transition from "${currentStatus}" to "${nextOrderStatus}".`,
            },
            { status: 400 }
          );
        }

        const { data: updated, error: updErr } = await admin
          .from("orders")
          .update({
            cod_confirmation_status: typedCodStatus,
            order_status: nextOrderStatus,
            updated_at: nowIso,
          })
          .eq("id", id)
          .select("*, items:order_items(*), shipment:shipments(*)")
          .single();

        if (updErr || !updated) {
          console.error("[admin/orders/id] COD update error:", updErr);
          return NextResponse.json(
            { error: "Failed to update COD order." },
            { status: 500 }
          );
        }

        const normalizedCodOrder = normalizeOrderRecord(
          updated as unknown as Order
        );
        await ensureOrderInvoiceRecord({
          order: normalizedCodOrder,
          triggerStatus: nextOrderStatus,
          adminClient: admin,
        });

        await recordAdminActivity({
          actor_email: actorEmail,
          action: `cod_${typedCodStatus}`,
          section: "Orders & COD Safety",
          detail: `Marked COD order ${existingOrder.order_number} as ${typedCodStatus} (status: ${nextOrderStatus}).`,
        });

        return NextResponse.json({
          order: normalizedCodOrder,
        });
      }

      const demoStore = getDemoStoreMutable();
      const order = demoStore.orders.find((o) => o.id === id);
      if (!order) {
        return NextResponse.json(
          { error: "Order not found." },
          { status: 404 }
        );
      }

      if (
        order.order_status === "delivered" ||
        order.order_status === "refunded" ||
        (order.order_status === "cancelled" && typedCodStatus === "confirmed")
      ) {
        return NextResponse.json(
          {
            error: `Cannot mark COD "${typedCodStatus}" for order with status "${order.order_status}".`,
          },
          { status: 400 }
        );
      }

      const nextOrderStatus: OrderStatus =
        explicitOrderStatus ??
        (typedCodStatus === "cancelled"
          ? "cancelled"
          : order.order_status === "pending"
            ? "confirmed"
            : order.order_status);

      if (!canTransitionOrderStatus(order.order_status, nextOrderStatus)) {
        return NextResponse.json(
          {
            error: `Invalid order status transition from "${order.order_status}" to "${nextOrderStatus}".`,
          },
          { status: 400 }
        );
      }

      order.cod_confirmation_status = typedCodStatus;
      order.order_status = nextOrderStatus;
      order.updated_at = nowIso;

      await ensureOrderInvoiceRecord({
        order,
        triggerStatus: nextOrderStatus,
      });

      await recordAdminActivity({
        actor_email: actorEmail,
        action: `cod_${typedCodStatus}`,
        section: "Orders & COD Safety",
        detail: `Marked COD order ${order.order_number} as ${typedCodStatus} (status: ${nextOrderStatus}).`,
      });

      return NextResponse.json({ order });
    }

    // Standard order_status update
    const nextStatus = body.order_status;
    if (!nextStatus) {
      return NextResponse.json(
        {
          error:
            "Valid order_status, cod_confirmation_status, or action='dispatch' is required.",
        },
        { status: 400 }
      );
    }

    if (isSupabaseConfigured()) {
      const admin = createSupabaseAdminClient();
      if (!admin) {
        return NextResponse.json(
          { error: "Storage service is not configured." },
          { status: 500 }
        );
      }

      const { data: existingOrder, error: fetchErr } = await admin
        .from("orders")
        .select("id, order_number, order_status")
        .eq("id", id)
        .maybeSingle();

      if (fetchErr) {
        console.error("[admin/orders/id] Fetch status error:", fetchErr);
        return NextResponse.json(
          { error: "Failed to load order." },
          { status: 500 }
        );
      }
      if (!existingOrder) {
        return NextResponse.json(
          { error: "Order not found." },
          { status: 404 }
        );
      }

      const currentStatus = existingOrder.order_status as OrderStatus;
      if (!canTransitionOrderStatus(currentStatus, nextStatus)) {
        return NextResponse.json(
          {
            error: `Invalid order status transition from "${currentStatus}" to "${nextStatus}".`,
          },
          { status: 400 }
        );
      }

      const { data: updated, error: updErr } = await admin
        .from("orders")
        .update({ order_status: nextStatus, updated_at: nowIso })
        .eq("id", id)
        .select("*, items:order_items(*), shipment:shipments(*)")
        .maybeSingle();

      if (updErr) {
        console.error("[admin/orders/id] Status update error:", updErr);
        return NextResponse.json(
          { error: "Failed to update order status." },
          { status: 500 }
        );
      }
      if (!updated) {
        return NextResponse.json(
          { error: "Order not found." },
          { status: 404 }
        );
      }

      if (nextStatus === "delivered") {
        const { error: shipErr } = await admin
          .from("shipments")
          .update({ status: "delivered", updated_at: nowIso })
          .eq("order_id", id);
        if (shipErr) {
          console.error(
            "[admin/orders/id] Shipment delivered sync error:",
            shipErr
          );
        }
      }

      const normalized = normalizeOrderRecord(updated as unknown as Order);
      await ensureOrderInvoiceRecord({
        order: normalized,
        triggerStatus: nextStatus,
        adminClient: admin,
      });
      await recordAdminActivity({
        actor_email: actorEmail,
        action: "updated_order_status",
        section: "Orders & Fulfillment",
        detail: `Updated ${normalized.order_number} status to "${nextStatus}".`,
      });

      return NextResponse.json({ order: normalized });
    }

    const demoStore = getDemoStoreMutable();
    const order = demoStore.orders.find((o) => o.id === id);
    if (!order) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    if (!canTransitionOrderStatus(order.order_status, nextStatus)) {
      return NextResponse.json(
        {
          error: `Invalid order status transition from "${order.order_status}" to "${nextStatus}".`,
        },
        { status: 400 }
      );
    }

    order.order_status = nextStatus;
    order.updated_at = nowIso;
    if (nextStatus === "delivered" && order.shipment) {
      order.shipment.status = "delivered";
      order.shipment.updated_at = nowIso;
    }

    await ensureOrderInvoiceRecord({
      order,
      triggerStatus: nextStatus,
    });

    await recordAdminActivity({
      actor_email: actorEmail,
      action: "updated_order_status",
      section: "Orders & Fulfillment",
      detail: `Updated ${order.order_number} status to "${nextStatus}".`,
    });

    return NextResponse.json({ order });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED_STAFF_ACCESS") {
      return NextResponse.json(
        { error: "Unauthorized staff access." },
        { status: 401 }
      );
    }
    if (err instanceof Error && err.message === "FORBIDDEN_ROLE") {
      return NextResponse.json(
        { error: "Forbidden: insufficient role permissions." },
        { status: 403 }
      );
    }
    console.error("[admin/orders/id] Unexpected error:", err);
    return NextResponse.json(
      { error: "Failed to update order." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireRole(["admin", "accountant"]);
    const { id } = await context.params;

    if (!isValidProductOrCollectionId(id)) {
      return NextResponse.json(
        { error: "Invalid order identifier." },
        { status: 400 }
      );
    }

    if (!isSupabaseConfigured()) {
      const store = getDemoStoreMutable();
      const idx = store.orders.findIndex((o) => o.id === id);
      if (idx === -1) {
        return NextResponse.json({ error: "Order not found." }, { status: 404 });
      }
      const [removed] = store.orders.splice(idx, 1);
      store.ledger = store.ledger.filter((entry) => entry.order_id !== id);
      store.returnRequests = store.returnRequests.filter(
        (req) => req.order_id !== id
      );
      await recordAdminActivity({
        actor_email: session.email ?? "admin",
        action: "order_deleted",
        section: "orders",
        detail: `Deleted order ${removed.order_number} (${removed.customer_name}).`,
      });
      return NextResponse.json({ deleted: true, id });
    }

    if (!isValidUuid(id)) {
      return NextResponse.json(
        { error: "Invalid order UUID." },
        { status: 400 }
      );
    }

    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json(
        { error: "Supabase admin client is not configured." },
        { status: 500 }
      );
    }

    const { data: existing, error: fetchError } = await admin
      .from("orders")
      .select("id, order_number, customer_name")
      .eq("id", id)
      .maybeSingle();

    if (fetchError) {
      return NextResponse.json(
        { error: fetchError.message || "Failed to look up order." },
        { status: 500 }
      );
    }
    if (!existing) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    await admin.from("accounting_ledger").delete().eq("order_id", id);
    await admin.from("return_requests").delete().eq("order_id", id);
    await admin.from("shipments").delete().eq("order_id", id);
    await admin.from("order_items").delete().eq("order_id", id);

    const { error: deleteError } = await admin
      .from("orders")
      .delete()
      .eq("id", id);

    if (deleteError) {
      return NextResponse.json(
        { error: deleteError.message || "Failed to delete order." },
        { status: 500 }
      );
    }

    await recordAdminActivity({
      actor_email: session.email ?? "admin",
      action: "order_deleted",
      section: "orders",
      detail: `Deleted order ${existing.order_number} (${existing.customer_name}).`,
    });

    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED_STAFF_ACCESS") {
      return NextResponse.json(
        { error: "Unauthorized staff access." },
        { status: 401 }
      );
    }
    if (err instanceof Error && err.message === "FORBIDDEN_ROLE") {
      return NextResponse.json(
        { error: "Forbidden: insufficient role permissions." },
        { status: 403 }
      );
    }
    console.error("[admin/orders/id] Delete error:", err);
    return NextResponse.json(
      { error: "Failed to delete order." },
      { status: 500 }
    );
  }
}
