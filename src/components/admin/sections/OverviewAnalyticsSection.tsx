"use client";

import Image from "next/image";
import {
  Activity,
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  CreditCard,
  Eye,
  Filter,
  Globe,
  IndianRupee,
  Laptop,
  MapPin,
  Package,
  RefreshCw,
  RotateCcw,
  ShoppingBag,
  Smartphone,
  Tablet,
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
  const {
    kpis,
    gstSummary,
    orders,
    topProducts30d,
    lowStockVariants,
    windowAnalytics,
  } = data;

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

      {/* Live Website Visitors & Conversion to Order Pulse */}
      <Card className="border-[#E7DED2] bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7DED2] pb-3.5">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center bg-[#461D28] text-[#F8EDDA]">
              <Users className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[10px] font-semibold tracking-[0.2em] text-[#874E2B] uppercase">
                Origin Real Storefront Traffic (Bots &amp; Admin Excluded)
              </p>
              <h3 className="font-serif text-lg font-medium text-[#2D2020]">
                Website Visitors &amp; Visitor-to-Order Conversion
              </h3>
            </div>
          </div>
          {onNavigate ? (
            <button
              type="button"
              onClick={() => onNavigate("analytics")}
              className="inline-flex min-h-9 cursor-pointer items-center gap-1 border border-[#E7DED2] bg-[#FCF9F3] px-3 text-xs font-semibold tracking-[0.1em] text-[#461D28] uppercase hover:border-[#461D28] hover:bg-[#F3EADD]"
            >
              <span>Full Funnel &amp; Sources</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
          <div>
            <p className="text-[10px] font-semibold tracking-[0.16em] text-[#695B53] uppercase">
              Today&apos;s Visitors
            </p>
            <p className="mt-1 font-serif text-2xl font-semibold text-[#31121B] tabular-nums">
              {windowAnalytics.todayVisitors.toLocaleString("en-IN")}
            </p>
            <p className="mt-0.5 text-[11px] text-[#695B53]">
              {windowAnalytics.todayOrders} orders today ({windowAnalytics.todayConversionPct.toFixed(1)}%)
            </p>
          </div>

          <div>
            <p className="text-[10px] font-semibold tracking-[0.16em] text-[#695B53] uppercase">
              Original Visitors ({windowAnalytics.days}d)
            </p>
            <p className="mt-1 font-serif text-2xl font-semibold text-[#461D28] tabular-nums">
              {windowAnalytics.visitors.toLocaleString("en-IN")}
            </p>
            <p className="mt-0.5 text-[11px] text-[#695B53]">
              {windowAnalytics.sessions.toLocaleString("en-IN")} sessions · {windowAnalytics.pageViews.toLocaleString("en-IN")} views
            </p>
          </div>

          <div>
            <p className="text-[10px] font-semibold tracking-[0.16em] text-[#695B53] uppercase">
              Visitor → Order Conversion
            </p>
            <p className="mt-1 font-serif text-2xl font-semibold text-[#874E2B] tabular-nums">
              {windowAnalytics.conversionRatePct.toFixed(1)}%
            </p>
            <p className="mt-0.5 text-[11px] text-[#695B53]">
              {windowAnalytics.ordersCount} converted orders
            </p>
          </div>

          <div>
            <p className="text-[10px] font-semibold tracking-[0.16em] text-[#695B53] uppercase">
              New vs Returning
            </p>
            <p className="mt-1 font-serif text-2xl font-semibold text-[#2D2020] tabular-nums">
              {windowAnalytics.newVisitors} / {windowAnalytics.returningVisitors}
            </p>
            <p className="mt-0.5 text-[11px] text-[#695B53]">
              Unique original visitors
            </p>
          </div>

          <div>
            <p className="text-[10px] font-semibold tracking-[0.16em] text-[#695B53] uppercase">
              Bag → Checkout Rate
            </p>
            <p className="mt-1 font-serif text-2xl font-semibold text-[#2D2020] tabular-nums">
              {windowAnalytics.windowFunnel.bagToCheckoutPct.toFixed(1)}%
            </p>
            <p className="mt-0.5 text-[11px] text-[#695B53]">
              {windowAnalytics.windowFunnel.addToBagVisitors} bag · {windowAnalytics.windowFunnel.beginCheckoutVisitors} checkouts
            </p>
          </div>
        </div>
      </Card>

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
  const { windowAnalytics, collectionBreakdown } = data;
  const activeDays = windowAnalytics?.days ?? data.analyticsDays ?? 30;
  const { windowFunnel } = windowAnalytics;

  const metricCards = [
    {
      label: "Website Visitors (Origin)",
      value: windowAnalytics.visitors.toLocaleString("en-IN"),
      sub: `${windowAnalytics.sessions.toLocaleString("en-IN")} sessions · ${windowAnalytics.pageViews.toLocaleString("en-IN")} page views`,
      icon: Users,
    },
    {
      label: "Orders Converted",
      value: windowAnalytics.ordersCount.toLocaleString("en-IN"),
      sub: `Today: ${windowAnalytics.todayVisitors} visitors → ${windowAnalytics.todayOrders} orders`,
      icon: ShoppingBag,
    },
    {
      label: "Visitor → Order Conversion",
      value: `${windowAnalytics.conversionRatePct.toFixed(1)}%`,
      sub: `${windowFunnel.checkoutAbandonmentPct.toFixed(1)}% checkout abandonment`,
      icon: TrendingUp,
    },
    {
      label: "Order Value (AOV)",
      value: formatINR(windowAnalytics.avgOrderValueInr),
      sub: `Revenue ${formatINR(windowAnalytics.revenueInr)} (${activeDays}d)`,
      icon: IndianRupee,
    },
  ];

  const funnelStages = [
    {
      label: "1. Website Visitors (Unique Humans)",
      count: windowFunnel.visitors,
      pctOfVisitors: windowFunnel.visitors > 0 ? 100 : 0,
      note: `${windowAnalytics.newVisitors} new · ${windowAnalytics.returningVisitors} returning`,
    },
    {
      label: "2. Viewed Saree Details",
      count: windowFunnel.productViewVisitors,
      pctOfVisitors:
        windowFunnel.visitors > 0
          ? Math.min(
              100,
              Number(
                ((windowFunnel.productViewVisitors / windowFunnel.visitors) * 100).toFixed(1)
              )
            )
          : 0,
      note: `${windowFunnel.viewToBagPct.toFixed(1)}% view → bag rate`,
    },
    {
      label: "3. Added Saree to Bag",
      count: windowFunnel.addToBagVisitors,
      pctOfVisitors:
        windowFunnel.visitors > 0
          ? Math.min(
              100,
              Number(
                ((windowFunnel.addToBagVisitors / windowFunnel.visitors) * 100).toFixed(1)
              )
            )
          : 0,
      note: `${windowFunnel.bagToCheckoutPct.toFixed(1)}% bag → checkout rate`,
    },
    {
      label: "4. Initiated Checkout",
      count: windowFunnel.beginCheckoutVisitors,
      pctOfVisitors:
        windowFunnel.visitors > 0
          ? Math.min(
              100,
              Number(
                ((windowFunnel.beginCheckoutVisitors / windowFunnel.visitors) * 100).toFixed(1)
              )
            )
          : 0,
      note: `${windowFunnel.checkoutToOrderPct.toFixed(1)}% checkout → order completion`,
    },
    {
      label: "5. Completed Paid / Confirmed Orders",
      count: windowFunnel.ordersCompleted,
      pctOfVisitors: windowAnalytics.conversionRatePct,
      note: `Overall visitor-to-order conversion`,
    },
  ];

  const recentDaily = windowAnalytics.dailyTrend.slice(-14);
  const maxDailyVisitors = Math.max(
    1,
    ...recentDaily.map((d) => Math.max(d.visitors, d.orders))
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.22em] text-[#874E2B] uppercase">
            Real Origin Visitors, Conversion &amp; Attribution
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h2 className="font-serif text-2xl font-medium text-[#2D2020] sm:text-3xl">
              Storefront Analytics
            </h2>
            <span className="border border-[#461D28]/25 bg-[#F3EADD] px-2.5 py-0.5 text-[10px] font-bold tracking-[0.12em] text-[#461D28] uppercase">
              Live Original Users (No Demo / No Bots)
            </span>
          </div>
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

      {/* Visitor → Order Conversion Funnel & Daily Visitors/Orders Trend */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <Card className="border-[#E7DED2] bg-white p-5 sm:p-6 xl:col-span-6">
          <div className="flex items-center justify-between gap-3 border-b border-[#E7DED2] pb-4">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-10 w-10 items-center justify-center bg-[#461D28] text-[#F8EDDA]">
                <Filter className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[10px] font-semibold tracking-[0.2em] text-[#874E2B] uppercase">
                  Shopper Journey Drop-Off
                </p>
                <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                  Visitor → Order Conversion Funnel
                </h3>
              </div>
            </div>
            <span className="border border-[#E7DED2] bg-[#FCF9F3] px-2.5 py-1 text-xs font-bold text-[#461D28] tabular-nums">
              {windowAnalytics.conversionRatePct.toFixed(1)}% Total Conv.
            </span>
          </div>

          <div className="mt-4 space-y-4">
            {funnelStages.map((stage) => (
              <div key={stage.label} className="space-y-1.5">
                <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#2D2020]">
                    {stage.label}
                  </span>
                  <span className="font-mono text-xs font-bold text-[#461D28] tabular-nums">
                    {stage.count.toLocaleString("en-IN")} ({stage.pctOfVisitors.toFixed(1)}%)
                  </span>
                </div>
                <div className="h-2.5 w-full overflow-hidden bg-[#F3EADD]">
                  <div
                    className="h-full bg-[#461D28] transition-all duration-500"
                    style={{ width: `${Math.max(stage.count > 0 ? 3 : 0, Math.min(100, stage.pctOfVisitors))}%` }}
                  />
                </div>
                <p className="text-[11px] text-[#695B53]">{stage.note}</p>
              </div>
            ))}
          </div>
        </Card>

        <Card className="border-[#E7DED2] bg-white p-5 sm:p-6 xl:col-span-6">
          <div className="flex items-center justify-between gap-3 border-b border-[#E7DED2] pb-4">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-10 w-10 items-center justify-center bg-[#F3EADD] text-[#874E2B]">
                <Activity className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[10px] font-semibold tracking-[0.2em] text-[#874E2B] uppercase">
                  IST Daily Trajectory
                </p>
                <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                  Daily Website Visitors vs Orders
                </h3>
              </div>
            </div>
            <span className="text-xs text-[#695B53]">
              {recentDaily.length} active days
            </span>
          </div>

          {recentDaily.length === 0 ? (
            <div className="py-12 text-center text-sm text-[#695B53]">
              Waiting for real storefront visitor sessions in the selected {activeDays}-day window.
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              <div className="flex h-36 items-end gap-1.5 border-b border-[#E7DED2] pb-2">
                {recentDaily.map((day) => {
                  const visHeightPct = Math.round(
                    (day.visitors / maxDailyVisitors) * 100
                  );
                  const ordHeightPct = Math.round(
                    (day.orders / maxDailyVisitors) * 100
                  );
                  return (
                    <div
                      key={day.date}
                      title={`${day.date}: ${day.visitors} visitors, ${day.orders} orders (${day.conversionPct}%)`}
                      className="flex flex-1 flex-col items-center justify-end gap-1 h-full"
                    >
                      <div className="flex w-full items-end justify-center gap-0.5 h-28">
                        <div
                          className="w-2.5 bg-[#874E2B]/75 transition-all"
                          style={{ height: `${Math.max(day.visitors > 0 ? 8 : 2, visHeightPct)}%` }}
                        />
                        <div
                          className="w-2.5 bg-[#461D28] transition-all"
                          style={{ height: `${Math.max(day.orders > 0 ? 10 : 0, ordHeightPct)}%` }}
                        />
                      </div>
                      <span className="font-mono text-[9px] text-[#695B53]">
                        {day.date.slice(5)}
                      </span>
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center justify-between text-[11px] text-[#695B53]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 bg-[#874E2B]/75" />
                  Visitors
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 bg-[#461D28]" />
                  Orders ({formatINR(windowAnalytics.revenueInr)} total)
                </span>
              </div>

              <div className="max-h-40 overflow-y-auto border-t border-[#E7DED2] pt-2">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="text-[10px] font-semibold text-[#695B53] uppercase">
                      <th className="py-1.5">Date</th>
                      <th className="py-1.5 text-right">Visitors</th>
                      <th className="py-1.5 text-right">Views</th>
                      <th className="py-1.5 text-right">Orders</th>
                      <th className="py-1.5 text-right">Conv %</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E7DED2]/60">
                    {[...recentDaily].reverse().map((day) => (
                      <tr key={`row-${day.date}`}>
                        <td className="py-1.5 font-mono text-[11px] text-[#2D2020]">
                          {day.date}
                        </td>
                        <td className="py-1.5 text-right font-semibold tabular-nums">
                          {day.visitors}
                        </td>
                        <td className="py-1.5 text-right text-[#695B53] tabular-nums">
                          {day.pageViews}
                        </td>
                        <td className="py-1.5 text-right font-bold text-[#461D28] tabular-nums">
                          {day.orders}
                        </td>
                        <td className="py-1.5 text-right font-mono text-[11px] text-[#874E2B] tabular-nums">
                          {day.conversionPct.toFixed(1)}%
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* Key Shopper Intelligence: Device Split, Top Cities/States, Payment Mix */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="border-[#E7DED2] bg-white p-5">
          <h3 className="font-serif text-lg font-medium text-[#2D2020]">
            Device Breakdown
          </h3>
          <p className="text-xs text-[#695B53]">
            Where original shoppers browse your sarees
          </p>
          <div className="mt-4 space-y-3">
            {windowAnalytics.deviceBreakdown.map((dev) => {
              const DevIcon =
                dev.device === "mobile"
                  ? Smartphone
                  : dev.device === "tablet"
                    ? Tablet
                    : Laptop;
              return (
                <div key={dev.device} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#2D2020]">
                      <DevIcon className="h-3.5 w-3.5 text-[#874E2B]" aria-hidden="true" />
                      {dev.label}
                    </span>
                    <span className="font-mono font-bold text-[#461D28] tabular-nums">
                      {dev.visitors} ({dev.sharePct.toFixed(1)}%)
                    </span>
                  </div>
                  <div className="h-2 w-full bg-[#F3EADD]">
                    <div
                      className="h-full bg-[#461D28]"
                      style={{ width: `${dev.sharePct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>

          <div className="mt-5 border-t border-[#E7DED2] pt-3">
            <p className="text-[10px] font-semibold tracking-[0.16em] text-[#695B53] uppercase">
              Top Visited Storefront Pages
            </p>
            <div className="mt-2 space-y-1.5">
              {windowAnalytics.topLandingPages.length === 0 ? (
                <p className="text-xs text-[#695B53]">No page views recorded yet.</p>
              ) : (
                windowAnalytics.topLandingPages.slice(0, 5).map((p) => (
                  <div
                    key={p.path}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className="truncate font-mono text-[11px] text-[#2D2020]">
                      {p.path}
                    </span>
                    <span className="shrink-0 font-semibold text-[#461D28] tabular-nums">
                      {p.visitors} visitors ({p.views} views)
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </Card>

        <Card className="border-[#E7DED2] bg-white p-5">
          <div className="flex items-center gap-2">
            <MapPin className="h-4 w-4 text-[#874E2B]" aria-hidden="true" />
            <h3 className="font-serif text-lg font-medium text-[#2D2020]">
              Top Cities &amp; States
            </h3>
          </div>
          <p className="text-xs text-[#695B53]">
            Visitor locations &amp; order demand by region
          </p>
          <div className="mt-4 space-y-2.5">
            {windowAnalytics.topLocations.length === 0 ? (
              <p className="py-6 text-center text-xs text-[#695B53]">
                Regional breakdown populates as live shoppers browse and order.
              </p>
            ) : (
              windowAnalytics.topLocations.map((loc) => (
                <div
                  key={loc.location}
                  className="flex items-center justify-between border-b border-[#E7DED2]/60 pb-2 text-xs last:border-b-0"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#2D2020]">
                      {loc.location}
                    </p>
                    <p className="text-[11px] text-[#695B53]">
                      {loc.visitors} visitors · {loc.orders} orders
                    </p>
                  </div>
                  <span className="shrink-0 font-serif text-sm font-semibold text-[#31121B] tabular-nums">
                    {formatINR(loc.revenueInr)}
                  </span>
                </div>
              ))
            )}
          </div>
        </Card>

        <Card className="border-[#E7DED2] bg-white p-5">
          <div className="flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-[#874E2B]" aria-hidden="true" />
            <h3 className="font-serif text-lg font-medium text-[#2D2020]">
              Payment Mix &amp; Category Share
            </h3>
          </div>
          <p className="text-xs text-[#695B53]">
            Prepaid vs COD &amp; top revenue weaves
          </p>
          <div className="mt-4 space-y-3">
            {windowAnalytics.paymentBreakdown.map((pm) => (
              <div key={pm.method} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#2D2020]">{pm.label}</span>
                  <span className="font-mono font-bold text-[#461D28] tabular-nums">
                    {pm.orders} ({pm.sharePct.toFixed(0)}%) · {formatINR(pm.revenueInr)}
                  </span>
                </div>
                <div className="h-2 w-full bg-[#F3EADD]">
                  <div
                    className="h-full bg-[#874E2B]"
                    style={{ width: `${pm.sharePct}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          {collectionBreakdown.length > 0 ? (
            <div className="mt-5 border-t border-[#E7DED2] pt-3">
              <p className="text-[10px] font-semibold tracking-[0.16em] text-[#695B53] uppercase">
                Top Collections by Revenue
              </p>
              <div className="mt-2 space-y-1.5">
                {collectionBreakdown.slice(0, 4).map((col) => (
                  <div
                    key={col.collectionName}
                    className="flex items-center justify-between text-xs"
                  >
                    <span className="truncate font-medium text-[#2D2020]">
                      {col.collectionName} ({col.unitsSold})
                    </span>
                    <span className="shrink-0 font-semibold text-[#461D28] tabular-nums">
                      {formatINR(col.revenueInr)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
        </Card>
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
                <th className="py-3 pr-3 text-right">Conv %</th>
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
                  <td className="py-3 pr-3 text-right font-mono text-xs font-semibold text-[#874E2B] tabular-nums">
                    {src.conversionPct.toFixed(1)}%
                  </td>
                  <td className="py-3 text-right font-serif text-base font-semibold text-[#31121B] tabular-nums">
                    {formatINR(src.revenueInr)}
                  </td>
                </tr>
              ))}
              {windowAnalytics.trafficSources.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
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
