"use client";

import { useMemo, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  MessageCircle,
  Package,
  Plus,
  Printer,
  Repeat,
  RotateCcw,
  Search,
  Trash2,
  Truck,
  X,
  XCircle,
} from "lucide-react";
import type { AdminDashboardPayload } from "@/lib/admin/analytics";
import {
  matchesAdminDateRange,
  type AdminDateRangePreset,
} from "@/lib/admin/date-filters";
import { AdminDateFilterBar } from "@/components/admin/AdminDateFilterBar";
import { PrintableOrderBillModal } from "@/components/invoicing/PrintableOrderBillModal";
import { PrintableShippingLabelModal } from "@/components/shipping/PrintableShippingLabelModal";
import { orderToPrintableBill } from "@/lib/invoicing/order-bill";
import type {
  ExchangeReturnPolicy,
  ManualInvoice,
  ManualInvoiceItem,
  Order,
  OrderStatus,
  ReturnExchangeRequest,
} from "@/types/database";
import { formatINR } from "@/lib/utils";
import { AdminToggle } from "@/components/admin/AdminToggle";
import { Card } from "@/components/ui/card";
import { safeClientHref } from "@/lib/security/client-url";

type DispatchCourier =
  | "shiprocket"
  | "shipmozo"
  | "delhivery"
  | "bluedart"
  | "manual";

const ORDER_STATUS_OPTIONS: readonly OrderStatus[] = [
  "pending",
  "paid",
  "confirmed",
  "packed",
  "shipped",
  "delivered",
  "cancelled",
  "refunded",
];

const RETURN_STATUS_OPTIONS: readonly ReturnExchangeRequest["status"][] = [
  "requested",
  "approved",
  "pickup_scheduled",
  "completed",
  "rejected",
];

function extractWhatsAppDigits(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length > 10 && digits.startsWith("91")) return digits;
  return digits;
}

/* -------------------------------------------------------------------------- */
/* 1. AdminOrdersSection                                                       */
/* -------------------------------------------------------------------------- */

export interface AdminOrdersSectionProps {
  data: AdminDashboardPayload;
  onRefresh: () => Promise<void>;
}

