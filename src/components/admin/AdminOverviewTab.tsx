"use client";

import {
  AlertTriangle,
  IndianRupee,
  Layers,
  RefreshCw,
  ShoppingBag,
  TrendingUp,
} from "lucide-react";
import type { AdminDashboardPayload } from "@/lib/admin/analytics";
import { formatINR } from "@/lib/utils";
import { Card } from "@/components/ui/card";

export interface AdminTabProps {
  data: AdminDashboardPayload;
  onRefresh: () => Promise<void>;
}

export function AdminOverviewTab({ data, onRefresh }: AdminTabProps) {
  const { kpis, gstSummary, funnel, collectionBreakdown, lowStockVariants } =
    data;

  const funnelStages = [
    { label: "Page Views", value: funnel.pageViews },
    { label: "Product Views", value: funnel.productViews },
    { label: "Added to Bag", value: funnel.addToBag },
    { label: "Begin Checkout", value: funnel.beginCheckout },
    { label: "Completed Orders", value: funnel.purchases },
  ];
  const maxFunnel = Math.max(1, ...funnelStages.map((s) => s.value));

  const maxCollectionRev = Math.max(
    1,
    ...collectionBreakdown.map((c) => c.revenueInr)
  );
  const totalCollectionRev = collectionBreakdown.reduce(
    (sum, c) => sum + c.revenueInr,
    0
  );

  const primaryKpis = [
    {
      label: "Gross Revenue",
      value: formatINR(kpis.grossRevenueInr),
      sub: `${kpis.paidOrdersCount} paid · ${kpis.pendingOrdersCount} pending`,
      detail: `Net taxable sales ${formatINR(kpis.netTaxableSalesInr)}`,
      icon: IndianRupee,
      tone: "bg-[#461D28] text-[#F8EDDA]",
    },
    {
      label: "Net Profit & Margin",
      value: formatINR(kpis.netProfitInr),
      sub: `${kpis.netProfitPct.toFixed(1)}% net margin`,
      detail: `Gross margin ${formatINR(kpis.grossMarginInr)} (${kpis.grossMarginPct.toFixed(1)}%)`,
      icon: TrendingUp,
      tone: "bg-[#F3EADD] text-[#461D28] border border-[#E7DED2]",
    },
    {
      label: "Average Order Value",
      value: formatINR(kpis.avgOrderValueInr),
      sub: `Discounts ${formatINR(kpis.totalDiscountsInr)}`,
      detail: `COGS ${formatINR(kpis.cogsInr)}`,
      icon: ShoppingBag,
      tone: "bg-[#F3EADD] text-[#874E2B] border border-[#E7DED2]",
    },
    {
      label: "Net GST Payable",
      value: formatINR(gstSummary.netGstPayableInr),
      sub: `Output ${formatINR(gstSummary.totalOutputGstInr)}`,
      detail: `Less ITC ${formatINR(gstSummary.inputTaxCreditInr)}`,
      icon: Layers,
      tone: "bg-[#F3EADD] text-[#8C4A30] border border-[#E7DED2]",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.22em] text-[#874E2B] uppercase">
            Atelier Intelligence
          </p>
          <h2 className="mt-1 font-serif text-2xl font-medium text-[#2D2020] sm:text-3xl">
            Executive Overview &amp; Merchandising Pulse
          </h2>
        </div>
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
      </div>

      {/* 4 Primary KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {primaryKpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Card
              key={kpi.label}
              className="flex flex-col justify-between border-[#E7DED2] bg-white p-5 shadow-xs"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <span className="text-[10px] font-semibold tracking-[0.2em] text-[#695B53] uppercase">
                    {kpi.label}
                  </span>
                  <span
                    className={`inline-flex h-9 w-9 shrink-0 items-center justify-center ${kpi.tone}`}
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-3 font-serif text-2xl font-semibold text-[#31121B] tabular-nums sm:text-3xl">
                  {kpi.value}
                </p>
                <p className="mt-1 text-xs font-semibold text-[#874E2B]">
                  {kpi.sub}
                </p>
              </div>
              <p className="mt-4 border-t border-[#E7DED2] pt-3 text-xs text-[#695B53]">
                {kpi.detail}
              </p>
            </Card>
          );
        })}
      </div>

      {/* Secondary Cost Breakdown Strip */}
      <div className="grid grid-cols-2 gap-3 border border-[#E7DED2] bg-[#F3EADD]/60 p-4 sm:grid-cols-4">
        <div>
          <p className="text-[10px] font-semibold tracking-[0.18em] text-[#695B53] uppercase">
            Handloom COGS
          </p>
          <p className="mt-1 font-serif text-lg font-semibold text-[#2D2020] tabular-nums">
            {formatINR(kpis.cogsInr)}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-semibold tracking-[0.18em] text-[#695B53] uppercase">
            Gateway MDR Fees
          </p>
          <p className="mt-1 font-serif text-lg font-semibold text-[#2D2020] tabular-nums">
            {formatINR(kpis.gatewayFeesInr)}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-semibold tracking-[0.18em] text-[#695B53] uppercase">
            Courier &amp; Insurance
          </p>
          <p className="mt-1 font-serif text-lg font-semibold text-[#2D2020] tabular-nums">
            {formatINR(kpis.courierExpensesInr)}
          </p>
        </div>
        <div>
          <p className="text-[10px] font-semibold tracking-[0.18em] text-[#695B53] uppercase">
            Operating &amp; Loom Payouts
          </p>
          <p className="mt-1 font-serif text-lg font-semibold text-[#2D2020] tabular-nums">
            {formatINR(kpis.operatingExpensesInr)}
          </p>
        </div>
      </div>

      {/* Funnel + Collection Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Conversion Funnel Bars */}
        <Card className="border-[#E7DED2] bg-white p-5 sm:p-6 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7DED2] pb-4">
            <div>
              <p className="text-[10px] font-semibold tracking-[0.2em] text-[#874E2B] uppercase">
                Storefront Telemetry
              </p>
              <h3 className="mt-0.5 font-serif text-xl font-medium text-[#2D2020]">
                Conversion Funnel
              </h3>
            </div>
            <span className="border border-[#E7DED2] bg-[#F3EADD] px-3 py-1 text-xs font-bold tracking-[0.12em] text-[#461D28] uppercase tabular-nums">
              {funnel.conversionRatePct.toFixed(1)}% Conversion
            </span>
          </div>

          <div className="mt-5 space-y-4">
            {funnelStages.map((stage, idx) => {
              const widthPct = Math.max(
                stage.value > 0 ? 6 : 0,
                Math.round((stage.value / maxFunnel) * 100)
              );
              const prevValue = idx > 0 ? funnelStages[idx - 1].value : null;
              const stepPct =
                prevValue && prevValue > 0
                  ? Math.round((stage.value / prevValue) * 100)
                  : null;

              return (
                <div key={stage.label} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#2D2020]">
                      {stage.label}
                    </span>
                    <div className="flex items-center gap-2 tabular-nums">
                      {stepPct !== null ? (
                        <span className="text-[11px] text-[#695B53]">
                          {stepPct}% of prev
                        </span>
                      ) : null}
                      <span className="font-bold text-[#461D28]">
                        {stage.value.toLocaleString("en-IN")}
                      </span>
                    </div>
                  </div>
                  <div className="h-3 w-full bg-[#F3EADD]">
                    <div
                      className="h-full transition-all duration-500"
                      style={{
                        width: `${widthPct}%`,
                        backgroundColor:
                          idx === funnelStages.length - 1
                            ? "#874E2B"
                            : "#461D28",
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </Card>

        {/* Collection Revenue Breakdown */}
        <Card className="border-[#E7DED2] bg-white p-5 sm:p-6 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7DED2] pb-4">
            <div>
              <p className="text-[10px] font-semibold tracking-[0.2em] text-[#874E2B] uppercase">
                Weave &amp; Edit Share
              </p>
              <h3 className="mt-0.5 font-serif text-xl font-medium text-[#2D2020]">
                Collection Revenue Breakdown
              </h3>
            </div>
            <span className="text-xs font-medium text-[#695B53] tabular-nums">
              Total {formatINR(totalCollectionRev)}
            </span>
          </div>

          {collectionBreakdown.length === 0 ? (
            <p className="mt-6 text-sm text-[#695B53]">
              No collection sales recorded yet.
            </p>
          ) : (
            <div className="mt-5 space-y-4">
              {collectionBreakdown.map((item) => {
                const barPct = Math.max(
                  item.revenueInr > 0 ? 5 : 0,
                  Math.round((item.revenueInr / maxCollectionRev) * 100)
                );
                const sharePct =
                  totalCollectionRev > 0
                    ? Math.round((item.revenueInr / totalCollectionRev) * 100)
                    : 0;

                return (
                  <div key={item.collectionName} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#2D2020]">
                        {item.collectionName}
                      </span>
                      <div className="flex items-center gap-3 tabular-nums">
                        <span className="text-[#695B53]">
                          {item.unitsSold}{" "}
                          {item.unitsSold === 1 ? "drape" : "drapes"} ·{" "}
                          {sharePct}%
                        </span>
                        <span className="font-bold text-[#31121B]">
                          {formatINR(item.revenueInr)}
                        </span>
                      </div>
                    </div>
                    <div className="h-2.5 w-full bg-[#F3EADD]">
                      <div
                        className="h-full bg-[#874E2B] transition-all duration-500"
                        style={{ width: `${barPct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* Low-Stock Alerts List */}
      <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7DED2] pb-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center bg-[#F3EADD] text-[#8C4A30]">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[10px] font-semibold tracking-[0.2em] text-[#874E2B] uppercase">
                Loom Inventory Watch (≤ 4 units)
              </p>
              <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                Low-Stock Alerts
              </h3>
            </div>
          </div>
          <span className="border border-[#E7DED2] bg-[#FCF9F3] px-3 py-1 text-xs font-bold text-[#461D28] tabular-nums">
            {lowStockVariants.length}{" "}
            {lowStockVariants.length === 1 ? "SKU" : "SKUs"} flagged
          </span>
        </div>

        {lowStockVariants.length === 0 ? (
          <p className="mt-5 text-sm text-[#695B53]">
            All active saree variants have healthy stock above 4 units.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#E7DED2] text-[10px] font-semibold tracking-[0.18em] text-[#695B53] uppercase">
                  <th className="py-3 pr-4">Saree Title</th>
                  <th className="py-3 pr-4">SKU</th>
                  <th className="py-3 pr-4">Shade</th>
                  <th className="py-3 text-right">Remaining Qty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7DED2]/70">
                {lowStockVariants.map((variant) => {
                  const isOut = variant.stockQty <= 0;
                  return (
                    <tr
                      key={`${variant.productId}-${variant.sku}`}
                      className="hover:bg-[#FCF9F3]"
                    >
                      <td className="py-3 pr-4 font-medium text-[#2D2020]">
                        {variant.productTitle}
                      </td>
                      <td className="py-3 pr-4 font-mono text-xs text-[#695B53]">
                        {variant.sku}
                      </td>
                      <td className="py-3 pr-4 text-xs text-[#2D2020]">
                        {variant.colorName}
                      </td>
                      <td className="py-3 text-right tabular-nums">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 text-xs font-bold uppercase ${
                            isOut
                              ? "bg-[#31121B] text-[#F8EDDA]"
                              : "border border-[#8C4A30]/40 bg-[#F3EADD] text-[#8C4A30]"
                          }`}
                        >
                          {isOut
                            ? "Sold Out (0)"
                            : `${variant.stockQty} left`}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
