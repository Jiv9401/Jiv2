"use client";

import Link from "next/link";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  Mail,
  MessageCircle,
  PackageCheck,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Truck,
} from "lucide-react";
import type { ExchangeReturnPolicy } from "@/types/database";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { safeClientHref, safeEmailHref } from "@/lib/security/client-url";
import { useStorefrontConfig } from "@/components/storefront/StorefrontConfigProvider";
import { formatINR } from "@/lib/utils";

export interface ExchangeReturnPolicyViewProps {
  policy: ExchangeReturnPolicy;
  freeShippingThresholdInr?: number;
}

function buildWhatsAppHref(rawNumber: string): string {
  const digits = rawNumber.replace(/\D/g, "");
  if (!digits) return "https://wa.me/";
  const normalized =
    digits.length === 10 ? `91${digits}` : digits;
  const message = encodeURIComponent(
    "Namaste JIV FASHION Atelier Concierge, I need assistance with an exchange or return request."
  );
  return `https://wa.me/${normalized}?text=${message}`;
}

export function ExchangeReturnPolicyView({
  policy: initialPolicy,
  freeShippingThresholdInr: initialFreeShippingThresholdInr,
}: ExchangeReturnPolicyViewProps) {
  const { config } = useStorefrontConfig();
  const policy = config.loaded ? config.exchange_policy : initialPolicy;
  const freeShippingThresholdInr = config.loaded
    ? config.free_shipping_threshold_inr
    : initialFreeShippingThresholdInr;

  const whatsappNumber =
    policy.support_whatsapp?.trim() ||
    (config.loaded ? config.store_profile?.support_phone?.trim() : "") ||
    (config.loaded ? config.whatsapp?.business_phone?.trim() : "") ||
    "+91 98200 11223";
  const resolvedSupportEmail =
    policy.support_email?.trim() ||
    (config.loaded ? config.store_profile?.support_email?.trim() : "") ||
    "concierge@jivfashion.com";
  const resolvedAddress =
    config.loaded && config.store_profile?.address_line?.trim()
      ? config.store_profile.address_line.trim()
      : "";
  const resolvedHours =
    config.loaded && config.store_profile?.business_hours?.trim()
      ? config.store_profile.business_hours.trim()
      : "";

  const whatsappHref = safeClientHref(
    buildWhatsAppHref(whatsappNumber),
    "https://wa.me/"
  );
  const baseEmailHref = safeEmailHref(
    resolvedSupportEmail,
    "mailto:concierge@jivfashion.com"
  );
  const supportEmailHref = safeClientHref(
    `${baseEmailHref}?subject=${encodeURIComponent(
      "JIV FASHION Exchange / Return Assistance"
    )}`,
    baseEmailHref
  );
  const steps = policy.how_it_works_steps ?? [];
  const eligibilityPoints = policy.eligibility_points ?? [];
  const nonReturnablePoints = policy.non_returnable_points ?? [];

  const summaryCards = [
    {
      label: "Return Window",
      value: `${policy.return_window_days} Days`,
      detail: "From the date of insured delivery for eligible unaltered drapes.",
      icon: RotateCcw,
    },
    {
      label: "Exchange Window",
      value: `${policy.exchange_window_days} Days`,
      detail: "Seamless exchange for an alternate shade, weave, or atelier credit.",
      icon: RefreshCw,
    },
    {
      label: "Refund Processing",
      value: `${policy.refund_processing_days} Business Days`,
      detail: "Initiated to original payment mode after Silk Mark quality check.",
      icon: Clock,
    },
    {
      label: "Reverse Pickup Fee",
      value:
        policy.reverse_pickup_fee_inr <= 0
          ? "Complimentary"
          : formatINR(policy.reverse_pickup_fee_inr),
      detail:
        policy.reverse_pickup_fee_inr <= 0
          ? "Insured doorstep collection arranged by our concierge desk."
          : "Insured return logistics fee; waived on defective or wrong dispatches.",
      icon: Truck,
    },
  ];

  return (
    <div className="bg-[#FCF9F3] text-[#2D2020]">
      {/* Authoritative Editorial Hero Header */}
      <section className="relative border-b border-[#F3D3AD]/25 bg-gradient-to-br from-[#461D28] via-[#3A1520] to-[#31121B] text-[#FCF9F3]">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-25"
          style={{
            backgroundImage:
              "radial-gradient(circle at 82% 22%, rgba(243, 211, 173, 0.28), transparent 52%)",
          }}
        />
        <div className="relative mx-auto max-w-7xl px-6 py-10 sm:py-14 lg:px-10 lg:py-20">
          <nav
            aria-label="Breadcrumb"
            className="mb-4 flex items-center gap-2 text-[11px] font-medium tracking-[0.2em] text-[#F8EDDA]/80 uppercase"
          >
            <Link
              href="/"
              className="inline-flex min-h-10 items-center transition-colors hover:text-[#F3D3AD]"
            >
              Home
            </Link>
            <span aria-hidden="true" className="text-[#F3D3AD]">
              /
            </span>
            <span className="text-[#F3D3AD]">Exchange &amp; Return Policy</span>
          </nav>

          <div className="max-w-3xl space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <Badge
                variant="heritage"
                className="border-[#F3D3AD]/45 bg-[#31121B] text-[#F3D3AD]"
              >
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                Client Assurance &amp; Care
              </Badge>
              <span className="inline-flex items-center gap-1.5 border border-[#F8EDDA]/20 bg-[#F8EDDA]/10 px-3 py-1 text-[10px] font-medium tracking-[0.18em] text-[#FCF9F3] uppercase">
                <CalendarClock className="h-3 w-3 text-[#F3D3AD]" aria-hidden="true" />
                {policy.last_updated_label}
              </span>
            </div>

            <h1 className="font-serif text-4xl font-medium tracking-tight text-[#FCF9F3] sm:text-5xl lg:text-[54px] lg:leading-[1.08]">
              Exchange &amp; Return Policy
            </h1>

            <p className="max-w-2xl text-sm leading-relaxed text-[#F8EDDA]/90 sm:text-base">
              Every JIV FASHION handloom saree is loom-authenticated, wrapped in
              breathable muslin, and inspected before dispatch. If your drape
              requires an exchange or eligible return, our atelier concierge
              ensures a transparent, insured process.
            </p>
          </div>
        </div>
      </section>

      {/* Summary Window Cards */}
      <section
        aria-labelledby="policy-summary-heading"
        className="mx-auto max-w-7xl px-6 py-10 sm:py-14 lg:px-10 lg:py-16"
      >
        <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.24em] text-[#874E2B] uppercase">
              At A Glance
            </p>
            <h2
              id="policy-summary-heading"
              className="mt-1 font-serif text-3xl font-medium text-[#2D2020] sm:text-4xl"
            >
              Windows, Timelines &amp; Pickup Terms
            </h2>
          </div>
          {typeof freeShippingThresholdInr === "number" &&
          freeShippingThresholdInr > 0 ? (
            <p className="text-xs font-medium tracking-[0.12em] text-[#461D28] uppercase">
              Complimentary Insured Dispatch above{" "}
              {formatINR(freeShippingThresholdInr)}
            </p>
          ) : null}
        </div>

        <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
          {summaryCards.map((card) => {
            const Icon = card.icon;
            return (
              <Card
                key={card.label}
                className="flex flex-col justify-between border-[#E7DED2] bg-white p-4 shadow-xs transition-colors hover:border-[#874E2B]/55 sm:p-6"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 sm:gap-3">
                    <span className="text-[10px] font-semibold tracking-[0.16em] text-[#695B53] uppercase sm:tracking-[0.22em]">
                      {card.label}
                    </span>
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center border border-[#E7DED2] bg-[#F9EEE1] text-[#8C4A30] sm:h-9 sm:w-9">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </span>
                  </div>
                  <p className="mt-3 font-serif text-xl font-semibold text-[#461D28] sm:mt-4 sm:text-3xl">
                    {card.value}
                  </p>
                </div>
                <p className="mt-3 border-t border-[#E7DED2] pt-3 text-xs leading-relaxed text-[#695B53]">
                  {card.detail}
                </p>
              </Card>
            );
          })}
        </div>

        {/* Complimentary Exchange Note */}
        {policy.free_exchange_note ? (
          <div className="mt-6 flex flex-col gap-3 border border-[#E7DED2] bg-[#F3EADD] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <Sparkles
                className="mt-0.5 h-4 w-4 shrink-0 text-[#8C4A30]"
                aria-hidden="true"
              />
              <div>
                <p className="text-[10px] font-semibold tracking-[0.2em] text-[#874E2B] uppercase">
                  Atelier Exchange Privilege
                </p>
                <p className="mt-0.5 text-sm font-medium text-[#2D2020]">
                  {policy.free_exchange_note}
                </p>
              </div>
            </div>
            <Link
              href="/collections"
              className="inline-flex min-h-10 shrink-0 items-center gap-1.5 text-[11px] font-semibold tracking-[0.18em] text-[#461D28] uppercase transition-colors hover:text-[#682D3D]"
            >
              <span>Browse Collections</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        ) : null}
      </section>

      {/* Step-by-Step Exchange & Return Process */}
      <section
        aria-labelledby="how-it-works-heading"
        className="border-y border-[#E7DED2] bg-[#F4EDE2]"
      >
        <div className="mx-auto max-w-7xl px-6 py-10 sm:py-14 lg:px-10 lg:py-16">
          <div className="max-w-2xl">
            <p className="text-[11px] font-semibold tracking-[0.24em] text-[#874E2B] uppercase">
              Step-by-Step Process
            </p>
            <h2
              id="how-it-works-heading"
              className="mt-1 font-serif text-3xl font-medium text-[#2D2020] sm:text-4xl"
            >
              How an Exchange or Return Works
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-[#695B53]">
              From concierge initiation to insured courier collection and Silk
              Mark verification at our Mumbai or Varanasi atelier.
            </p>
          </div>

          {steps.length > 0 ? (
            <ol className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-4">
              {steps.map((step, index) => (
                <li
                  key={`${step.title}-${index}`}
                  className="relative flex flex-col justify-between border border-[#E7DED2] bg-white p-6"
                >
                  <div>
                    <div className="flex items-center justify-between border-b border-[#E7DED2] pb-3">
                      <span className="font-serif text-2xl font-semibold text-[#874E2B]">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <PackageCheck
                        className="h-4 w-4 text-[#8C4A30]"
                        aria-hidden="true"
                      />
                    </div>
                    <h3 className="mt-4 font-serif text-xl font-semibold text-[#461D28]">
                      {step.title}
                    </h3>
                    <p className="mt-2 text-sm leading-relaxed text-[#695B53]">
                      {step.detail}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-6 text-sm text-[#695B53]">
              Contact our concierge desk with your order number to initiate a
              return or exchange.
            </p>
          )}
        </div>
      </section>

      {/* Eligibility vs Non-Returnable Conditions */}
      <section
        aria-labelledby="conditions-heading"
        className="mx-auto max-w-7xl px-6 py-10 sm:py-14 lg:px-10 lg:py-16"
      >
        <div className="mb-8 max-w-2xl">
          <p className="text-[11px] font-semibold tracking-[0.24em] text-[#874E2B] uppercase">
            Quality &amp; Bespoke Standards
          </p>
          <h2
            id="conditions-heading"
            className="mt-1 font-serif text-3xl font-medium text-[#2D2020] sm:text-4xl"
          >
            Eligibility &amp; Non-Returnable Conditions
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-[#695B53]">
            Because pure handloom silk and bespoke atelier tailoring are crafted
            to order, please review the eligibility checklist below before
            requesting custom fall/pico or blouse stitching.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Eligible Column */}
          <Card className="border-[#E7DED2] bg-white p-7 sm:p-8">
            <div className="flex items-center gap-3 border-b border-[#E7DED2] pb-4">
              <span className="inline-flex h-10 w-10 items-center justify-center bg-[#461D28] text-[#F8EDDA]">
                <CheckCircle2 className="h-5 w-5 text-[#F3D3AD]" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[10px] font-semibold tracking-[0.22em] text-[#874E2B] uppercase">
                  Approved Checklist
                </p>
                <h3 className="font-serif text-2xl font-medium text-[#2D2020]">
                  Eligible for Return or Exchange
                </h3>
              </div>
            </div>

            <ul className="mt-6 space-y-4">
              {eligibilityPoints.map((point, index) => (
                <li
                  key={`${index}-${point.slice(0, 24)}`}
                  className="flex items-start gap-3 text-sm leading-relaxed text-[#2D2020]/85"
                >
                  <CheckCircle2
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#461D28]"
                    aria-hidden="true"
                  />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </Card>

          {/* Non-Returnable Column */}
          <Card className="border-[#E7DED2] bg-[#F3EADD]/65 p-7 sm:p-8">
            <div className="flex items-center gap-3 border-b border-[#E7DED2] pb-4">
              <span className="inline-flex h-10 w-10 items-center justify-center border border-[#E7DED2] bg-[#F9EEE1] text-[#8C4A30]">
                <AlertCircle className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-[10px] font-semibold tracking-[0.22em] text-[#874E2B] uppercase">
                  Atelier Exclusions
                </p>
                <h3 className="font-serif text-2xl font-medium text-[#2D2020]">
                  Non-Returnable &amp; Custom Items
                </h3>
              </div>
            </div>

            <ul className="mt-6 space-y-4">
              {nonReturnablePoints.map((point, index) => (
                <li
                  key={`${index}-${point.slice(0, 24)}`}
                  className="flex items-start gap-3 text-sm leading-relaxed text-[#2D2020]/85"
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#8C4A30]"
                    aria-hidden="true"
                  />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </section>

      {/* Direct Support & Concierge Escalation */}
      <section
        aria-labelledby="concierge-support-heading"
        className="mx-auto max-w-7xl px-6 pb-10 sm:pb-14 lg:px-10 lg:pb-20"
      >
        <div className="border border-[#461D28] bg-[#461D28] p-6 text-[#FCF9F3] sm:p-10 lg:p-12">
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-center">
            <div className="space-y-3 lg:col-span-7">
              <p className="text-[10px] font-semibold tracking-[0.24em] text-[#F3D3AD] uppercase">
                Direct Atelier Escalation
              </p>
              <h2
                id="concierge-support-heading"
                className="font-serif text-3xl font-medium text-[#FCF9F3] sm:text-4xl"
              >
                Need Assistance With an Order or Zari Inspection?
              </h2>
                <p className="max-w-2xl text-sm leading-relaxed text-[#F8EDDA]/85">
                Share your order number and unboxing photographs with our
                dedicated client concierge. Most return and exchange requests are
                reviewed within 4 business hours.
              </p>
              {resolvedAddress ? (
                <p className="text-xs text-[#F3D3AD]/85">
                  Atelier Return Desk: {resolvedAddress}
                  {resolvedHours ? ` · ${resolvedHours}` : ""}
                </p>
              ) : resolvedHours ? (
                <p className="text-xs text-[#F3D3AD]/85">
                  Concierge Hours: {resolvedHours}
                </p>
              ) : null}
            </div>

            <div className="flex flex-col gap-3 sm:flex-row lg:col-span-5 lg:flex-col">
              <a
                href={supportEmailHref}
                className="flex items-center justify-between gap-4 border border-[#F3D3AD]/35 bg-[#31121B] px-5 py-4 text-left transition-colors hover:border-[#F3D3AD] hover:bg-[#2D2020]"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Mail className="h-5 w-5 shrink-0 text-[#F3D3AD]" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold tracking-[0.2em] text-[#F3D3AD] uppercase">
                      Email Concierge
                    </p>
                    <p className="truncate text-sm font-medium text-[#FCF9F3]">
                      {resolvedSupportEmail}
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-[#F3D3AD]" aria-hidden="true" />
              </a>

              <a
                href={whatsappHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-4 border border-[#F8EDDA] bg-[#F8EDDA] px-5 py-4 text-left text-[#31121B] transition-colors hover:bg-white"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <MessageCircle className="h-5 w-5 shrink-0 text-[#461D28]" aria-hidden="true" />
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold tracking-[0.2em] text-[#874E2B] uppercase">
                      WhatsApp Atelier Desk
                    </p>
                    <p className="truncate text-sm font-semibold text-[#31121B]">
                      {whatsappNumber}
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 shrink-0 text-[#461D28]" aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-[#F8EDDA]/15 pt-6">
            <Link
              href="/collections"
              className="inline-flex min-h-10 items-center gap-2 text-xs font-medium tracking-[0.18em] text-[#F3D3AD] uppercase transition-colors hover:text-[#FCF9F3]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Explore All Handloom Sarees</span>
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-10 items-center gap-2 text-xs font-medium tracking-[0.18em] text-[#F8EDDA]/85 uppercase transition-colors hover:text-[#F3D3AD]"
            >
              <span>Return to Home</span>
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
