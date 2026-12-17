"use client";

import Image from "next/image";
import {
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Eye,
  Globe,
  IndianRupee,
  Package,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  TrendingUp,
  Users,
  Wallet,
} from "lucide-react";
import type {
  AdminDashboardPayload,
  AnalyticsWindowDays,
} from "@/lib/admin/analytics";
import { formatINR } from "@/lib/utils";
import { Card } from "@/components/ui/card";

export interface AdminOverviewSectionProps {
  data: AdminDashboardPayload;
  onNavigate?: (sectionId: string) => void;
  onRefresh?: () => Promise<void>;
}

export function AdminOverviewSection({
  data,
  onNavigate,
  onRefresh,
}: AdminOverviewSectionProps) {
  const { kpis, gstSummary, orders, topProducts30d, lowStockVariants } = data;

  const recentOrders = [...orders]
    .sort(
      (a, b) =>
        new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    )
    .slice(0, 8);

  const operationalCards = [
    {
      label: "Today's orders",
      value: kpis.todaysOrdersCount.toLocaleString("en-IN"),
      sub: `${kpis.pendingOrdersCount} pending fulfilment`,
      icon: ShoppingBag,
      tone: "bg-[#461D28] text-[#F8EDDA]",
    },
    {
      label: "Pending COD (to be collected)",
      value: formatINR(kpis.pendingCodInr),
      sub: `${kpis.pendingCodCount} ${
        kpis.pendingCodCount === 1 ? "COD order" : "COD orders"
      } awaiting collection`,
      icon: Wallet,
      tone: "bg-[#F3EADD] text-[#874E2B] border border-[#E7DED2]",
    },
    {
      label: "Delivered (30 days)",
      value: kpis.delivered30dCount.toLocaleString("en-IN"),
      sub: `${kpis.paidOrdersCount} total active & paid orders`,
      icon: CheckCircle2,
      tone: "bg-[#F3EADD] text-[#461D28] border border-[#E7DED2]",
    },
    {
      label: "RTO rate (30 days)",
      value: `${kpis.rtoRate30dPct.toFixed(1)}%`,
      sub: `${lowStockVariants.length} low-stock SKUs watched`,
      icon: RotateCcw,
      tone: "bg-[#F3EADD] text-[#8C4A30] border border-[#E7DED2]",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.22em] text-[#874E2B] uppercase">
            Atelier Command Center
          </p>
          <h2 className="mt-1 font-serif text-2xl font-medium text-[#2D2020] sm:text-3xl">
            Store Overview &amp; Fulfilment Pulse
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onRefresh ? (
            <button
              type="button"
              onClick={() => {
                void onRefresh();
              }}
              className="inline-flex min-h-10 items-center justify-center gap-2 border border-[#E7DED2] bg-white px-4 py-2 text-xs font-semibold tracking-[0.14em] text-[#461D28] uppercase transition-colors hover:border-[#461D28] hover:bg-[#F3EADD]"
            >
              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sync Snapshot</span>
            </button>
          ) : null}
          {onNavigate ? (
            <button
              type="button"
              onClick={() => onNavigate("analytics")}
              className="inline-flex min-h-10 items-center justify-center gap-1.5 border border-[#31121B] bg-[#461D28] px-4 py-2 text-xs font-bold tracking-[0.14em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B]"
            >
              <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>View Analytics</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* 4 Primary Operational Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {operationalCards.map((card) => {
          const Icon = card.icon;
          return (
            <Card
              key={card.label}
              className="flex flex-col justify-between border-[#E7DED2] bg-white p-5 shadow-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="text-[10px] font-semibold tracking-[0.18em] text-[#695B53] uppercase">
                  {card.label}
                </span>
                <span
                  className={`inline-flex h-9 w-9 shrink-0 items-center justify-center ${card.tone}`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-3 font-serif text-2xl font-semibold text-[#31121B] tabular-nums sm:text-3xl">
                {card.value}
              </p>
              <p className="mt-2 border-t border-[#E7DED2] pt-2.5 text-xs font-medium text-[#874E2B]">
                {card.sub}
              </p>
            </Card>
          );
        })}
      </div>

      {/* Gross Revenue & Net Profit Summary */}
      <div className="grid grid-cols-1 gap-4 border border-[#E7DED2] bg-[#F3EADD]/65 p-5 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <p className="text-[10px] font-semibold tracking-[0.18em] text-[#695B53] uppercase">
            Gross Revenue
          </p>
          <p className="mt-1 font-serif text-2xl font-semibold text-[#31121B] tabular-nums">
            {formatINR(kpis.grossRevenueInr)}
          </p>
          <p className="mt-0.5 text-xs text-[#695B53]">
            Taxable sales {formatINR(kpis.netTaxableSalesInr)}
          </p>
        </div>

        <div>
          <p className="text-[10px] font-semibold tracking-[0.18em] text-[#695B53] uppercase">
            Net Profit
          </p>
          <p className="mt-1 font-serif text-2xl font-semibold text-[#461D28] tabular-nums">
            {formatINR(kpis.netProfitInr)}
          </p>
          <p className="mt-0.5 text-xs font-semibold text-[#874E2B]">
            {kpis.netProfitPct.toFixed(1)}% net margin · Gross{" "}
            {kpis.grossMarginPct.toFixed(1)}%
          </p>
        </div>

        <div>
          <p className="text-[10px] font-semibold tracking-[0.18em] text-[#695B53] uppercase">
            Avg Order Value (AOV)
          </p>
          <p className="mt-1 font-serif text-2xl font-semibold text-[#2D2020] tabular-nums">
            {formatINR(kpis.avgOrderValueInr)}
          </p>
          <p className="mt-0.5 text-xs text-[#695B53]">
            Handloom COGS {formatINR(kpis.cogsInr)}
          </p>
        </div>

        <div>
          <p className="text-[10px] font-semibold tracking-[0.18em] text-[#695B53] uppercase">
            Net GST Payable
          </p>
          <p className="mt-1 font-serif text-2xl font-semibold text-[#2D2020] tabular-nums">
            {formatINR(gstSummary.netGstPayableInr)}
          </p>
          <p className="mt-0.5 text-xs text-[#695B53]">
            Output {formatINR(gstSummary.totalOutputGstInr)} · ITC{" "}
            {formatINR(gstSummary.inputTaxCreditInr)}
          </p>
        </div>
      </div>

      {/* Recent Orders & Top Products (30 days) */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Recent Orders Table */}
        <Card className="min-w-0 border-[#E7DED2] bg-white p-5 sm:p-6 xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7DED2] pb-4">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-10 w-10 items-center justify-center bg-[#461D28] text-[#F8EDDA]">
                <Package className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[10px] font-semibold tracking-[0.2em] text-[#874E2B] uppercase">
                  Live Fulfilment Queue
                </p>
                <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                  Recent Orders
                </h3>
              </div>
            </div>
            {onNavigate ? (
              <button
                type="button"
                onClick={() => onNavigate("orders")}
                className="inline-flex min-h-10 items-center gap-1 border border-[#E7DED2] bg-[#FCF9F3] px-3 text-xs font-semibold tracking-[0.12em] text-[#461D28] uppercase hover:border-[#461D28] hover:bg-[#F3EADD]"
              >
                <span>Manage All Orders</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[480px] xl:min-w-full border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[#E7DED2] text-[10px] font-semibold tracking-[0.16em] text-[#695B53] uppercase">
                  <th className="py-3 pr-3">Order</th>
                  <th className="py-3 pr-3">Client</th>
                  <th className="py-3 pr-3">Payment</th>
                  <th className="py-3 pr-3">Status</th>
                  <th className="py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7DED2]/70">
                {recentOrders.map((order) => {
                  const payMode =
                    order.payment_method === "cod"
                      ? "COD"
                      : order.payment_method === "upi_prepaid"
                        ? "UPI Prepaid"
                        : "Razorpay";

                  return (
                    <tr key={order.id} className="hover:bg-[#FCF9F3]">
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <p className="font-mono text-xs font-bold text-[#461D28]">
                          {order.order_number}
                        </p>
                        <p className="text-[11px] text-[#695B53]">
                          {order.created_at.slice(0, 10)}
                        </p>
                      </td>
                      <td className="py-3 pr-3">
                        <p className="font-medium text-[#2D2020]">
                          {order.customer_name}
                        </p>
                        <p className="text-[11px] text-[#695B53]">
                          {order.shipping_address.city},{" "}
                          {order.shipping_address.state}
                        </p>
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <span
                          className={`inline-flex px-2 py-0.5 text-[10px] font-bold uppercase ${
                            order.payment_method === "cod"
                              ? "border border-[#874E2B]/40 bg-[#F3EADD] text-[#874E2B]"
                              : "bg-[#FCF9F3] text-[#461D28]"
                          }`}
                        >
                          {payMode}
                        </span>
                      </td>
                      <td className="py-3 pr-3 whitespace-nowrap">
                        <span className="border border-[#E7DED2] bg-white px-2 py-0.5 text-[10px] font-bold tracking-[0.1em] text-[#2D2020] uppercase">
                          {order.order_status}
                        </span>
                      </td>
                      <td className="py-3 text-right font-serif text-base font-semibold whitespace-nowrap text-[#31121B] tabular-nums">
                        {formatINR(order.total_inr)}
                      </td>
                    </tr>
                  );
                })}
                {recentOrders.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-8 text-center text-sm text-[#695B53]"
                    >
                      No orders recorded yet.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Top Products (30 days) */}
        <Card className="min-w-0 border-[#E7DED2] bg-white p-5 sm:p-6 xl:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7DED2] pb-4">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-10 w-10 items-center justify-center bg-[#F3EADD] text-[#874E2B]">
                <TrendingUp className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[10px] font-semibold tracking-[0.2em] text-[#874E2B] uppercase">
                  Merchandising Leaders
                </p>
                <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                  Top Products (30 days)
                </h3>
              </div>
            </div>
            {onNavigate ? (
              <button
                type="button"
                onClick={() => onNavigate("products")}
                className="inline-flex min-h-10 items-center gap-1 border border-[#E7DED2] bg-[#FCF9F3] px-3 text-xs font-semibold tracking-[0.12em] text-[#461D28] uppercase hover:border-[#461D28] hover:bg-[#F3EADD]"
              >
                <span>Catalog</span>
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[340px] xl:min-w-full border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[#E7DED2] text-[10px] font-semibold tracking-[0.16em] text-[#695B53] uppercase">
                  <th className="py-3 pr-3">Saree</th>
                  <th className="py-3 pr-3 text-right">Units</th>
                  <th className="py-3 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7DED2]/70">
                {topProducts30d.map((item) => (
                  <tr key={item.productId} className="hover:bg-[#FCF9F3]">
                    <td className="py-3 pr-3">
                      <div className="flex items-center gap-3">
                        <div className="relative h-12 w-10 shrink-0 overflow-hidden border border-[#E7DED2] bg-[#F3EADD]">
                          {item.imageUrl ? (
                            <Image
                              src={item.imageUrl}
                              alt={item.title}
                              fill
                              unoptimized
                              sizes="40px"
                              className="object-cover"
                            />
                          ) : null}
                        </div>
                        <div className="min-w-0 max-w-[170px] sm:max-w-[200px]">
                          <p className="truncate font-medium text-[#2D2020]">
                            {item.title}
                          </p>
                          <p className="truncate text-[11px] text-[#695B53]">
                            {item.collectionName} · {item.sku}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 pr-3 text-right font-semibold whitespace-nowrap text-[#461D28] tabular-nums">
                      {item.unitsSold}
                    </td>
                    <td className="py-3 text-right font-serif text-base font-semibold whitespace-nowrap text-[#31121B] tabular-nums">
                      {formatINR(item.revenueInr)}
                    </td>
                  </tr>
                ))}
                {topProducts30d.length === 0 ? (
                  <tr>
                    <td
                      colSpan={3}
                      className="py-8 text-center text-sm text-[#695B53]"
                    >
                      No product sales recorded in the last 30 days.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}

export interface AdminAnalyticsSectionProps {
  data: AdminDashboardPayload;
  onChangeDays: (days: AnalyticsWindowDays) => void | Promise<void>;
  loadingDays?: boolean;
}

const WINDOW_OPTIONS: readonly AnalyticsWindowDays[] = [7, 30, 60];

export function AdminAnalyticsSection({
  data,
  onChangeDays,
  loadingDays = false,
}: AdminAnalyticsSectionProps) {
  const { windowAnalytics, funnel } = data;
  const activeDays = windowAnalytics?.days ?? data.analyticsDays ?? 30;

  const metricCards = [
    {
      label: "Visitors",
      value: windowAnalytics.visitors.toLocaleString("en-IN"),
      sub: `Unique sessions (${activeDays}d)`,
      icon: Users,
    },
    {
      label: "Orders",
      value: windowAnalytics.ordersCount.toLocaleString("en-IN"),
      sub: `Window revenue ${formatINR(windowAnalytics.revenueInr)}`,
      icon: ShoppingBag,
    },
    {
      label: "Conversion rate",
      value: `${windowAnalytics.conversionRatePct.toFixed(1)}%`,
      sub: `${funnel.addToBag} bag adds · ${funnel.beginCheckout} checkouts`,
      icon: TrendingUp,
    },
    {
      label: "Order value (AOV)",
      value: formatINR(windowAnalytics.avgOrderValueInr),
      sub: `Last ${activeDays} days average`,
      icon: IndianRupee,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.22em] text-[#874E2B] uppercase">
            Traffic &amp; Attribution Telemetry
          </p>
          <h2 className="mt-1 font-serif text-2xl font-medium text-[#2D2020] sm:text-3xl">
            Storefront Analytics
          </h2>
        </div>

        {/* Last 7 / 30 / 60 Days Filter Pills */}
        <div
          role="group"
          aria-label="Analytics timeframe"
          className="inline-flex border border-[#E7DED2] bg-white p-1"
        >
          {WINDOW_OPTIONS.map((days) => {
            const isActive = activeDays === days;
            return (
              <button
                key={days}
                type="button"
                disabled={loadingDays}
                aria-pressed={isActive}
                onClick={() => {
                  void onChangeDays(days);
                }}
                className={`min-h-10 px-4 py-2 text-xs font-bold tracking-[0.12em] uppercase transition-colors disabled:opacity-60 ${
                  isActive
                    ? "bg-[#461D28] text-[#F8EDDA]"
                    : "bg-transparent text-[#695B53] hover:bg-[#F3EADD] hover:text-[#461D28]"
                }`}
              >
                Last {days} Days
              </button>
            );
          })}
        </div>
      </div>

      {/* 4 Window Analytics Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {metricCards.map((card) => {
          const Icon = card.icon;
          return (
            <Card
              key={card.label}
              className="border-[#E7DED2] bg-white p-5 shadow-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <span className="text-[10px] font-semibold tracking-[0.18em] text-[#695B53] uppercase">
                  {card.label}
                </span>
                <span className="inline-flex h-9 w-9 items-center justify-center border border-[#E7DED2] bg-[#F3EADD] text-[#461D28]">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
              </div>
              <p className="mt-3 font-serif text-2xl font-semibold text-[#31121B] tabular-nums sm:text-3xl">
                {card.value}
              </p>
              <p className="mt-2 border-t border-[#E7DED2] pt-2.5 text-xs text-[#695B53]">
                {card.sub}
              </p>
            </Card>
          );
        })}
      </div>

      {/* Where visitors come from */}
      <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7DED2] pb-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center bg-[#461D28] text-[#F8EDDA]">
              <Globe className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[10px] font-semibold tracking-[0.2em] text-[#874E2B] uppercase">
                UTM, Ad Click IDs &amp; Referrals
              </p>
              <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                Where visitors come from
              </h3>
            </div>
          </div>
          <span className="border border-[#E7DED2] bg-[#F3EADD] px-3 py-1 text-xs font-bold tracking-[0.12em] text-[#461D28] uppercase">
            Last {activeDays} Days
          </span>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-[#E7DED2] text-[10px] font-semibold tracking-[0.16em] text-[#695B53] uppercase">
                <th className="py-3 pr-3">UTM Source / Medium / Campaign</th>
                <th className="py-3 pr-3">Ads Click IDs</th>
                <th className="py-3 pr-3">Referring Site</th>
                <th className="py-3 pr-3 text-right">Visitors</th>
                <th className="py-3 pr-3 text-right">Orders</th>
                <th className="py-3 text-right">Revenue</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7DED2]/70">
              {windowAnalytics.trafficSources.map((src, idx) => (
                <tr
                  key={`${src.source}-${src.medium}-${src.campaign}-${idx}`}
                  className="hover:bg-[#FCF9F3]"
                >
                  <td className="py-3 pr-3">
                    <p className="font-semibold text-[#2D2020]">
                      {src.source || "direct"}{" "}
                      <span className="font-normal text-[#695B53]">
                        / {src.medium || "none"}
                      </span>
                    </p>
                    <p className="text-[11px] text-[#874E2B]">
                      {src.campaign || "untagged"}
                    </p>
                  </td>
                  <td className="py-3 pr-3">
                    <span className="border border-[#E7DED2] bg-[#FCF9F3] px-2 py-0.5 font-mono text-[11px] text-[#461D28]">
                      {src.clickIdTag || "—"}
                    </span>
                  </td>
                  <td className="py-3 pr-3 text-xs text-[#695B53]">
                    {src.referrer || "Direct / Bookmark"}
                  </td>
                  <td className="py-3 pr-3 text-right font-semibold text-[#2D2020] tabular-nums">
                    {src.visitors.toLocaleString("en-IN")}
                  </td>
                  <td className="py-3 pr-3 text-right font-semibold text-[#461D28] tabular-nums">
                    {src.orders.toLocaleString("en-IN")}
                  </td>
                  <td className="py-3 text-right font-serif text-base font-semibold text-[#31121B] tabular-nums">
                    {formatINR(src.revenueInr)}
                  </td>
                </tr>
              ))}
              {windowAnalytics.trafficSources.length === 0 ? (
                <tr>
                  <td
                    colSpan={6}
                    className="py-8 text-center text-sm text-[#695B53]"
                  >
                    No traffic attribution events recorded for this window.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Most viewed products */}
      <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7DED2] pb-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center bg-[#F3EADD] text-[#874E2B]">
              <Eye className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[10px] font-semibold tracking-[0.2em] text-[#874E2B] uppercase">
                Saree Discovery Interest
              </p>
              <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                Most viewed products
              </h3>
            </div>
          </div>
          <span className="text-xs font-medium text-[#695B53]">
            Top {windowAnalytics.mostViewedProducts.length} sarees in last{" "}
            {activeDays} days
          </span>
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[600px] border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-[#E7DED2] text-[10px] font-semibold tracking-[0.16em] text-[#695B53] uppercase">
                <th className="py-3 pr-3">Product</th>
                <th className="py-3 pr-3">Collection</th>
                <th className="py-3 pr-3 text-right">Product Views</th>
                <th className="py-3 pr-3 text-right">Added to Bag</th>
                <th className="py-3 text-right">Purchases</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7DED2]/70">
              {windowAnalytics.mostViewedProducts.map((prod) => (
                <tr key={prod.productId} className="hover:bg-[#FCF9F3]">
                  <td className="py-3 pr-3">
                    <div className="flex items-center gap-3">
                      <div className="relative h-12 w-10 shrink-0 overflow-hidden border border-[#E7DED2] bg-[#F3EADD]">
                        {prod.imageUrl ? (
                          <Image
                            src={prod.imageUrl}
                            alt={prod.title}
                            fill
                            unoptimized
                            sizes="40px"
                            className="object-cover"
                          />
                        ) : null}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate font-medium text-[#2D2020]">
                          {prod.title}
                        </p>
                        <p className="truncate font-mono text-[11px] text-[#695B53]">
                          /{prod.slug}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 pr-3 text-xs text-[#695B53]">
                    {prod.collectionName}
                  </td>
                  <td className="py-3 pr-3 text-right font-semibold text-[#2D2020] tabular-nums">
                    {prod.views.toLocaleString("en-IN")}
                  </td>
                  <td className="py-3 pr-3 text-right font-semibold text-[#874E2B] tabular-nums">
                    {prod.addToBag.toLocaleString("en-IN")}
                  </td>
                  <td className="py-3 text-right font-bold text-[#461D28] tabular-nums">
                    {prod.purchases.toLocaleString("en-IN")}
                  </td>
                </tr>
              ))}
              {windowAnalytics.mostViewedProducts.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="py-8 text-center text-sm text-[#695B53]"
                  >
                    No product views recorded in this timeframe.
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
