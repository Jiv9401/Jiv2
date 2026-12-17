"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ExternalLink,
  Package,
  Plus,
  Search,
  Tag,
  Truck,
} from "lucide-react";
import type { AdminDashboardPayload } from "@/lib/admin/analytics";
import type { Coupon, OrderStatus } from "@/types/database";
import { safeClientHref } from "@/lib/security/client-url";
import { formatINR } from "@/lib/utils";
import { Card } from "@/components/ui/card";

export interface AdminOrdersCouponsTabProps {
  data: AdminDashboardPayload;
  onRefresh: () => Promise<void>;
}

type CourierChoice = "shipmozo" | "shiprocket" | "delhivery" | "bluedart";

const ORDER_STATUS_OPTIONS: OrderStatus[] = [
  "pending",
  "paid",
  "confirmed",
  "packed",
  "shipped",
  "delivered",
  "cancelled",
  "refunded",
];

export function AdminOrdersCouponsTab({
  data,
  onRefresh,
}: AdminOrdersCouponsTabProps) {
  const [statusFilter, setStatusFilter] = useState<"all" | OrderStatus>("all");
  const [orderQuery, setOrderQuery] = useState("");
  const [selectedCourier, setSelectedCourier] = useState<
    Record<string, CourierChoice>
  >({});
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);
  const [orderFeedback, setOrderFeedback] = useState<string | null>(null);
  const [orderError, setOrderError] = useState<string | null>(null);

  // Coupons state
  const [showCouponForm, setShowCouponForm] = useState(false);
  const [code, setCode] = useState("");
  const [description, setDescription] = useState("");
  const [discountType, setDiscountType] = useState<"percent" | "flat">(
    "percent"
  );
  const [discountValue, setDiscountValue] = useState("10");
  const [minOrderInr, setMinOrderInr] = useState("15000");
  const [maxDiscountInr, setMaxDiscountInr] = useState("");
  const [usageLimit, setUsageLimit] = useState("");
  const [expiresAt, setExpiresAt] = useState("");
  const [savingCoupon, setSavingCoupon] = useState(false);
  const [togglingCouponId, setTogglingCouponId] = useState<string | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);

  const filteredOrders = useMemo(() => {
    const q = orderQuery.trim().toLowerCase();
    return data.orders.filter((order) => {
      if (statusFilter !== "all" && order.order_status !== statusFilter) {
        return false;
      }
      if (!q) return true;
      return (
        order.order_number.toLowerCase().includes(q) ||
        order.customer_name.toLowerCase().includes(q) ||
        order.customer_email.toLowerCase().includes(q) ||
        (order.shipment?.awb_code ?? "").toLowerCase().includes(q)
      );
    });
  }, [data.orders, statusFilter, orderQuery]);

  async function handleOrderStatusChange(
    orderId: string,
    order_status: OrderStatus
  ) {
    setBusyOrderId(orderId);
    setOrderError(null);
    setOrderFeedback(null);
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
      setOrderFeedback(`Order status updated to ${order_status}.`);
      await onRefresh();
    } catch (err) {
      setOrderError(
        err instanceof Error ? err.message : "Order status update failed"
      );
    } finally {
      setBusyOrderId(null);
    }
  }

  async function handleDispatchOrder(orderId: string) {
    const provider: CourierChoice =
      selectedCourier[orderId] ??
      data.settings.store_config?.couriers?.primary_provider ??
      "shipmozo";
    setBusyOrderId(orderId);
    setOrderError(null);
    setOrderFeedback(null);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "dispatch", provider }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Failed to generate AWB & dispatch");
      }
      setOrderFeedback(
        `AWB manifested via ${provider.toUpperCase()} and courier expense posted to ledger.`
      );
      await onRefresh();
    } catch (err) {
      setOrderError(
        err instanceof Error ? err.message : "Courier dispatch failed"
      );
    } finally {
      setBusyOrderId(null);
    }
  }

  async function handleCreateCoupon(e: React.FormEvent) {
    e.preventDefault();
    setSavingCoupon(true);
    setCouponError(null);
    try {
      const parsedValue = Number(discountValue);
      const parsedMin = Number(minOrderInr || 0);
      if (!code.trim()) {
        throw new Error("Coupon code is required.");
      }
      if (!Number.isFinite(parsedValue) || parsedValue <= 0) {
        throw new Error("Discount value must be greater than zero.");
      }

      const res = await fetch("/api/admin/coupons", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: code.trim().toUpperCase(),
          description:
            description.trim() || "JIV FASHION Atelier Privilege Code",
          discount_type: discountType,
          discount_value: parsedValue,
          min_order_inr: Number.isFinite(parsedMin) ? parsedMin : 0,
          max_discount_inr: maxDiscountInr ? Number(maxDiscountInr) : null,
          usage_limit: usageLimit ? Number(usageLimit) : null,
          expires_at: expiresAt ? new Date(expiresAt).toISOString() : null,
          is_active: true,
        }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Failed to create coupon");
      }
      setCode("");
      setDescription("");
      setMaxDiscountInr("");
      setUsageLimit("");
      setExpiresAt("");
      setShowCouponForm(false);
      await onRefresh();
    } catch (err) {
      setCouponError(
        err instanceof Error ? err.message : "Failed to create coupon"
      );
    } finally {
      setSavingCoupon(false);
    }
  }

  async function handleToggleCoupon(coupon: Coupon) {
    setTogglingCouponId(coupon.id);
    setCouponError(null);
    try {
      const res = await fetch(`/api/admin/coupons/${coupon.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: !coupon.is_active }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Failed to toggle coupon");
      }
      await onRefresh();
    } catch (err) {
      setCouponError(
        err instanceof Error ? err.message : "Failed to update coupon"
      );
    } finally {
      setTogglingCouponId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-semibold tracking-[0.22em] text-[#874E2B] uppercase">
          Fulfilment &amp; Privilege Codes
        </p>
        <h2 className="mt-1 font-serif text-2xl font-medium text-[#2D2020] sm:text-3xl">
          Orders, Courier Dispatch &amp; Coupons
        </h2>
      </div>

      {/* Orders Management */}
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
                placeholder="Order #, client, AWB..."
                aria-label="Search orders"
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] pr-3 pl-9 text-xs text-[#2D2020] placeholder:text-[#695B53] focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as "all" | OrderStatus)
              }
              aria-label="Filter orders by status"
              className="min-h-10 border border-[#E7DED2] bg-[#FCF9F3] px-3 text-xs font-medium text-[#2D2020] uppercase focus:border-[#461D28] focus:outline-none"
            >
              <option value="all">All Statuses</option>
              {ORDER_STATUS_OPTIONS.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </div>
        </div>

        {orderFeedback ? (
          <div className="mt-4 border border-[#461D28]/30 bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#461D28]">
            {orderFeedback}
          </div>
        ) : null}
        {orderError ? (
          <div className="mt-4 border border-[#8C4A30] bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#31121B]">
            {orderError}
          </div>
        ) : null}

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[960px] border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-[#E7DED2] text-[10px] font-semibold tracking-[0.18em] text-[#695B53] uppercase">
                <th className="py-3 pr-3">Order</th>
                <th className="py-3 pr-3">Client &amp; Destination</th>
                <th className="py-3 pr-3">Sarees</th>
                <th className="py-3 pr-3 text-right">Total &amp; GST</th>
                <th className="py-3 pr-3">Order Status</th>
                <th className="py-3">Courier &amp; AWB Dispatch</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7DED2]/70">
              {filteredOrders.map((order) => {
                const defaultCourier: CourierChoice =
                  order.shipment?.provider &&
                  order.shipment.provider !== "manual"
                    ? order.shipment.provider
                    : data.settings.store_config?.couriers?.primary_provider ??
                      "shipmozo";
                const courierValue =
                  selectedCourier[order.id] ?? defaultCourier;
                const isBusy = busyOrderId === order.id;

                return (
                  <tr key={order.id} className="align-top hover:bg-[#FCF9F3]">
                    <td className="py-3.5 pr-3 whitespace-nowrap">
                      <p className="font-mono text-xs font-bold text-[#461D28]">
                        {order.order_number}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#695B53]">
                        {order.created_at.slice(0, 10)}
                      </p>
                      <span
                        className={`mt-1 inline-flex px-2 py-0.5 text-[10px] font-bold uppercase ${
                          order.payment_status === "captured"
                            ? "bg-[#F3EADD] text-[#461D28]"
                            : "border border-[#874E2B]/40 bg-[#FCF9F3] text-[#874E2B]"
                        }`}
                      >
                        Pay: {order.payment_status}
                      </span>
                    </td>

                    <td className="py-3.5 pr-3">
                      <p className="font-semibold text-[#2D2020]">
                        {order.customer_name}
                      </p>
                      <p className="text-xs text-[#695B53]">
                        {order.customer_phone} · {order.shipping_address.city},{" "}
                        {order.shipping_address.state}
                      </p>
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

                    <td className="py-3.5">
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
                                [order.id]: e.target.value as CourierChoice,
                              }))
                            }
                            aria-label={`Select courier for ${order.order_number}`}
                            className="min-h-10 border border-[#E7DED2] bg-white px-2.5 text-xs font-semibold text-[#2D2020] uppercase focus:border-[#461D28] focus:outline-none"
                          >
                            <option value="shipmozo">Shipmozo</option>
                            <option value="shiprocket">Shiprocket</option>
                            <option value="delhivery">Delhivery</option>
                            <option value="bluedart">BlueDart</option>
                          </select>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              void handleDispatchOrder(order.id);
                            }}
                            className="inline-flex min-h-10 items-center gap-1.5 border border-[#31121B] bg-[#461D28] px-3 py-2 text-[11px] font-bold tracking-[0.12em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#682D3D] disabled:opacity-50"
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
                    </td>
                  </tr>
                );
              })}
              {filteredOrders.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-8 text-center text-sm text-[#695B53]"
                  >
                    No orders match your search or status filter.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Coupons Management */}
      <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-3 border-b border-[#E7DED2] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center bg-[#F3EADD] text-[#874E2B]">
              <Tag className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[10px] font-semibold tracking-[0.2em] text-[#874E2B] uppercase">
                Client Privilege &amp; Bridal Codes
              </p>
              <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                Promotional Coupons ({data.coupons.length})
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setShowCouponForm((prev) => !prev);
              setCouponError(null);
            }}
            className="inline-flex min-h-10 items-center justify-center gap-2 border border-[#31121B] bg-[#461D28] px-4 py-2 text-xs font-bold tracking-[0.14em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#682D3D]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{showCouponForm ? "Close Form" : "Create Coupon"}</span>
          </button>
        </div>

        {couponError ? (
          <div className="mt-4 border border-[#8C4A30] bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#31121B]">
            {couponError}
          </div>
        ) : null}

        {showCouponForm ? (
          <form
            onSubmit={handleCreateCoupon}
            className="mt-5 space-y-4 border border-[#E7DED2] bg-[#FCF9F3] p-4 sm:p-5"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Coupon Code
                </label>
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="ATELIER10"
                  className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 font-mono text-sm uppercase focus:border-[#461D28] focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Description
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Private Trousseau Privilege — 10% off"
                  className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm focus:border-[#461D28] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Discount Type
                </label>
                <select
                  value={discountType}
                  onChange={(e) =>
                    setDiscountType(e.target.value as "percent" | "flat")
                  }
                  className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm focus:border-[#461D28] focus:outline-none"
                >
                  <option value="percent">Percent (%)</option>
                  <option value="flat">Flat (INR)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Value ({discountType === "percent" ? "%" : "INR"})
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                  className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm focus:border-[#461D28] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Min Order (INR)
                </label>
                <input
                  type="number"
                  min={0}
                  value={minOrderInr}
                  onChange={(e) => setMinOrderInr(e.target.value)}
                  className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm focus:border-[#461D28] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Max Discount Cap (Optional)
                </label>
                <input
                  type="number"
                  min={0}
                  value={maxDiscountInr}
                  onChange={(e) => setMaxDiscountInr(e.target.value)}
                  placeholder="8000"
                  className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm focus:border-[#461D28] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Usage Limit / Expiry
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="number"
                    min={1}
                    value={usageLimit}
                    onChange={(e) => setUsageLimit(e.target.value)}
                    placeholder="Limit"
                    className="min-h-10 w-full border border-[#E7DED2] bg-white px-2.5 text-xs focus:border-[#461D28] focus:outline-none"
                  />
                  <input
                    type="date"
                    value={expiresAt}
                    onChange={(e) => setExpiresAt(e.target.value)}
                    className="min-h-10 w-full border border-[#E7DED2] bg-white px-2 text-xs focus:border-[#461D28] focus:outline-none"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowCouponForm(false)}
                className="min-h-10 border border-[#E7DED2] bg-white px-4 py-2 text-xs font-semibold tracking-[0.14em] text-[#695B53] uppercase hover:border-[#461D28]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={savingCoupon}
                className="min-h-10 border border-[#31121B] bg-[#461D28] px-5 py-2 text-xs font-bold tracking-[0.14em] text-[#F8EDDA] uppercase hover:bg-[#682D3D] disabled:opacity-50"
              >
                {savingCoupon ? "Creating..." : "Publish Coupon"}
              </button>
            </div>
          </form>
        ) : null}

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-[#E7DED2] text-[10px] font-semibold tracking-[0.18em] text-[#695B53] uppercase">
                <th className="py-3 pr-3">Code</th>
                <th className="py-3 pr-3">Description</th>
                <th className="py-3 pr-3">Benefit</th>
                <th className="py-3 pr-3">Min Order</th>
                <th className="py-3 pr-3">Usage</th>
                <th className="py-3 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7DED2]/70">
              {data.coupons.map((coupon) => (
                <tr key={coupon.id} className="hover:bg-[#FCF9F3]">
                  <td className="py-3 pr-3 font-mono text-xs font-bold text-[#461D28]">
                    {coupon.code}
                  </td>
                  <td className="py-3 pr-3 text-xs text-[#2D2020]">
                    {coupon.description}
                  </td>
                  <td className="py-3 pr-3 font-semibold whitespace-nowrap text-[#874E2B] tabular-nums">
                    {coupon.discount_type === "percent"
                      ? `${coupon.discount_value}% OFF`
                      : `${formatINR(coupon.discount_value)} OFF`}
                    {coupon.max_discount_inr
                      ? ` (max ${formatINR(coupon.max_discount_inr)})`
                      : ""}
                  </td>
                  <td className="py-3 pr-3 whitespace-nowrap text-xs text-[#695B53] tabular-nums">
                    {formatINR(coupon.min_order_inr)}
                  </td>
                  <td className="py-3 pr-3 whitespace-nowrap text-xs text-[#695B53] tabular-nums">
                    {coupon.used_count}
                    {coupon.usage_limit ? ` / ${coupon.usage_limit}` : " / ∞"}
                  </td>
                  <td className="py-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      disabled={togglingCouponId === coupon.id}
                      onClick={() => {
                        void handleToggleCoupon(coupon);
                      }}
                      className={`inline-flex min-h-10 items-center px-3 py-1.5 text-[11px] font-bold tracking-[0.12em] uppercase transition-colors disabled:opacity-50 ${
                        coupon.is_active
                          ? "bg-[#461D28] text-[#F8EDDA] hover:bg-[#682D3D]"
                          : "border border-[#E7DED2] bg-[#FCF9F3] text-[#695B53] hover:border-[#461D28] hover:text-[#461D28]"
                      }`}
                    >
                      {togglingCouponId === coupon.id
                        ? "Updating..."
                        : coupon.is_active
                          ? "Active · Toggle"
                          : "Paused · Toggle"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