export function AdminOrdersSection({
  data,
  onRefresh,
}: AdminOrdersSectionProps) {
  const [statusFilter, setStatusFilter] = useState<"all" | "cod" | OrderStatus>(
    "all"
  );
  const [paymentFilter, setPaymentFilter] = useState<
    "all" | "upi_prepaid" | "razorpay" | "cod"
  >("all");
  const [dateRange, setDateRange] = useState<AdminDateRangePreset>("all");
  const [orderQuery, setOrderQuery] = useState("");
  const [selectedCourier, setSelectedCourier] = useState<
    Record<string, DispatchCourier>
  >({});
  const [manualAwbByOrder, setManualAwbByOrder] = useState<
    Record<string, string>
  >({});
  const [manualCourierByOrder, setManualCourierByOrder] = useState<
    Record<string, string>
  >({});
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [deletingOrderId, setDeletingOrderId] = useState<string | null>(null);
  const [billOrder, setBillOrder] = useState<Order | null>(null);
  const [awbLabelOrder, setAwbLabelOrder] = useState<Order | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const rawConfiguredPrimary =
    data.settings.store_config?.couriers?.primary_provider;
  const configuredPrimaryCourier: DispatchCourier =
    rawConfiguredPrimary === "shiprocket" ||
    rawConfiguredPrimary === "shipmozo" ||
    rawConfiguredPrimary === "delhivery" ||
    rawConfiguredPrimary === "bluedart"
      ? rawConfiguredPrimary
      : "shipmozo";

  const filteredOrders = useMemo(() => {
    const q = orderQuery.trim().toLowerCase();
    return data.orders.filter((order) => {
      if (!matchesAdminDateRange(order.created_at, dateRange)) {
        return false;
      }
      if (paymentFilter !== "all" && order.payment_method !== paymentFilter) {
        return false;
      }
      if (statusFilter === "cod") {
        if (order.payment_method !== "cod") return false;
      } else if (
        statusFilter !== "all" &&
        order.order_status !== statusFilter
      ) {
        return false;
      }
      if (!q) return true;
      return (
        order.order_number.toLowerCase().includes(q) ||
        order.customer_name.toLowerCase().includes(q) ||
        order.customer_email.toLowerCase().includes(q) ||
        order.customer_phone.toLowerCase().includes(q) ||
        (order.shipping_address?.city ?? "").toLowerCase().includes(q) ||
        (order.shipment?.awb_code ?? "").toLowerCase().includes(q)
      );
    });
  }, [data.orders, dateRange, paymentFilter, statusFilter, orderQuery]);

  const orderSummaryStats = useMemo(() => {
    let activeRevenue = 0;
    let readyToDispatch = 0;
    let pendingCodInr = 0;
    let pendingCodCount = 0;

    for (const order of filteredOrders) {
      if (
        order.order_status !== "cancelled" &&
        order.order_status !== "refunded"
      ) {
        activeRevenue += Number(order.total_inr ?? 0);
        if (
          !order.shipment?.awb_code &&
          order.order_status !== "delivered"
        ) {
          readyToDispatch += 1;
        }
        if (
          order.payment_method === "cod" &&
          order.payment_status !== "captured"
        ) {
          pendingCodInr += Number(order.total_inr ?? 0);
          pendingCodCount += 1;
        }
      }
    }

    return {
      activeRevenue,
      readyToDispatch,
      pendingCodInr,
      pendingCodCount,
    };
  }, [filteredOrders]);

  function handleExportOrdersCsv() {
    const header = [
      "Order #",
      "Date (IST)",
      "Customer",
      "Phone",
      "Email",
      "City",
      "State",
      "Pincode",
      "Payment Method",
      "Payment Status",
      "Order Status",
      "Total INR",
      "AWB Code",
      "Courier",
    ];
    const escapeCell = (val: unknown) => {
      const str = String(val ?? "");
      return `"${str.replace(/"/g, '""')}"`;
    };
    const rows = filteredOrders.map((ord) => [
      ord.order_number,
      new Date(ord.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
      ord.customer_name,
      ord.customer_phone,
      ord.customer_email,
      ord.shipping_address?.city ?? "",
      ord.shipping_address?.state ?? "",
      ord.shipping_address?.pincode ?? "",
      ord.payment_method,
      ord.payment_status,
      ord.order_status,
      ord.total_inr,
      ord.shipment?.awb_code ?? "",
      ord.shipment?.courier_name ?? ord.shipment?.provider ?? "",
    ]);
    const csv = [header, ...rows]
      .map((line) => line.map(escapeCell).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `jiv-orders-${dateRange}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleDeleteOrder(order: Order) {
    if (
      !window.confirm(
        `Delete order ${order.order_number} (${order.customer_name})? This also removes its linked shipment and ledger entries.`
      )
    ) {
      return;
    }
    setDeletingOrderId(order.id);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/orders/${order.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Failed to delete order");
      }
      setFeedback(`Deleted order ${order.order_number}.`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete order");
    } finally {
      setDeletingOrderId(null);
    }
  }

  async function handleOrderStatusChange(
    orderId: string,
    order_status: OrderStatus
  ) {
    setBusyOrderId(orderId);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order_status }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Failed to update order status");
      }
      setFeedback(`Order status updated to ${order_status}.`);
      await onRefresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Order status update failed"
      );
    } finally {
      setBusyOrderId(null);
    }
  }

  async function handleCodConfirmation(
    orderId: string,
    decision: "confirmed" | "cancelled"
  ) {
    setBusyOrderId(orderId);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          cod_confirmation_status: decision,
          order_status: decision === "confirmed" ? "confirmed" : "cancelled",
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Failed to update COD confirmation");
      }
      setFeedback(
        decision === "confirmed"
          ? "COD order confirmed via WhatsApp verification."
          : "COD order marked cancelled."
      );
      await onRefresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "COD confirmation update failed"
      );
    } finally {
      setBusyOrderId(null);
    }
  }

  async function handleDispatchOrder(orderId: string) {
    const provider: DispatchCourier =
      selectedCourier[orderId] ?? configuredPrimaryCourier;
    const manualAwb = (manualAwbByOrder[orderId] ?? "").trim();
    const manualCourier = (manualCourierByOrder[orderId] ?? "").trim();
    setBusyOrderId(orderId);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "dispatch",
          provider,
          ...(provider === "manual" && manualAwb
            ? { awb_code: manualAwb }
            : {}),
          ...(provider === "manual" && manualCourier
            ? { courier_name: manualCourier }
            : {}),
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Failed to generate AWB & dispatch");
      }
      setFeedback(
        `AWB manifested via ${provider.toUpperCase()} and courier expense posted to ledger.`
      );
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Courier dispatch failed");
    } finally {
      setBusyOrderId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-semibold tracking-[0.22em] text-[#874E2B] uppercase">
          Fulfilment, COD Verification &amp; Dispatch
        </p>
        <h2 className="mt-1 font-serif text-2xl font-medium text-[#2D2020] sm:text-3xl">
          Orders &amp; Courier Manifest
        </h2>
      </div>

      <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 border-b border-[#E7DED2] pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center bg-[#461D28] text-[#F8EDDA]">
              <Package className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[10px] font-semibold tracking-[0.2em] text-[#874E2B] uppercase">
                Order Desk &amp; Insured AWB Manifest
              </p>
              <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                Client Orders ({filteredOrders.length})
              </h3>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[220px] flex-1 sm:flex-initial">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#695B53]"
                aria-hidden="true"
              />
              <input
                type="search"
                maxLength={120}
                value={orderQuery}
                onChange={(e) => setOrderQuery(e.target.value)}
                placeholder="Order #, client, phone, AWB..."
                aria-label="Search orders"
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] pr-3 pl-9 text-xs text-[#2D2020] placeholder:text-[#695B53] focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(
                  e.target.value as "all" | "cod" | OrderStatus
                )
              }
              aria-label="Filter orders by status"
              className="min-h-10 border border-[#E7DED2] bg-[#FCF9F3] px-3 text-xs font-medium text-[#2D2020] uppercase focus:border-[#461D28] focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="cod">COD Only</option>
              {ORDER_STATUS_OPTIONS.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>

            <select
              value={paymentFilter}
              onChange={(e) =>
                setPaymentFilter(
                  e.target.value as "all" | "upi_prepaid" | "razorpay" | "cod"
                )
              }
              aria-label="Filter orders by payment method"
              className="min-h-10 border border-[#E7DED2] bg-[#FCF9F3] px-3 text-xs font-medium text-[#2D2020] uppercase focus:border-[#461D28] focus:outline-none"
            >
              <option value="all">All Payments</option>
              <option value="upi_prepaid">Direct UPI</option>
              <option value="razorpay">Razorpay Online</option>
              <option value="cod">Cash on Delivery</option>
            </select>

            <button
              type="button"
              onClick={handleExportOrdersCsv}
              className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 border border-[#461D28] bg-[#FCF9F3] px-3 text-xs font-semibold text-[#461D28] uppercase hover:bg-[#F3EADD]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Date Filter Bar & Live Filtered Summary Strip */}
        <div className="mt-4 space-y-3">
          <AdminDateFilterBar
            value={dateRange}
            onChange={setDateRange}
            totalCount={data.orders.length}
            filteredCount={filteredOrders.length}
            itemLabel="orders"
          />

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="border border-[#E7DED2] bg-[#FCF9F3] px-3.5 py-2.5">
              <span className="text-[10px] font-bold tracking-[0.14em] text-[#695B53] uppercase">
                Matching Orders
              </span>
              <p className="mt-0.5 font-serif text-xl font-bold text-[#2D2020] tabular-nums">
                {filteredOrders.length}
              </p>
            </div>
            <div className="border border-[#E7DED2] bg-[#FCF9F3] px-3.5 py-2.5">
              <span className="text-[10px] font-bold tracking-[0.14em] text-[#461D28] uppercase">
                Active Revenue (Period)
              </span>
              <p className="mt-0.5 font-serif text-xl font-bold text-[#461D28] tabular-nums">
                {formatINR(orderSummaryStats.activeRevenue)}
              </p>
            </div>
            <div className="border border-[#E7DED2] bg-[#FCF9F3] px-3.5 py-2.5">
              <span className="text-[10px] font-bold tracking-[0.14em] text-[#874E2B] uppercase">
                Needs Dispatch / AWB
              </span>
              <p className="mt-0.5 font-serif text-xl font-bold text-[#874E2B] tabular-nums">
                {orderSummaryStats.readyToDispatch}
              </p>
            </div>
            <div className="border border-[#E7DED2] bg-[#FCF9F3] px-3.5 py-2.5">
              <span className="text-[10px] font-bold tracking-[0.14em] text-[#695B53] uppercase">
                Pending COD ({orderSummaryStats.pendingCodCount})
              </span>
              <p className="mt-0.5 font-serif text-xl font-bold text-[#31121B] tabular-nums">
                {formatINR(orderSummaryStats.pendingCodInr)}
              </p>
            </div>
          </div>
        </div>

        {feedback ? (
          <div className="mt-4 border border-[#461D28]/30 bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#461D28]">
            {feedback}
          </div>
        ) : null}
        {error ? (
          <div className="mt-4 border border-[#8C4A30] bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#31121B]">
            {error}
          </div>
        ) : null}

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[1040px] border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-[#E7DED2] text-[10px] font-semibold tracking-[0.18em] text-[#695B53] uppercase">
                <th className="py-3 pr-3">Order &amp; Payment</th>
                <th className="py-3 pr-3">Client &amp; Destination</th>
                <th className="py-3 pr-3">Sarees</th>
                <th className="py-3 pr-3 text-right">Total &amp; GST</th>
                <th className="py-3 pr-3">COD WhatsApp Verification</th>
                <th className="py-3 pr-3">Status</th>
                <th className="py-3">Courier &amp; AWB Dispatch</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7DED2]/70">
              {filteredOrders.map((order) => {
                const rawProvider = order.shipment?.provider;
                const defaultCourier: DispatchCourier =
                  rawProvider === "shipmozo" ||
                  rawProvider === "delhivery" ||
                  rawProvider === "bluedart" ||
                  rawProvider === "shiprocket" ||
                  rawProvider === "manual"
                    ? rawProvider
                    : configuredPrimaryCourier;
                const courierValue =
                  selectedCourier[order.id] ?? defaultCourier;
                const isBusy = busyOrderId === order.id;
                const isCod = order.payment_method === "cod";
                const waDigits = extractWhatsAppDigits(order.customer_phone);
                const waText = encodeURIComponent(
                  `Namaste ${order.customer_name}, this is JIV FASHION Atelier confirming your Cash on Delivery order ${order.order_number} (${formatINR(order.total_inr)}). Please reply YES to dispatch.`
                );

                return (
                  <tr key={order.id} className="align-top hover:bg-[#FCF9F3]">
                    <td className="py-3.5 pr-3 whitespace-nowrap">
                      <p className="font-mono text-xs font-bold text-[#461D28]">
                        {order.order_number}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#695B53]">
                        {order.created_at.slice(0, 10)}
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1">
                        <span
                          className={`inline-flex px-2 py-0.5 text-[10px] font-bold uppercase ${
                            order.payment_status === "captured"
                              ? "bg-[#F3EADD] text-[#461D28]"
                              : "border border-[#874E2B]/40 bg-[#FCF9F3] text-[#874E2B]"
                          }`}
                        >
                          {order.payment_status}
                        </span>
                        <span className="border border-[#E7DED2] bg-white px-2 py-0.5 text-[10px] font-semibold text-[#2D2020] uppercase">
                          {isCod
                            ? "COD"
                            : order.payment_method === "upi_prepaid"
                              ? "UPI"
                              : "Razorpay"}
                        </span>
                      </div>
                    </td>

                    <td className="py-3.5 pr-3">
                      <p className="font-semibold text-[#2D2020]">
                        {order.customer_name}
                      </p>
                      <p className="text-xs text-[#695B53]">
                        {order.customer_phone}
                      </p>
                      {order.customer_email ? (
                        <p className="text-[11px] text-[#695B53]">
                          {order.customer_email}
                        </p>
                      ) : null}
                      {order.shipping_address?.line1 ? (
                        <p className="mt-0.5 max-w-[200px] truncate text-[11px] text-[#52433D]">
                          {order.shipping_address.line1}
                        </p>
                      ) : null}
                      <p className="text-[11px] text-[#695B53]">
                        {order.shipping_address.city},{" "}
                        {order.shipping_address.state}
                        {order.shipping_address.pincode
                          ? ` - ${order.shipping_address.pincode}`
                          : ""}
                      </p>
                      {order.razorpay_payment_id ? (
                        <p className="mt-0.5 font-mono text-[10px] text-[#874E2B]">
                          Ref: {order.razorpay_payment_id}
                        </p>
                      ) : null}
                    </td>

                    <td className="py-3.5 pr-3">
                      <ul className="space-y-1 text-xs text-[#2D2020]">
                        {order.items.map((item) => (
                          <li key={item.id}>
                            <span className="font-medium">{item.title}</span>{" "}
                            <span className="text-[#695B53]">
                              ({item.color_name} × {item.quantity})
                            </span>
                          </li>
                        ))}
                      </ul>
                    </td>

                    <td className="py-3.5 pr-3 text-right whitespace-nowrap tabular-nums">
                      <p className="font-serif text-base font-semibold text-[#31121B]">
                        {formatINR(order.total_inr)}
                      </p>
                      <p className="text-[11px] text-[#695B53]">
                        GST{" "}
                        {formatINR(
                          order.cgst_inr + order.sgst_inr + order.igst_inr
                        )}
                      </p>
                      <button
                        type="button"
                        onClick={() => setBillOrder(order)}
                        className="mt-2 inline-flex min-h-8 cursor-pointer items-center gap-1 border border-[#E7DED2] bg-white px-2.5 py-1 text-[10px] font-bold tracking-[0.1em] text-[#461D28] uppercase hover:border-[#461D28] hover:bg-[#F3EADD]"
                      >
                        <Printer className="h-3 w-3" aria-hidden="true" />
                        <span>Print Bill</span>
                      </button>
                    </td>

                    <td className="py-3.5 pr-3">
                      {isCod ? (
                        <div className="space-y-2">
                          <span
                            className={`inline-flex px-2 py-0.5 text-[10px] font-bold uppercase ${
                              order.cod_confirmation_status === "confirmed"
                                ? "bg-[#461D28] text-[#F8EDDA]"
                                : order.cod_confirmation_status === "cancelled"
                                  ? "bg-[#31121B] text-[#F8EDDA]"
                                  : "border border-[#874E2B]/50 bg-[#F3EADD] text-[#874E2B]"
                            }`}
                          >
                            COD:{" "}
                            {order.cod_confirmation_status ?? "pending"}
                          </span>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                void handleCodConfirmation(
                                  order.id,
                                  "confirmed"
                                );
                              }}
                              className="inline-flex min-h-10 items-center gap-1 border border-[#461D28] bg-[#461D28] px-2.5 text-[11px] font-bold tracking-[0.08em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B] disabled:opacity-50"
                            >
                              <CheckCircle2
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>Confirm</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                void handleCodConfirmation(
                                  order.id,
                                  "cancelled"
                                );
                              }}
                              className="inline-flex min-h-10 items-center gap-1 border border-[#8C4A30] bg-white px-2.5 text-[11px] font-bold tracking-[0.08em] text-[#8C4A30] uppercase transition-colors hover:bg-[#F3EADD] disabled:opacity-50"
                            >
                              <XCircle
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>Cancel</span>
                            </button>
                            {waDigits ? (
                              <a
                                href={`https://wa.me/${waDigits}?text=${waText}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                aria-label={`Message ${order.customer_name} on WhatsApp`}
                                className="inline-flex min-h-10 items-center gap-1 border border-[#E7DED2] bg-[#FCF9F3] px-2.5 text-[11px] font-semibold text-[#461D28] hover:border-[#461D28]"
                              >
                                <MessageCircle
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                <span>Ask</span>
                              </a>
                            ) : null}
                          </div>
                        </div>
                      ) : (
                        <span className="text-xs text-[#695B53]">
                          Prepaid verified
                        </span>
                      )}
                    </td>

                    <td className="py-3.5 pr-3 whitespace-nowrap">
                      <select
                        value={order.order_status}
                        disabled={isBusy}
                        onChange={(e) => {
                          void handleOrderStatusChange(
                            order.id,
                            e.target.value as OrderStatus
                          );
                        }}
                        aria-label={`Order status for ${order.order_number}`}
                        className="min-h-10 border border-[#E7DED2] bg-white px-2.5 text-xs font-semibold text-[#2D2020] uppercase focus:border-[#461D28] focus:outline-none disabled:opacity-50"
                      >
                        {ORDER_STATUS_OPTIONS.map((status) => (
                          <option key={status} value={status}>
                            {status}
                          </option>
                        ))}
                      </select>
                    </td>

                    <td className="py-3.5 whitespace-nowrap">
                      <div className="space-y-2">
                        {order.shipment?.awb_code ? (
                          <div className="space-y-1.5 border border-[#E7DED2] bg-[#FCF9F3] p-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[10px] font-bold tracking-[0.14em] text-[#874E2B] uppercase">
                                {order.shipment.courier_name ??
                                  order.shipment.provider}
                              </span>
                              <span className="bg-[#461D28] px-2 py-0.5 font-mono text-[11px] font-bold text-[#F8EDDA]">
                                {order.shipment.awb_code}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-3 text-[11px]">
                              {safeClientHref(order.shipment.tracking_url, "") ? (
                                <a
                                  href={safeClientHref(
                                    order.shipment.tracking_url,
                                    ""
                                  )}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 font-semibold text-[#461D28] underline underline-offset-2 hover:text-[#874E2B]"
                                >
                                  <span>Courier Link</span>
                                  <ExternalLink
                                    className="h-3 w-3"
                                    aria-hidden="true"
                                  />
                                </a>
                              ) : null}
                              <Link
                                href={`/track-order?awb=${encodeURIComponent(
                                  order.shipment.awb_code
                                )}`}
                                className="font-semibold text-[#874E2B] underline underline-offset-2 hover:text-[#461D28]"
                              >
                                Live Tracker
                              </Link>
                              <button
                                type="button"
                                onClick={() => setAwbLabelOrder(order)}
                                className="inline-flex cursor-pointer items-center gap-1 font-semibold text-[#461D28] underline underline-offset-2 hover:text-[#874E2B]"
                              >
                                <Printer className="h-3 w-3" aria-hidden="true" />
                                <span>Print AWB Label</span>
                              </button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              value={courierValue}
                              disabled={isBusy}
                              onChange={(e) =>
                                setSelectedCourier((prev) => ({
                                  ...prev,
                                  [order.id]: e.target.value as DispatchCourier,
                                }))
                              }
                              aria-label={`Select courier for ${order.order_number}`}
                              className="min-h-10 border border-[#E7DED2] bg-white px-2.5 text-xs font-semibold text-[#2D2020] uppercase focus:border-[#461D28] focus:outline-none"
                            >
                              <option value="shipmozo">Shipmozo</option>
                              <option value="shiprocket">Shiprocket</option>
                              <option value="delhivery">Delhivery</option>
                              <option value="bluedart">BlueDart</option>
                              <option value="manual">Manual / Custom AWB</option>
                            </select>
                            {courierValue === "manual" ? (
                              <div className="flex flex-wrap gap-1.5 w-full">
                                <input
                                  type="text"
                                  maxLength={64}
                                  value={manualAwbByOrder[order.id] ?? ""}
                                  onChange={(e) =>
                                    setManualAwbByOrder((prev) => ({
                                      ...prev,
                                      [order.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="AWB # (optional)"
                                  aria-label={`Manual AWB for ${order.order_number}`}
                                  className="min-h-9 w-36 border border-[#E7DED2] bg-white px-2.5 font-mono text-xs text-[#2D2020] uppercase focus:border-[#461D28] focus:outline-none"
                                />
                                <input
                                  type="text"
                                  maxLength={80}
                                  value={manualCourierByOrder[order.id] ?? ""}
                                  onChange={(e) =>
                                    setManualCourierByOrder((prev) => ({
                                      ...prev,
                                      [order.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="Courier name"
                                  aria-label={`Manual courier name for ${order.order_number}`}
                                  className="min-h-9 w-36 border border-[#E7DED2] bg-white px-2.5 text-xs text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                                />
                              </div>
                            ) : null}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                void handleDispatchOrder(order.id);
                              }}
                              className="inline-flex min-h-10 items-center gap-1.5 border border-[#31121B] bg-[#461D28] px-3 py-2 text-[11px] font-bold tracking-[0.12em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B] disabled:opacity-50"
                            >
                              <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>
                                {isBusy
                                  ? "Manifesting..."
                                  : "Generate AWB & Dispatch"}
                              </span>
                            </button>
                          </div>
                        )}

                        <div className="flex justify-end">
                          <button
                            type="button"
                            disabled={deletingOrderId === order.id}
                            onClick={() => void handleDeleteOrder(order)}
                            className="inline-flex min-h-8 cursor-pointer items-center gap-1 border border-red-200 bg-red-50 px-2.5 py-1 text-[10px] font-bold tracking-[0.1em] text-red-700 uppercase hover:bg-red-100 disabled:opacity-50"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                            <span>
                              {deletingOrderId === order.id
                                ? "Deleting..."
                                : "Delete Order"}
                            </span>
                          </button>
                        </div>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredOrders.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-8 text-center text-sm text-[#695B53]"
                  >
                    No orders match your search or filter.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>

      <PrintableOrderBillModal
        bill={billOrder ? orderToPrintableBill(billOrder) : null}
        onClose={() => setBillOrder(null)}
        documentLabel="Company & Customer GST Bill"
      />
      <PrintableShippingLabelModal
        order={awbLabelOrder}
        onClose={() => setAwbLabelOrder(null)}
      />
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. AdminInvoicesQuotationsSection                                           */
/* -------------------------------------------------------------------------- */

export interface AdminInvoicesQuotationsSectionProps {
  data: AdminDashboardPayload;
  onRefresh: () => Promise<void>;
}

const INDIAN_STATES = [
  "Maharashtra",
  "Delhi",
  "Karnataka",
  "Tamil Nadu",
  "Telangana",
  "Gujarat",
  "Uttar Pradesh",
  "West Bengal",
  "Rajasthan",
  "Kerala",
];

function computeInvoiceSummary(
  items: ManualInvoiceItem[],
  discountInr: number
) {
  const subtotal = items.reduce(
    (sum, item) =>
      sum + Math.max(1, item.qty) * Math.max(0, item.unit_price_inr),
    0
  );
  const discount = Math.min(subtotal, Math.max(0, discountInr));
  const netTotal = Math.max(0, subtotal - discount);

  // Tax-inclusive GST extraction per line proportional to discount
  const discountRatio = subtotal > 0 ? netTotal / subtotal : 1;
  let gstTotal = 0;
  for (const item of items) {
    const lineGross =
      Math.max(1, item.qty) * Math.max(0, item.unit_price_inr) * discountRatio;
    const rate = Math.max(0, item.gst_rate_percent || 5);
    const lineGst = lineGross - lineGross / (1 + rate / 100);
    gstTotal += lineGst;
  }

  return {
    subtotalInr: Math.round(subtotal),
    discountInr: Math.round(discount),
    gstTotalInr: Math.round(gstTotal),
    totalInr: Math.round(netTotal),
  };
}

export function AdminInvoicesQuotationsSection({
  data,
  onRefresh,
}: AdminInvoicesQuotationsSectionProps) {
  const [docType, setDocType] = useState<"invoice" | "quotation">("invoice");
  const [status, setStatus] = useState<"draft" | "sent" | "paid">("sent");
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [shippingState, setShippingState] = useState("Maharashtra");
  const [discountInr, setDiscountInr] = useState("0");
  const [notes, setNotes] = useState(
    "Tax-inclusive GST invoice issued by JIV FASHION Handloom Atelier."
  );

  const defaultCatalogItem = data.products[0];
  const defaultVariant = defaultCatalogItem?.variants[0];

  const [items, setItems] = useState<ManualInvoiceItem[]>(() => [
    {
      title: defaultCatalogItem
        ? `${defaultCatalogItem.title}${
            defaultVariant ? ` (${defaultVariant.color_name})` : ""
          }`
        : "Maharani Kadhua Banarasi Katan",
      sku: defaultVariant?.sku ?? "JIV-BNR-001",
      qty: 1,
      unit_price_inr:
        defaultVariant?.price_inr ??
        defaultCatalogItem?.base_price_inr ??
        68500,
      gst_rate_percent: defaultCatalogItem?.gst_rate_percent ?? 5,
    },
  ]);

  const [selectedCatalogKey, setSelectedCatalogKey] = useState<string>("");
  const [saving, setSaving] = useState(false);
  const [deletingInvoiceId, setDeletingInvoiceId] = useState<string | null>(
    null
  );
  const [invoiceDateRange, setInvoiceDateRange] =
    useState<AdminDateRangePreset>("all");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewInvoice, setPreviewInvoice] = useState<ManualInvoice | null>(
    null
  );

  const filteredInvoices = useMemo(() => {
    return data.invoices.filter((inv) =>
      matchesAdminDateRange(inv.created_at, invoiceDateRange)
    );
  }, [data.invoices, invoiceDateRange]);

  async function handleDeleteInvoice(inv: ManualInvoice) {
    if (
      !window.confirm(
        `Delete ${inv.doc_type} ${inv.invoice_number} (${inv.customer_name})?`
      )
    ) {
      return;
    }
    setDeletingInvoiceId(inv.id);
    setFeedback(null);
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/invoices?id=${encodeURIComponent(inv.id)}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Failed to delete invoice");
      }
      setFeedback(`Deleted ${inv.doc_type} ${inv.invoice_number}.`);
      await onRefresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete invoice");
    } finally {
      setDeletingInvoiceId(null);
    }
  }

  const catalogOptions = useMemo(() => {
    const list: {
      key: string;
      label: string;
      title: string;
      sku: string;
      price: number;
      gstRate: number;
    }[] = [];
    for (const product of data.products) {
      for (const variant of product.variants) {
        list.push({
          key: `${product.id}::${variant.id}`,
          label: `${product.title} — ${variant.color_name} (${variant.sku}) · ${formatINR(variant.price_inr)}`,
          title: `${product.title} (${variant.color_name})`,
          sku: variant.sku,
          price: variant.price_inr,
          gstRate: product.gst_rate_percent ?? 5,
        });
      }
    }
    return list;
  }, [data.products]);

  const summary = useMemo(
    () => computeInvoiceSummary(items, Number(discountInr || 0)),
    [items, discountInr]
  );

  function handleAddFromCatalog() {
    if (!selectedCatalogKey) return;
    const match = catalogOptions.find((o) => o.key === selectedCatalogKey);
    if (!match) return;
    setItems((prev) => [
      ...prev,
      {
        title: match.title,
        sku: match.sku,
        qty: 1,
        unit_price_inr: match.price,
        gst_rate_percent: match.gstRate,
      },
    ]);
    setSelectedCatalogKey("");
  }

  function handleAddCustomRow() {
    setItems((prev) => [
      ...prev,
      {
        title: "Custom Tailoring / Trousseau Service",
        sku: "JIV-CUSTOM",
        qty: 1,
        unit_price_inr: 1500,
        gst_rate_percent: 5,
      },
    ]);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setFeedback(null);
    setError(null);

    try {
      if (!customerName.trim() || !customerPhone.trim()) {
        throw new Error("Customer name and phone number are required.");
      }
      const cleanItems = items
        .map((item) => ({
          title: item.title.trim(),
          sku: item.sku.trim() || "JIV-CUSTOM",
          qty: Math.max(1, Number(item.qty) || 1),
          unit_price_inr: Math.max(0, Number(item.unit_price_inr) || 0),
          gst_rate_percent: Math.max(0, Number(item.gst_rate_percent) || 5),
        }))
        .filter((item) => item.title.length > 0);

      if (cleanItems.length === 0) {
        throw new Error("Add at least one line item.");
      }

      const res = await fetch("/api/admin/invoices", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          doc_type: docType,
          customer_name: customerName.trim(),
          customer_phone: customerPhone.trim(),
          customer_email: customerEmail.trim(),
          shipping_state: shippingState,
          items: cleanItems,
          discount_inr: Math.max(0, Number(discountInr || 0)),
          status,
          notes: notes.trim(),
        }),
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Failed to create invoice/quotation.");
      }

      const result = (await res.json()) as { invoice: ManualInvoice };
      setFeedback(
        `${
          docType === "invoice" ? "Tax Invoice" : "Quotation"
        } ${result.invoice.invoice_number} saved.`
      );
      setPreviewInvoice(result.invoice);
      setCustomerName("");
      setCustomerPhone("");
      setCustomerEmail("");
      setDiscountInr("0");
      await onRefresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save invoice/quotation."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-semibold tracking-[0.22em] text-[#874E2B] uppercase">
          Bespoke Bridal Billing &amp; GST
        </p>
        <h2 className="mt-1 font-serif text-2xl font-medium text-[#2D2020] sm:text-3xl">
          Manual Invoice &amp; Quotation Maker
        </h2>
      </div>

      {feedback ? (
        <div className="border border-[#461D28]/30 bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#461D28]">
          {feedback}
        </div>
      ) : null}
      {error ? (
        <div className="border border-[#8C4A30] bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#31121B]">
          {error}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Builder Form */}
        <Card className="border-[#E7DED2] bg-white p-5 sm:p-6 xl:col-span-7">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7DED2] pb-4">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-10 w-10 items-center justify-center bg-[#461D28] text-[#F8EDDA]">
                  <FileText className="h-4 w-4" aria-hidden="true" />
                </span>
                <div>
                  <p className="text-[10px] font-semibold tracking-[0.2em] text-[#874E2B] uppercase">
                    GST-Compliant Document Builder
                  </p>
                  <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                    Create {docType === "invoice" ? "Tax Invoice" : "Quotation"}
                  </h3>
                </div>
              </div>

              <div className="inline-flex border border-[#E7DED2] bg-[#FCF9F3] p-1">
                {(["invoice", "quotation"] as const).map((type) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setDocType(type)}
                    className={`min-h-10 px-3.5 text-xs font-bold tracking-[0.12em] uppercase transition-colors ${
                      docType === type
                        ? "bg-[#461D28] text-[#F8EDDA]"
                        : "text-[#695B53] hover:text-[#461D28]"
                    }`}
                  >
                    {type}
                  </button>
                ))}
              </div>
            </div>

            {/* Client Details */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Client Full Name *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="e.g. Vasundhara Scindia"
                  className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Client Phone *
                </label>
                <input
                  type="text"
                  required
                  maxLength={24}
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  placeholder="+91 98201 55443"
                  className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>

              <div>
                <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Client Email
                </label>
                <input
                  type="email"
                  maxLength={254}
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="client@example.com"
                  className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                    Place of Supply
                  </label>
                  <select
                    value={shippingState}
                    onChange={(e) => setShippingState(e.target.value)}
                    className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-2.5 text-xs font-medium text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                  >
                    {INDIAN_STATES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                    Status
                  </label>
                  <select
                    value={status}
                    onChange={(e) =>
                      setStatus(e.target.value as "draft" | "sent" | "paid")
                    }
                    className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-2.5 text-xs font-semibold text-[#2D2020] uppercase focus:border-[#461D28] focus:outline-none"
                  >
                    <option value="draft">Draft</option>
                    <option value="sent">Sent</option>
                    <option value="paid">Paid</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Catalog Picker + Custom Line Button */}
            <div className="space-y-3 border-t border-[#E7DED2] pt-4">
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-[220px] flex-1">
                  <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                    Add Saree from Catalog
                  </label>
                  <select
                    value={selectedCatalogKey}
                    onChange={(e) => setSelectedCatalogKey(e.target.value)}
                    className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-xs text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                  >
                    <option value="">Select saree &amp; shade...</option>
                    {catalogOptions.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={handleAddFromCatalog}
                  disabled={!selectedCatalogKey}
                  className="inline-flex min-h-10 items-center gap-1.5 border border-[#461D28] bg-[#F3EADD] px-3.5 text-xs font-bold tracking-[0.1em] text-[#461D28] uppercase hover:bg-[#461D28] hover:text-[#F8EDDA] disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add Saree</span>
                </button>

                <button
                  type="button"
                  onClick={handleAddCustomRow}
                  className="inline-flex min-h-10 items-center gap-1.5 border border-[#E7DED2] bg-white px-3.5 text-xs font-semibold text-[#461D28] hover:border-[#461D28]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Custom Item</span>
                </button>
              </div>

              {/* Line Items */}
              <div className="space-y-2">
                {items.map((item, idx) => (
                  <div
                    key={`inv-row-${idx}`}
                    className="grid grid-cols-1 gap-2 border border-[#E7DED2] bg-[#FCF9F3] p-3 sm:grid-cols-12"
                  >
                    <div className="sm:col-span-5">
                      <label className="mb-1 block text-[10px] font-semibold text-[#695B53] uppercase">
                        Description
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={200}
                        value={item.title}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, title: e.target.value } : row
                            )
                          )
                        }
                        className="min-h-10 w-full border border-[#E7DED2] bg-white px-2.5 text-xs text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="mb-1 block text-[10px] font-semibold text-[#695B53] uppercase">
                        SKU
                      </label>
                      <input
                        type="text"
                        maxLength={60}
                        value={item.sku}
                        onChange={(e) =>
                          setItems((prev) =>
                            prev.map((row, i) =>
                              i === idx ? { ...row, sku: e.target.value } : row
                            )
                          )
                        }
                        className="min-h-10 w-full border border-[#E7DED2] bg-white px-2 font-mono text-xs text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-3 gap-2 sm:col-span-4">
                      <div>
                        <label className="mb-1 block text-[10px] font-semibold text-[#695B53] uppercase">
                          Qty
                        </label>
                        <input
                          type="number"
                          min={1}
                          value={item.qty}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, qty: Number(e.target.value) || 1 }
                                  : row
                              )
                            )
                          }
                          className="min-h-10 w-full border border-[#E7DED2] bg-white px-2 text-xs text-[#2D2020] tabular-nums focus:border-[#461D28] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] font-semibold text-[#695B53] uppercase">
                          Rate (₹)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={item.unit_price_inr}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? {
                                      ...row,
                                      unit_price_inr:
                                        Number(e.target.value) || 0,
                                    }
                                  : row
                              )
                            )
                          }
                          className="min-h-10 w-full border border-[#E7DED2] bg-white px-2 text-xs text-[#2D2020] tabular-nums focus:border-[#461D28] focus:outline-none"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-[10px] font-semibold text-[#695B53] uppercase">
                          GST %
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={28}
                          value={item.gst_rate_percent}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? {
                                      ...row,
                                      gst_rate_percent:
                                        Number(e.target.value) || 0,
                                    }
                                  : row
                              )
                            )
                          }
                          className="min-h-10 w-full border border-[#E7DED2] bg-white px-2 text-xs text-[#2D2020] tabular-nums focus:border-[#461D28] focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="flex items-end justify-end sm:col-span-1">
                      <button
                        type="button"
                        aria-label={`Remove line item ${idx + 1}`}
                        disabled={items.length <= 1}
                        onClick={() =>
                          setItems((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="inline-flex min-h-10 min-w-10 items-center justify-center border border-[#E7DED2] bg-white text-[#8C4A30] hover:border-[#8C4A30] disabled:opacity-40"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 border-t border-[#E7DED2] pt-4 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Privilege Discount (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  value={discountInr}
                  onChange={(e) => setDiscountInr(e.target.value)}
                  className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] tabular-nums focus:border-[#461D28] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Atelier Notes / Terms
                </label>
                <input
                  type="text"
                  maxLength={1000}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>
            </div>

            {/* Totals Summary Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 border border-[#E7DED2] bg-[#F3EADD]/70 p-4">
              <div className="flex flex-wrap gap-6 text-xs">
                <div>
                  <span className="block text-[10px] font-semibold text-[#695B53] uppercase">
                    Subtotal
                  </span>
                  <span className="font-semibold text-[#2D2020] tabular-nums">
                    {formatINR(summary.subtotalInr)}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] font-semibold text-[#695B53] uppercase">
                    Discount
                  </span>
                  <span className="font-semibold text-[#874E2B] tabular-nums">
                    -{formatINR(summary.discountInr)}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] font-semibold text-[#695B53] uppercase">
                    GST (
                    {shippingState === "Maharashtra" ? "CGST+SGST" : "IGST"})
                  </span>
                  <span className="font-semibold text-[#2D2020] tabular-nums">
                    {formatINR(summary.gstTotalInr)}
                  </span>
                </div>
                <div>
                  <span className="block text-[10px] font-semibold text-[#695B53] uppercase">
                    Grand Total
                  </span>
                  <span className="font-serif text-lg font-bold text-[#31121B] tabular-nums">
                    {formatINR(summary.totalInr)}
                  </span>
                </div>
              </div>

              <button
                type="submit"
                disabled={saving}
                className="inline-flex min-h-10 items-center gap-2 border border-[#31121B] bg-[#461D28] px-5 py-2 text-xs font-bold tracking-[0.14em] text-[#F8EDDA] uppercase hover:bg-[#31121B] disabled:opacity-50"
              >
                {saving
                  ? "Saving..."
                  : `Save ${docType === "invoice" ? "Invoice" : "Quotation"}`}
              </button>
            </div>
          </form>
        </Card>

        {/* Saved Invoices & Quotations Register */}
        <Card className="border-[#E7DED2] bg-white p-5 sm:p-6 xl:col-span-5">
          <div className="border-b border-[#E7DED2] pb-4">
            <p className="text-[10px] font-semibold tracking-[0.2em] text-[#874E2B] uppercase">
              Issued Documents
            </p>
            <h3 className="mt-0.5 font-serif text-xl font-medium text-[#2D2020]">
              Invoices &amp; Quotations ({filteredInvoices.length})
            </h3>
          </div>

          <div className="mt-4">
            <AdminDateFilterBar
              value={invoiceDateRange}
              onChange={setInvoiceDateRange}
              totalCount={data.invoices.length}
              filteredCount={filteredInvoices.length}
              itemLabel="documents"
            />
          </div>

          <div className="mt-4 space-y-3">
            {filteredInvoices.map((inv) => (
              <div
                key={inv.id}
                className="flex flex-col justify-between gap-3 border border-[#E7DED2] bg-[#FCF9F3] p-4 sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#461D28]">
                      {inv.invoice_number}
                    </span>
                    <span className="border border-[#E7DED2] bg-white px-2 py-0.5 text-[10px] font-bold text-[#874E2B] uppercase">
                      {inv.doc_type}
                    </span>
                    <span className="bg-[#461D28] px-2 py-0.5 text-[10px] font-bold text-[#F8EDDA] uppercase">
                      {inv.status}
                    </span>
                  </div>
                  <p className="mt-1.5 font-medium text-[#2D2020]">
                    {inv.customer_name}
                  </p>
                  <p className="text-xs text-[#695B53]">
                    {inv.customer_phone} · {inv.shipping_state} ·{" "}
                    {inv.created_at.slice(0, 10)}
                  </p>
                </div>

                <div className="flex shrink-0 items-center justify-between gap-2 sm:flex-col sm:items-end">
                  <p className="font-serif text-lg font-semibold text-[#31121B] tabular-nums">
                    {formatINR(inv.total_inr)}
                  </p>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPreviewInvoice(inv)}
                      className="inline-flex min-h-10 cursor-pointer items-center gap-1.5 border border-[#E7DED2] bg-white px-3 text-xs font-semibold text-[#461D28] hover:border-[#461D28] hover:bg-[#F3EADD]"
                    >
                      <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Preview / Print</span>
                    </button>
                    <button
                      type="button"
                      disabled={deletingInvoiceId === inv.id}
                      onClick={() => void handleDeleteInvoice(inv)}
                      className="inline-flex min-h-10 cursor-pointer items-center gap-1 border border-red-200 bg-red-50 px-2.5 text-xs font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {deletingInvoiceId === inv.id ? "..." : "Delete"}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            ))}
            {filteredInvoices.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#695B53]">
                No invoices or quotations match the selected filter.
              </p>
            ) : null}
          </div>
        </Card>
      </div>

      {/* Printable Invoice / Quotation Preview Modal */}
      {previewInvoice ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Printable ${previewInvoice.doc_type} ${previewInvoice.invoice_number}`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#31121B]/60 p-4 print:static print:bg-white print:p-0"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto border border-[#461D28] bg-white p-6 shadow-xl sm:p-8 print:max-h-none print:border-0 print:shadow-none">
            <div className="flex items-start justify-between gap-4 border-b border-[#E7DED2] pb-4 print:hidden">
              <p className="text-xs font-bold tracking-[0.16em] text-[#874E2B] uppercase">
                Printable {previewInvoice.doc_type} Preview
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex min-h-10 items-center gap-1.5 border border-[#31121B] bg-[#461D28] px-4 text-xs font-bold tracking-[0.12em] text-[#F8EDDA] uppercase hover:bg-[#31121B]"
                >
                  <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Print / Save PDF</span>
                </button>
                <button
                  type="button"
                  aria-label="Close preview"
                  onClick={() => setPreviewInvoice(null)}
                  className="inline-flex min-h-10 min-w-10 items-center justify-center border border-[#E7DED2] bg-[#FCF9F3] text-[#461D28] hover:border-[#461D28]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            {/* Printable Sheet */}
            <div className="mt-5 space-y-6 bg-[#FCF9F3] p-6 border border-[#E7DED2] print:mt-0 print:border-0 print:bg-white">
              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E7DED2] pb-4">
                <div>
                  <div className="mb-2">
                    <Image
                      src={
                        !data.settings.store_config?.store_profile?.logo_url?.trim() ||
                        data.settings.store_config.store_profile.logo_url.trim() ===
                          "/images/jiv-fashion-logo.jpg"
                          ? "/images/jiv-fashion-logo.png"
                          : data.settings.store_config.store_profile.logo_url.trim()
                      }
                      alt={
                        data.settings.store_config?.store_profile?.brand_name?.trim() ||
                        "JIV FASHION"
                      }
                      width={180}
                      height={67}
                      unoptimized
                      className="h-10 w-auto object-contain"
                    />
                  </div>
                  <p className="font-serif text-xl font-semibold tracking-wide text-[#461D28]">
                    {data.settings.store_config?.store_profile?.legal_name?.trim() ||
                      data.settings.store_config?.store_profile?.brand_name?.trim() ||
                      "JIV FASHION"}
                  </p>
                  <p className="text-xs text-[#695B53]">
                    {data.settings.store_config?.store_profile?.address_line?.trim() ||
                      "Heritage Handloom Saree Atelier"}
                    {data.settings.store_config?.store_profile?.city_state?.trim()
                      ? ` · ${data.settings.store_config.store_profile.city_state.trim()}`
                      : ""}
                  </p>
                  <p className="mt-1 font-mono text-[11px] text-[#695B53]">
                    {data.settings.store_config?.store_profile?.hsn_code?.trim() ||
                      "HSN 5007"}
                    {data.settings.store_config?.store_profile?.gstin?.trim()
                      ? ` · GSTIN ${data.settings.store_config.store_profile.gstin.trim()}`
                      : ""}
                    {data.settings.store_config?.store_profile?.support_email?.trim()
                      ? ` · ${data.settings.store_config.store_profile.support_email.trim()}`
                      : ""}
                  </p>
                </div>
                <div className="text-right">
                  <span className="inline-block bg-[#461D28] px-3 py-1 text-xs font-bold tracking-[0.16em] text-[#F8EDDA] uppercase">
                    {previewInvoice.doc_type === "invoice"
                      ? "TAX INVOICE"
                      : "ATELIER QUOTATION"}
                  </span>
                  <p className="mt-2 font-mono text-sm font-bold text-[#31121B]">
                    {previewInvoice.invoice_number}
                  </p>
                  <p className="text-xs text-[#695B53]">
                    Date: {previewInvoice.created_at.slice(0, 10)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
                <div>
                  <p className="text-[10px] font-bold tracking-[0.16em] text-[#874E2B] uppercase">
                    Billed To
                  </p>
                  <p className="mt-1 font-semibold text-[#2D2020]">
                    {previewInvoice.customer_name}
                  </p>
                  <p className="text-[#695B53]">
                    {previewInvoice.customer_phone}
                  </p>
                  {previewInvoice.customer_email ? (
                    <p className="text-[#695B53]">
                      {previewInvoice.customer_email}
                    </p>
                  ) : null}
                </div>
                <div className="sm:text-right">
                  <p className="text-[10px] font-bold tracking-[0.16em] text-[#874E2B] uppercase">
                    Place of Supply
                  </p>
                  <p className="mt-1 font-semibold text-[#2D2020]">
                    {previewInvoice.shipping_state}, India
                  </p>
                  <p className="text-[#695B53] uppercase">
                    Status: {previewInvoice.status}
                  </p>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-y border-[#E7DED2] bg-[#F3EADD] text-[10px] font-bold tracking-[0.14em] text-[#461D28] uppercase">
                      <th className="px-3 py-2">Item &amp; SKU</th>
                      <th className="px-3 py-2 text-right">Qty</th>
                      <th className="px-3 py-2 text-right">Rate</th>
                      <th className="px-3 py-2 text-right">GST %</th>
                      <th className="px-3 py-2 text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7DED2]">
                    {previewInvoice.items.map((item, idx) => (
                      <tr key={`prev-item-${idx}`}>
                        <td className="px-3 py-2.5">
                          <p className="font-medium text-[#2D2020]">
                            {item.title}
                          </p>
                          <p className="font-mono text-[10px] text-[#695B53]">
                            {item.sku}
                          </p>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">
                          {item.qty}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">
                          {formatINR(item.unit_price_inr)}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">
                          {item.gst_rate_percent}%
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold tabular-nums">
                          {formatINR(item.qty * item.unit_price_inr)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col items-end space-y-1.5 border-t border-[#E7DED2] pt-4 text-xs tabular-nums">
                <div className="flex w-56 justify-between">
                  <span className="text-[#695B53]">Subtotal</span>
                  <span>{formatINR(previewInvoice.subtotal_inr)}</span>
                </div>
                {previewInvoice.discount_inr > 0 ? (
                  <div className="flex w-56 justify-between text-[#874E2B]">
                    <span>Privilege Discount</span>
                    <span>-{formatINR(previewInvoice.discount_inr)}</span>
                  </div>
                ) : null}
                <div className="flex w-56 justify-between">
                  <span className="text-[#695B53]">
                    Included GST (
                    {previewInvoice.shipping_state === "Maharashtra"
                      ? "CGST + SGST"
                      : "IGST"}
                    )
                  </span>
                  <span>{formatINR(previewInvoice.gst_total_inr)}</span>
                </div>
                <div className="flex w-56 justify-between border-t border-[#461D28]/30 pt-2 font-serif text-base font-bold text-[#31121B]">
                  <span>Total Payable</span>
                  <span>{formatINR(previewInvoice.total_inr)}</span>
                </div>
              </div>

              {previewInvoice.notes ? (
                <p className="border-t border-[#E7DED2] pt-3 text-[11px] text-[#695B53]">
                  Note: {previewInvoice.notes}
                </p>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. AdminRepeatOrdersSection                                                 */
/* -------------------------------------------------------------------------- */

export interface AdminRepeatOrdersSectionProps {
  data: AdminDashboardPayload;
}

export function AdminRepeatOrdersSection({
  data,
}: AdminRepeatOrdersSectionProps) {
  const [query, setQuery] = useState("");
  const [dateRange, setDateRange] = useState<AdminDateRangePreset>("all");

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.repeatCustomers.filter((c) => {
      if (!matchesAdminDateRange(c.lastOrderDate, dateRange)) {
        return false;
      }
      if (!q) return true;
      return (
        c.customerName.toLowerCase().includes(q) ||
        c.customerEmail.toLowerCase().includes(q) ||
        c.customerPhone.toLowerCase().includes(q) ||
        c.lastOrderNumber.toLowerCase().includes(q)
      );
    });
  }, [data.repeatCustomers, dateRange, query]);

  const totalLtv = data.repeatCustomers.reduce(
    (sum, c) => sum + c.lifetimeValueInr,
    0
  );

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-semibold tracking-[0.22em] text-[#874E2B] uppercase">
          Client Retention &amp; VIP Trousseau
        </p>
        <h2 className="mt-1 font-serif text-2xl font-medium text-[#2D2020] sm:text-3xl">
          Repeat Buyers &amp; Reorder Concierge
        </h2>
      </div>

      <div className="grid grid-cols-1 gap-4 border border-[#E7DED2] bg-[#F3EADD]/60 p-4 sm:grid-cols-3">
        <div>
          <p className="text-[10px] font-semibold tracking-[0.18em] text-[#695B53] uppercase">
            Repeat Buyers
          </p>
          <p className="mt-1 font-serif text-2xl font-semibold text-[#31121B] tabular-nums">
            {data.repeatCustomers.length}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-semibold tracking-[0.18em] text-[#695B53] uppercase">
            Combined Lifetime Value
          </p>
          <p className="mt-1 font-serif text-2xl font-semibold text-[#461D28] tabular-nums">
            {formatINR(totalLtv)}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-semibold tracking-[0.18em] text-[#695B53] uppercase">
            Avg LTV per Repeat Buyer
          </p>
          <p className="mt-1 font-serif text-2xl font-semibold text-[#874E2B] tabular-nums">
            {formatINR(
              data.repeatCustomers.length > 0
                ? Math.round(totalLtv / data.repeatCustomers.length)
                : 0
            )}
          </p>
        </div>
      </div>

      <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-3 border-b border-[#E7DED2] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center bg-[#461D28] text-[#F8EDDA]">
              <Repeat className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[10px] font-semibold tracking-[0.2em] text-[#874E2B] uppercase">
                Returning Collectors (2+ Orders)
              </p>
              <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                Repeat Buyers ({filtered.length})
              </h3>
            </div>
          </div>

          <div className="relative min-w-[220px]">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#695B53]"
              aria-hidden="true"
            />
            <input
              type="search"
              maxLength={120}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search buyer, phone, order #..."
              aria-label="Search repeat buyers"
              className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] pr-3 pl-9 text-xs text-[#2D2020] placeholder:text-[#695B53] focus:border-[#461D28] focus:outline-none"
            />
          </div>
        </div>

        <div className="mt-4">
          <AdminDateFilterBar
            value={dateRange}
            onChange={setDateRange}
            totalCount={data.repeatCustomers.length}
            filteredCount={filtered.length}
            itemLabel="repeat buyers"
          />
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-[#E7DED2] text-[10px] font-semibold tracking-[0.16em] text-[#695B53] uppercase">
                <th className="py-3 pr-3">Client</th>
                <th className="py-3 pr-3">Phone &amp; Email</th>
                <th className="py-3 pr-3 text-right">Orders</th>
                <th className="py-3 pr-3 text-right">Lifetime Value</th>
                <th className="py-3 pr-3">Last Order</th>
                <th className="py-3 text-right">WhatsApp Reorder Nudge</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7DED2]/70">
              {filtered.map((buyer) => {
                const digits = extractWhatsAppDigits(buyer.customerPhone);
                const msg = encodeURIComponent(
                  `Namaste ${buyer.customerName}, thank you for collecting handloom sarees with JIV FASHION Atelier (last order ${buyer.lastOrderNumber}). We have new Kadhua Banarasi & Temple Kanjeevaram looms off the pitloom — shall we share a private preview?`
                );

                return (
                  <tr key={buyer.key} className="hover:bg-[#FCF9F3]">
                    <td className="py-3.5 pr-3 font-semibold text-[#2D2020]">
                      {buyer.customerName}
                    </td>
                    <td className="py-3.5 pr-3">
                      <p className="text-xs text-[#2D2020]">
                        {buyer.customerPhone}
                      </p>
                      <p className="text-[11px] text-[#695B53]">
                        {buyer.customerEmail}
                      </p>
                    </td>
                    <td className="py-3.5 pr-3 text-right font-bold text-[#461D28] tabular-nums">
                      {buyer.ordersCount}
                    </td>
                    <td className="py-3.5 pr-3 text-right font-serif text-base font-semibold text-[#31121B] tabular-nums">
                      {formatINR(buyer.lifetimeValueInr)}
                    </td>
                    <td className="py-3.5 pr-3 whitespace-nowrap">
                      <p className="font-mono text-xs font-semibold text-[#461D28]">
                        {buyer.lastOrderNumber}
                      </p>
                      <p className="text-[11px] text-[#695B53]">
                        {buyer.lastOrderDate.slice(0, 10)}
                      </p>
                    </td>
                    <td className="py-3.5 text-right whitespace-nowrap">
                      {digits ? (
                        <a
                          href={`https://wa.me/${digits}?text=${msg}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-10 items-center gap-1.5 border border-[#31121B] bg-[#461D28] px-3.5 py-2 text-[11px] font-bold tracking-[0.1em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B]"
                        >
                          <MessageCircle
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>Send Reorder Nudge</span>
                        </a>
                      ) : (
                        <span className="text-xs text-[#695B53]">No phone</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-8 text-center text-sm text-[#695B53]"
                  >
                    No repeat buyers match your search.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. AdminReturnsExchangesSection                                             */
/* -------------------------------------------------------------------------- */

export interface AdminReturnsExchangesSectionProps {
  data: AdminDashboardPayload;
  onRefresh: () => Promise<void>;
}

export function AdminReturnsExchangesSection({
  data,
  onRefresh,
}: AdminReturnsExchangesSectionProps) {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [deletingReturnId, setDeletingReturnId] = useState<string | null>(null);
  const [returnDateRange, setReturnDateRange] =
    useState<AdminDateRangePreset>("all");
  const [reqFeedback, setReqFeedback] = useState<string | null>(null);
  const [reqError, setReqError] = useState<string | null>(null);

  const filteredReturnRequests = useMemo(() => {
    return data.returnRequests.filter((req) =>
      matchesAdminDateRange(req.created_at, returnDateRange)
    );
  }, [data.returnRequests, returnDateRange]);

  async function handleDeleteReturnRequest(req: ReturnExchangeRequest) {
    if (
      !window.confirm(
        `Delete ${req.request_type} request for order ${req.order_number}?`
      )
    ) {
      return;
    }
    setDeletingReturnId(req.id);
    setReqFeedback(null);
    setReqError(null);
    try {
      const res = await fetch(
        `/api/admin/returns?id=${encodeURIComponent(req.id)}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Failed to delete return request");
      }
      setReqFeedback(
        `Deleted ${req.request_type} request for ${req.order_number}.`
      );
      await onRefresh();
    } catch (err) {
      setReqError(
        err instanceof Error ? err.message : "Failed to delete return request"
      );
    } finally {
      setDeletingReturnId(null);
    }
  }

  const [policy, setPolicy] = useState<ExchangeReturnPolicy>(() =>
    structuredClone(data.settings.exchange_policy)
  );
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [policyFeedback, setPolicyFeedback] = useState<string | null>(null);
  const [policyError, setPolicyError] = useState<string | null>(null);

  async function handleReturnStatusChange(
    id: string,
    nextStatus: ReturnExchangeRequest["status"]
  ) {
    setBusyId(id);
    setReqFeedback(null);
    setReqError(null);
    try {
      const res = await fetch("/api/admin/returns", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status: nextStatus }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Failed to update return request");
      }
      setReqFeedback(`Request status updated to ${nextStatus}.`);
      await onRefresh();
    } catch (err) {
      setReqError(
        err instanceof Error ? err.message : "Failed to update return request"
      );
    } finally {
      setBusyId(null);
    }
  }

  async function handleSavePolicy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSavingPolicy(true);
    setPolicyFeedback(null);
    setPolicyError(null);
    try {
      const cleanPolicy: ExchangeReturnPolicy = {
        ...policy,
        return_window_days: Math.max(0, Number(policy.return_window_days) || 0),
        exchange_window_days: Math.max(
          0,
          Number(policy.exchange_window_days) || 0
        ),
        reverse_pickup_fee_inr: Math.max(
          0,
          Number(policy.reverse_pickup_fee_inr) || 0
        ),
        refund_processing_days: Math.max(
          0,
          Number(policy.refund_processing_days) || 0
        ),
      };

      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ exchange_policy: cleanPolicy }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Failed to save return policy");
      }
      setPolicyFeedback(
        "Exchange & Return Policy rules saved and published live."
      );
      await onRefresh();
    } catch (err) {
      setPolicyError(
        err instanceof Error ? err.message : "Failed to update policy rules"
      );
    } finally {
      setSavingPolicy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-semibold tracking-[0.22em] text-[#874E2B] uppercase">
          Reverse Logistics &amp; Policy Governance
        </p>
        <h2 className="mt-1 font-serif text-2xl font-medium text-[#2D2020] sm:text-3xl">
          Returns, Exchanges &amp; Policy Rules
        </h2>
      </div>

      {/* Return & Exchange Requests Table */}
      <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7DED2] pb-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center bg-[#461D28] text-[#F8EDDA]">
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[10px] font-semibold tracking-[0.2em] text-[#874E2B] uppercase">
                Client Requests Queue
              </p>
              <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                Return &amp; Exchange Requests ({filteredReturnRequests.length})
              </h3>
            </div>
          </div>

          <Link
            href="/exchange-and-returns"
            target="_blank"
            className="inline-flex min-h-10 items-center gap-1.5 border border-[#E7DED2] bg-[#FCF9F3] px-3 text-xs font-semibold text-[#461D28] hover:border-[#461D28]"
          >
            <span>View Public Policy Page</span>
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>

        <div className="mt-4">
          <AdminDateFilterBar
            value={returnDateRange}
            onChange={setReturnDateRange}
            totalCount={data.returnRequests.length}
            filteredCount={filteredReturnRequests.length}
            itemLabel="requests"
          />
        </div>

        {reqFeedback ? (
          <div className="mt-4 border border-[#461D28]/30 bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#461D28]">
            {reqFeedback}
          </div>
        ) : null}
        {reqError ? (
          <div className="mt-4 border border-[#8C4A30] bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#31121B]">
            {reqError}
          </div>
        ) : null}

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-[#E7DED2] text-[10px] font-semibold tracking-[0.16em] text-[#695B53] uppercase">
                <th className="py-3 pr-3">Order &amp; Date</th>
                <th className="py-3 pr-3">Client</th>
                <th className="py-3 pr-3">Type</th>
                <th className="py-3 pr-3">Reason</th>
                <th className="py-3 pr-3 text-right">Refund / Credit</th>
                <th className="py-3">Status &amp; Delete</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7DED2]/70">
              {filteredReturnRequests.map((req) => {
                const isBusy = busyId === req.id;
                return (
                  <tr key={req.id} className="align-top hover:bg-[#FCF9F3]">
                    <td className="py-3.5 pr-3 whitespace-nowrap">
                      <p className="font-mono text-xs font-bold text-[#461D28]">
                        {req.order_number}
                      </p>
                      <p className="text-[11px] text-[#695B53]">
                        {req.created_at.slice(0, 10)}
                      </p>
                    </td>
                    <td className="py-3.5 pr-3">
                      <p className="font-semibold text-[#2D2020]">
                        {req.customer_name}
                      </p>
                      <p className="text-xs text-[#695B53]">
                        {req.customer_phone}
                      </p>
                    </td>
                    <td className="py-3.5 pr-3 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2 py-0.5 text-[10px] font-bold uppercase ${
                          req.request_type === "exchange"
                            ? "bg-[#F3EADD] text-[#461D28]"
                            : "border border-[#8C4A30]/40 bg-[#FCF9F3] text-[#8C4A30]"
                        }`}
                      >
                        {req.request_type}
                      </span>
                    </td>
                    <td className="py-3.5 pr-3 text-xs text-[#2D2020]">
                      {req.reason}
                    </td>
                    <td className="py-3.5 pr-3 text-right font-serif text-base font-semibold whitespace-nowrap text-[#31121B] tabular-nums">
                      {formatINR(req.refund_or_credit_inr)}
                    </td>
                    <td className="py-3.5 whitespace-nowrap">
                      <div className="inline-flex items-center gap-2">
                        <select
                          value={req.status}
                          disabled={isBusy}
                          onChange={(e) => {
                            void handleReturnStatusChange(
                              req.id,
                              e.target.value as ReturnExchangeRequest["status"]
                            );
                          }}
                          aria-label={`Return request status for ${req.order_number}`}
                          className="min-h-10 border border-[#E7DED2] bg-white px-2.5 text-xs font-semibold text-[#2D2020] uppercase focus:border-[#461D28] focus:outline-none disabled:opacity-50"
                        >
                          {RETURN_STATUS_OPTIONS.map((st) => (
                            <option key={st} value={st}>
                              {st.replace("_", " ")}
                            </option>
                          ))}
                        </select>

                        <button
                          type="button"
                          disabled={deletingReturnId === req.id}
                          onClick={() => void handleDeleteReturnRequest(req)}
                          className="inline-flex min-h-10 cursor-pointer items-center gap-1 border border-red-200 bg-red-50 px-2.5 text-[11px] font-bold text-red-700 uppercase hover:bg-red-100 disabled:opacity-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {deletingReturnId === req.id ? "..." : "Delete"}
                          </span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filteredReturnRequests.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-8 text-center text-sm text-[#695B53]"
                  >
                    No return or exchange requests match the selected period.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>

      {/* On/Off Toggles & Quick Policy Rules Editor */}
      <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
        <form onSubmit={handleSavePolicy} className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7DED2] pb-4">
            <div>
              <p className="text-[10px] font-semibold tracking-[0.2em] text-[#874E2B] uppercase">
                Live Storefront Policy Settings
              </p>
              <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                Quick Policy Toggles &amp; Windows
              </h3>
            </div>
            <button
              type="submit"
              disabled={savingPolicy}
              className="inline-flex min-h-10 items-center justify-center border border-[#31121B] bg-[#461D28] px-5 text-xs font-bold tracking-[0.14em] text-[#F8EDDA] uppercase hover:bg-[#31121B] disabled:opacity-50"
            >
              {savingPolicy ? "Saving..." : "Save Policy Rules"}
            </button>
          </div>

          {policyFeedback ? (
            <div className="border border-[#461D28]/30 bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#461D28]">
              {policyFeedback}
            </div>
          ) : null}
          {policyError ? (
            <div className="border border-[#8C4A30] bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#31121B]">
              {policyError}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <AdminToggle
              checked={policy.return_window_days > 0}
              onChange={(next) =>
                setPolicy((p) => ({
                  ...p,
                  return_window_days: next
                    ? p.return_window_days > 0
                      ? p.return_window_days
                      : 7
                    : 0,
                }))
              }
              label="Accept Saree Returns"
              description="Allow customers to initiate sealed-tag return requests within the configured window."
            />
            <AdminToggle
              checked={policy.exchange_window_days > 0}
              onChange={(next) =>
                setPolicy((p) => ({
                  ...p,
                  exchange_window_days: next
                    ? p.exchange_window_days > 0
                      ? p.exchange_window_days
                      : 10
                    : 0,
                }))
              }
              label="Accept Shade & Weave Exchanges"
              description="Allow complimentary shade or collection exchanges on unworn handloom drapes."
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                Return Window (Days)
              </label>
              <input
                type="number"
                min={0}
                value={policy.return_window_days}
                onChange={(e) =>
                  setPolicy((p) => ({
                    ...p,
                    return_window_days: Number(e.target.value) || 0,
                  }))
                }
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                Exchange Window (Days)
              </label>
              <input
                type="number"
                min={0}
                value={policy.exchange_window_days}
                onChange={(e) =>
                  setPolicy((p) => ({
                    ...p,
                    exchange_window_days: Number(e.target.value) || 0,
                  }))
                }
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                Reverse Pickup Fee (₹)
              </label>
              <input
                type="number"
                min={0}
                value={policy.reverse_pickup_fee_inr}
                onChange={(e) =>
                  setPolicy((p) => ({
                    ...p,
                    reverse_pickup_fee_inr: Number(e.target.value) || 0,
                  }))
                }
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                Refund Processing (Days)
              </label>
              <input
                type="number"
                min={0}
                value={policy.refund_processing_days}
                onChange={(e) =>
                  setPolicy((p) => ({
                    ...p,
                    refund_processing_days: Number(e.target.value) || 0,
                  }))
                }
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                Free Exchange Note
              </label>
              <input
                type="text"
                maxLength={400}
                value={policy.free_exchange_note}
                onChange={(e) =>
                  setPolicy((p) => ({
                    ...p,
                    free_exchange_note: e.target.value,
                  }))
                }
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                Support WhatsApp
              </label>
              <input
                type="text"
                maxLength={30}
                value={policy.support_whatsapp}
                onChange={(e) =>
                  setPolicy((p) => ({ ...p, support_whatsapp: e.target.value }))
                }
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
              />
            </div>
          </div>
        </form>
      </Card>
    </div>
  );
}
