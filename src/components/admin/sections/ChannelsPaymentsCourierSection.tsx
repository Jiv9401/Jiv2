"use client";

import { useState, type FormEvent } from "react";
import {
  Bell,
  CheckCircle2,
  CreditCard,
  Link2,
  Mail,
  MessageCircle,
  QrCode,
  Send,
  ShieldCheck,
  Smartphone,
  Truck,
  Upload,
} from "lucide-react";
import type { AdminDashboardPayload } from "@/lib/admin/analytics";
import type { StoreConfig } from "@/types/database";
import { AdminToggle } from "@/components/admin/AdminToggle";
import {
  notifyStorefrontUpdated,
  useStorefrontConfig,
} from "@/components/storefront/StorefrontConfigProvider";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export interface SectionWithRefreshProps {
  data: AdminDashboardPayload;
  onRefresh: () => Promise<void>;
}

/* ============================================================================
 * 1. WHATSAPP & ALERTS SECTION
 * ========================================================================== */
export function AdminWhatsAppSection({
  data,
  onRefresh,
}: SectionWithRefreshProps) {
  const initialWa = data.settings.store_config.whatsapp;
  const { refreshConfig } = useStorefrontConfig();
  const [wa, setWa] = useState<StoreConfig["whatsapp"]>(() => ({
    ...initialWa,
  }));

  const [audience, setAudience] = useState<
    "all" | "customers" | "repeat" | "enquiries"
  >("all");
  const [broadcastMessage, setBroadcastMessage] = useState(
    "Namaste from JIV FASHION Atelier — Explore our newly loomed Banarasi Katan & Bridal Trousseau drapes with complimentary insured delivery."
  );
  const [sendingBroadcast, setSendingBroadcast] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleSaveSettings(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSavingSettings(true);
    setFeedback(null);
    setError(null);
    try {
      const payload: StoreConfig["whatsapp"] = {
        broadcast_enabled: wa.broadcast_enabled,
        order_on_whatsapp_enabled: wa.order_on_whatsapp_enabled,
        business_phone: wa.business_phone.trim(),
        order_alerts_enabled: wa.order_alerts_enabled,
        alert_phone: wa.alert_phone.trim(),
        customer_emails_enabled: wa.customer_emails_enabled,
      };
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ store_config: { whatsapp: payload } }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Failed to save WhatsApp & Alert settings.");
      }
      setFeedback("WhatsApp ordering, customer emails & phone alert settings saved.");
      notifyStorefrontUpdated("whatsapp");
      await Promise.all([onRefresh(), refreshConfig()]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save WhatsApp & Alert settings."
      );
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleSendBroadcast(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!broadcastMessage.trim()) {
      setError("Enter a message before sending a WhatsApp Broadcast.");
      return;
    }
    setSendingBroadcast(true);
    setFeedback(null);
    setError(null);
    try {
      const res = await fetch("/api/admin/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "whatsapp_broadcast",
          audience,
          message: broadcastMessage.trim(),
        }),
      });
      const body = (await res.json().catch(() => null)) as {
        error?: string;
        queuedCount?: number;
        recipientCount?: number;
        message?: string;
      } | null;
      if (!res.ok) {
        throw new Error(body?.error ?? "Failed to dispatch WhatsApp broadcast.");
      }
      const count = body?.recipientCount ?? body?.queuedCount ?? data.orders.length;
      setFeedback(
        body?.message ??
          `WhatsApp Broadcast queued for ${count} patron(s) in "${audience.replace(/_/g, " ")}".`
      );
      await onRefresh();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to send WhatsApp broadcast."
      );
    } finally {
      setSendingBroadcast(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-semibold tracking-[0.22em] text-[#874E2B] uppercase">
          Concierge Messaging &amp; Instant Alerts
        </p>
        <h2 className="mt-1 font-serif text-2xl font-medium text-[#2D2020] sm:text-3xl">
          WhatsApp, Customer Emails &amp; Order Alerts
        </h2>
      </div>

      {feedback ? (
        <div className="border border-[#461D28]/30 bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#461D28]">
          {feedback}
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="border border-[#8C4A30] bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#31121B]"
        >
          {error}
        </div>
      ) : null}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* WhatsApp Broadcast Composer */}
        <Card className="border-[#E7DED2] bg-white p-5 sm:p-6 xl:col-span-6">
          <div className="flex items-center gap-3 border-b border-[#E7DED2] pb-4">
            <span className="inline-flex h-10 w-10 items-center justify-center bg-[#461D28] text-[#F8EDDA]">
              <MessageCircle className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                WhatsApp Broadcast
              </h3>
              <p className="text-xs text-[#695B53]">
                Send curated new-arrival or festive drape dispatches to patrons.
              </p>
            </div>
          </div>

          <form onSubmit={handleSendBroadcast} className="mt-4 space-y-4">
            <AdminToggle
              checked={wa.broadcast_enabled}
              onChange={(next) =>
                setWa((prev) => ({ ...prev, broadcast_enabled: next }))
              }
              label="Enable WhatsApp Broadcast Campaigns"
              description="Allow staff to dispatch bulk promotional & restock updates."
            />

            <div>
              <label
                htmlFor="wa-audience"
                className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
              >
                Target Audience
              </label>
              <select
                id="wa-audience"
                value={audience}
                onChange={(e) =>
                  setAudience(
                    e.target.value as
                      | "all"
                      | "customers"
                      | "repeat"
                      | "enquiries"
                  )
                }
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
              >
                <option value="all">
                  All Patrons &amp; Subscribers
                </option>
                <option value="customers">
                  All Patrons Who Ordered ({data.orders.length} orders)
                </option>
                <option value="repeat">
                  Repeat &amp; Bridal Trousseau Patrons
                </option>
                <option value="enquiries">
                  Open &amp; Recent Enquiries
                </option>
              </select>
            </div>

            <div>
              <label
                htmlFor="wa-broadcast-msg"
                className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
              >
                Broadcast Message
              </label>
              <textarea
                id="wa-broadcast-msg"
                rows={4}
                maxLength={1000}
                value={broadcastMessage}
                onChange={(e) => setBroadcastMessage(e.target.value)}
                className="w-full border border-[#E7DED2] bg-[#FCF9F3] p-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={sendingBroadcast || !wa.broadcast_enabled}
              className="inline-flex min-h-10 w-full cursor-pointer items-center justify-center gap-2 bg-[#461D28] px-5 py-2.5 text-xs font-bold tracking-[0.14em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {sendingBroadcast
                  ? "Dispatching Broadcast..."
                  : "Send WhatsApp Broadcast"}
              </span>
            </button>
          </form>
        </Card>

        {/* Cart WhatsApp Button, Customer Emails & Phone Order Alerts */}
        <Card className="border-[#E7DED2] bg-white p-5 sm:p-6 xl:col-span-6">
          <div className="flex items-center gap-3 border-b border-[#E7DED2] pb-4">
            <span className="inline-flex h-10 w-10 items-center justify-center bg-[#F3EADD] text-[#461D28]">
              <Bell className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                Storefront &amp; Alert Channels
              </h3>
              <p className="text-xs text-[#695B53]">
                Control Cart WhatsApp ordering, transactional emails, and phone
                alerts.
              </p>
            </div>
          </div>

          <form onSubmit={handleSaveSettings} className="mt-4 space-y-4">
            <div className="space-y-3 border border-[#E7DED2] bg-[#FCF9F3] p-3.5">
              <AdminToggle
                checked={wa.order_on_whatsapp_enabled}
                onChange={(next) =>
                  setWa((prev) => ({
                    ...prev,
                    order_on_whatsapp_enabled: next,
                  }))
                }
                label="Order on WhatsApp (Cart Drawer Button)"
                description="Show a direct 'Order on WhatsApp' button inside the shopping bag drawer."
              />
              <div>
                <label
                  htmlFor="wa-business-phone"
                  className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
                >
                  WhatsApp Concierge Business Phone
                </label>
                <input
                  id="wa-business-phone"
                  type="text"
                  maxLength={30}
                  value={wa.business_phone}
                  onChange={(e) =>
                    setWa((prev) => ({
                      ...prev,
                      business_phone: e.target.value,
                    }))
                  }
                  placeholder="+91 98200 11223"
                  className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 font-mono text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>
            </div>

            <div className="border border-[#E7DED2] bg-[#FCF9F3] p-3.5">
              <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-[#461D28]">
                <Mail className="h-3.5 w-3.5 text-[#874E2B]" aria-hidden="true" />
                <span>Transactional Customer Communication</span>
              </div>
              <AdminToggle
                checked={wa.customer_emails_enabled}
                onChange={(next) =>
                  setWa((prev) => ({ ...prev, customer_emails_enabled: next }))
                }
                label="Customer Emails"
                description="Automatically send GST Tax Invoice, order confirmation, and AWB tracking emails."
              />
            </div>

            <div className="space-y-3 border border-[#E7DED2] bg-[#FCF9F3] p-3.5">
              <AdminToggle
                checked={wa.order_alerts_enabled}
                onChange={(next) =>
                  setWa((prev) => ({ ...prev, order_alerts_enabled: next }))
                }
                label="Order Alerts on Your Phone"
                description="Receive instant SMS / WhatsApp notifications whenever a new order is placed."
              />
              <div>
                <label
                  htmlFor="wa-alert-phone"
                  className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
                >
                  Owner / Atelier Alert Phone
                </label>
                <input
                  id="wa-alert-phone"
                  type="text"
                  maxLength={30}
                  value={wa.alert_phone}
                  onChange={(e) =>
                    setWa((prev) => ({ ...prev, alert_phone: e.target.value }))
                  }
                  placeholder="+91 98200 11223"
                  className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 font-mono text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex min-h-10 w-full cursor-pointer items-center justify-center bg-[#461D28] px-5 py-2.5 text-xs font-bold tracking-[0.14em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B] disabled:opacity-50"
            >
              {savingSettings ? "Saving Channels..." : "Save Channel Settings"}
            </button>
          </form>
        </Card>
      </div>
    </div>
  );
}

/* ============================================================================
 * 2. PAYMENTS & COD SAFETY SECTION
 * ========================================================================== */
export function AdminPaymentsCodSection({
  data,
  onRefresh,
}: SectionWithRefreshProps) {
  const initialPayments = data.settings.store_config.payments;
  const { refreshConfig } = useStorefrontConfig();
  const [payments, setPayments] = useState<StoreConfig["payments"]>(() => ({
    ...initialPayments,
  }));
  const [uploadingUpiQr, setUploadingUpiQr] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function handleUpiQrUpload(file: File) {
    setUploadingUpiQr(true);
    setError(null);
    setFeedback(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      formData.append("folder", "payments");
      const res = await fetch("/api/admin/media", {
        method: "POST",
        body: formData,
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "UPI QR upload failed.");
      }
      const uploaded = (await res.json()) as { url: string };
      setPayments((prev) => ({ ...prev, upi_qr_image_url: uploaded.url }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "UPI QR upload failed.");
    } finally {
      setUploadingUpiQr(false);
    }
  }

  async function handleSave(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    setError(null);
    try {
      const payload: StoreConfig["payments"] = {
        razorpay_enabled: payments.razorpay_enabled,
        upi_cod_to_prepaid_enabled: payments.upi_cod_to_prepaid_enabled,
        upi_prepaid_discount_inr: Math.max(
          0,
          Math.round(Number(payments.upi_prepaid_discount_inr) || 0)
        ),
        upi_id: (payments.upi_id || "gevariya19-7@okhdfcbank").trim(),
        upi_payee_name: (payments.upi_payee_name || "Sanjay Gevariya").trim(),
        upi_qr_image_url: (
          payments.upi_qr_image_url || "/images/upi-qr-sanjay-gevariya.jpg"
        ).trim(),
        cod_enabled: payments.cod_enabled,
        cod_otp_required: payments.cod_otp_required,
        cod_whatsapp_confirm_enabled: payments.cod_whatsapp_confirm_enabled,
      };
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ store_config: { payments: payload } }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(
          body?.error ?? "Failed to update Payment & COD Safety settings."
        );
      }
      setFeedback(
        "Razorpay, UPI Prepaid conversion, and COD Safety rules updated live on checkout."
      );
      notifyStorefrontUpdated("payments");
      await Promise.all([onRefresh(), refreshConfig()]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save Payment & COD Safety settings."
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-semibold tracking-[0.22em] text-[#874E2B] uppercase">
          Checkout Gateway &amp; RTO Prevention
        </p>
        <h2 className="mt-1 font-serif text-2xl font-medium text-[#2D2020] sm:text-3xl">
          Payments &amp; COD Safety
        </h2>
      </div>

      {feedback ? (
        <div className="border border-[#461D28]/30 bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#461D28]">
          {feedback}
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="border border-[#8C4A30] bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#31121B]"
        >
          {error}
        </div>
      ) : null}

      <form onSubmit={handleSave} className="space-y-6">
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          {/* Online & UPI Prepaid */}
          <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
            <div className="flex items-center gap-3 border-b border-[#E7DED2] pb-4">
              <span className="inline-flex h-10 w-10 items-center justify-center bg-[#461D28] text-[#F8EDDA]">
                <CreditCard className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                  Online Payments &amp; UPI Nudge
                </h3>
                <p className="text-xs text-[#695B53]">
                  Prepaid cards, netbanking, and COD-to-UPI conversion incentives.
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-4">
              <AdminToggle
                checked={payments.razorpay_enabled}
                onChange={(next) =>
                  setPayments((prev) => ({ ...prev, razorpay_enabled: next }))
                }
                label="Razorpay Online Payments"
                description="Accept UPI, Credit/Debit Cards, and NetBanking via Razorpay."
              />

              <div className="space-y-3 border border-[#E7DED2] bg-[#FCF9F3] p-4">
                <AdminToggle
                  checked={payments.upi_cod_to_prepaid_enabled}
                  onChange={(next) =>
                    setPayments((prev) => ({
                      ...prev,
                      upi_cod_to_prepaid_enabled: next,
                    }))
                  }
                  label="UPI Payments (ask COD customers to pay online)"
                  description="Nudge Cash-on-Delivery shoppers at checkout to switch to instant UPI with an instant discount."
                />

                <div>
                  <label
                    htmlFor="pay-upi-discount"
                    className="mb-1.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
                  >
                    <Smartphone
                      className="h-3.5 w-3.5 text-[#874E2B]"
                      aria-hidden="true"
                    />
                    <span>Instant UPI Prepaid Discount (₹)</span>
                  </label>
                  <input
                    id="pay-upi-discount"
                    type="number"
                    min={0}
                    max={50000}
                    disabled={!payments.upi_cod_to_prepaid_enabled}
                    value={payments.upi_prepaid_discount_inr}
                    onChange={(e) =>
                      setPayments((prev) => ({
                        ...prev,
                        upi_prepaid_discount_inr: Number(e.target.value),
                      }))
                    }
                    className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm font-semibold text-[#2D2020] tabular-nums focus:border-[#461D28] focus:outline-none disabled:opacity-50"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 border-t border-[#E7DED2] pt-3 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="pay-upi-payee"
                      className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
                    >
                      Direct UPI Payee Name
                    </label>
                    <input
                      id="pay-upi-payee"
                      type="text"
                      maxLength={100}
                      disabled={!payments.upi_cod_to_prepaid_enabled}
                      value={payments.upi_payee_name}
                      onChange={(e) =>
                        setPayments((prev) => ({
                          ...prev,
                          upi_payee_name: e.target.value,
                        }))
                      }
                      placeholder="Sanjay Gevariya"
                      className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none disabled:opacity-50"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="pay-upi-id"
                      className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
                    >
                      Direct UPI ID (VPA)
                    </label>
                    <input
                      id="pay-upi-id"
                      type="text"
                      maxLength={120}
                      disabled={!payments.upi_cod_to_prepaid_enabled}
                      value={payments.upi_id}
                      onChange={(e) =>
                        setPayments((prev) => ({
                          ...prev,
                          upi_id: e.target.value,
                        }))
                      }
                      placeholder="gevariya19-7@okhdfcbank"
                      className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 font-mono text-xs text-[#2D2020] focus:border-[#461D28] focus:outline-none disabled:opacity-50"
                    />
                  </div>
                </div>

                <div className="space-y-2 border-t border-[#E7DED2] pt-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="pay-upi-qr-url"
                      className="flex items-center gap-1.5 text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
                    >
                      <QrCode
                        className="h-3.5 w-3.5 text-[#874E2B]"
                        aria-hidden="true"
                      />
                      <span>Direct UPI QR Code Image</span>
                    </label>
                    <label className="inline-flex cursor-pointer items-center gap-1.5 border border-[#461D28] bg-white px-2.5 py-1 text-[10px] font-bold tracking-[0.1em] text-[#461D28] uppercase hover:bg-[#F3EADD]">
                      <Upload className="h-3 w-3" aria-hidden="true" />
                      <span>{uploadingUpiQr ? "Uploading..." : "Upload QR"}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/avif"
                        disabled={!payments.upi_cod_to_prepaid_enabled || uploadingUpiQr}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            void handleUpiQrUpload(file);
                          }
                          e.target.value = "";
                        }}
                        className="sr-only"
                      />
                    </label>
                  </div>
                  <div className="flex items-center gap-3">
                    {payments.upi_qr_image_url ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={payments.upi_qr_image_url}
                        alt="UPI Payment QR Preview"
                        className="h-16 w-16 shrink-0 border border-[#E7DED2] bg-white object-contain p-1"
                      />
                    ) : null}
                    <input
                      id="pay-upi-qr-url"
                      type="text"
                      disabled={!payments.upi_cod_to_prepaid_enabled}
                      value={payments.upi_qr_image_url}
                      onChange={(e) =>
                        setPayments((prev) => ({
                          ...prev,
                          upi_qr_image_url: e.target.value,
                        }))
                      }
                      placeholder="/images/upi-qr-sanjay-gevariya.jpg"
                      className="min-h-10 flex-1 border border-[#E7DED2] bg-white px-3 font-mono text-xs text-[#2D2020] focus:border-[#461D28] focus:outline-none disabled:opacity-50"
                    />
                  </div>
                  <p className="text-[11px] text-[#695B53]">
                    All checkout UPI Instant Prepaid payments redirect customers directly to{" "}
                    <span className="font-mono font-semibold text-[#461D28]">
                      {payments.upi_id || "gevariya19-7@okhdfcbank"}
                    </span>{" "}
                    with ₹0 Razorpay MDR deduction.
                  </p>
                </div>
              </div>

              <div className="border border-[#E7DED2] bg-[#F3EADD]/65 p-3.5 text-xs text-[#2D2020]">
                <p className="font-bold tracking-[0.1em] text-[#461D28] uppercase">
                  Razorpay Server Keys &amp; Webhook
                </p>
                <p className="mt-1 leading-relaxed text-[#695B53]">
                  Set{" "}
                  <code className="bg-white px-1 font-mono text-[11px] text-[#461D28]">
                    NEXT_PUBLIC_RAZORPAY_KEY_ID
                  </code>
                  ,{" "}
                  <code className="bg-white px-1 font-mono text-[11px] text-[#461D28]">
                    RAZORPAY_KEY_ID
                  </code>
                  ,{" "}
                  <code className="bg-white px-1 font-mono text-[11px] text-[#461D28]">
                    RAZORPAY_KEY_SECRET
                  </code>
                  , and{" "}
                  <code className="bg-white px-1 font-mono text-[11px] text-[#461D28]">
                    RAZORPAY_WEBHOOK_SECRET
                  </code>{" "}
                  in hosting environment variables. Webhook endpoint:{" "}
                  <code className="bg-white px-1 font-mono text-[11px] text-[#461D28]">
                    /api/webhooks/razorpay
                  </code>
                  .
                </p>
              </div>
            </div>
          </Card>

          {/* COD Safety */}
          <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
            <div className="flex items-center gap-3 border-b border-[#E7DED2] pb-4">
              <span className="inline-flex h-10 w-10 items-center justify-center bg-[#F3EADD] text-[#461D28]">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                  Cash on Delivery &amp; COD Safety
                </h3>
                <p className="text-xs text-[#695B53]">
                  Prevent fake orders and lower RTO with OTP and WhatsApp
                  confirmation.
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-4">
              <AdminToggle
                checked={payments.cod_enabled}
                onChange={(next) =>
                  setPayments((prev) => ({ ...prev, cod_enabled: next }))
                }
                label="COD Enabled"
                description="Allow shoppers to choose Cash on Delivery at checkout."
              />

              <AdminToggle
                checked={payments.cod_otp_required}
                disabled={!payments.cod_enabled}
                onChange={(next) =>
                  setPayments((prev) => ({ ...prev, cod_otp_required: next }))
                }
                label="COD Safety: OTP at checkout"
                description="Require mobile OTP verification before confirming any Cash on Delivery order."
              />

              <AdminToggle
                checked={payments.cod_whatsapp_confirm_enabled}
                disabled={!payments.cod_enabled}
                onChange={(next) =>
                  setPayments((prev) => ({
                    ...prev,
                    cod_whatsapp_confirm_enabled: next,
                  }))
                }
                label="Ask customers to confirm COD orders on WhatsApp"
                description="Mark COD orders as pending confirmation and prompt shoppers to verify via WhatsApp."
              />

              {/* Live Customer OTP & Sign-In Gateway Status */}
              {data.authCapabilities ? (
                <div className="space-y-2 border border-[#E7DED2] bg-[#FCF9F3] p-3.5 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold tracking-[0.1em] text-[#461D28] uppercase">
                      Customer OTP Gateway Status
                    </span>
                    <span
                      className={cn(
                        "px-2 py-0.5 text-[10px] font-bold tracking-[0.08em] uppercase",
                        data.authCapabilities.smsOtpAvailable
                          ? "bg-[#461D28] text-[#F8EDDA]"
                          : "border border-[#8C4A30] bg-white text-[#8C4A30]"
                      )}
                    >
                      SMS:{" "}
                      {data.authCapabilities.smsOtpAvailable
                        ? data.authCapabilities.smsProviderLabel
                        : "Not Connected"}
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-[#695B53]">
                    Email OTP Sign-In:{" "}
                    <strong className="text-[#2D2020]">
                      {data.authCapabilities.emailOtpAvailable
                        ? `Active (${data.authCapabilities.emailProvider})`
                        : "Not Connected"}
                    </strong>
                    . For Mobile SMS OTP, add one of these in{" "}
                    <code className="bg-white px-1 font-mono text-[10px] text-[#461D28]">
                      Vercel Env Vars
                    </code>
                    :{" "}
                    <code className="bg-white px-1 font-mono text-[10px]">
                      TWOFACTOR_API_KEY
                    </code>
                    ,{" "}
                    <code className="bg-white px-1 font-mono text-[10px]">
                      FAST2SMS_API_KEY
                    </code>
                    ,{" "}
                    <code className="bg-white px-1 font-mono text-[10px]">
                      MSG91_AUTH_KEY
                    </code>
                    , or{" "}
                    <code className="bg-white px-1 font-mono text-[10px]">
                      TWILIO_ACCOUNT_SID
                    </code>
                    .
                  </p>
                  {payments.cod_otp_required &&
                  !data.authCapabilities.smsOtpAvailable ? (
                    <p className="border border-[#8C4A30]/50 bg-white px-2.5 py-2 text-[11px] font-medium text-[#8C4A30]">
                      Heads up: &ldquo;COD Safety: OTP at checkout&rdquo; is ON while SMS OTP is not connected — turn COD OTP OFF until an SMS key is added so COD shoppers can place orders cleanly.
                    </p>
                  ) : null}
                </div>
              ) : null}
            </div>
          </Card>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-10 cursor-pointer items-center justify-center bg-[#461D28] px-6 py-2.5 text-xs font-bold tracking-[0.14em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B] disabled:opacity-50"
          >
            {saving ? "Saving Rules..." : "Save Payment & COD Safety"}
          </button>
        </div>
      </form>
    </div>
  );
}

/* ============================================================================
 * 3. COURIER PARTNERS SECTION
 * ========================================================================== */
type CourierKey = keyof Omit<StoreConfig["couriers"], "primary_provider">;

const COURIER_CARDS: {
  key: CourierKey;
  name: string;
  tagline: string;
  placeholderLabel: string;
  placeholderTrackingUrl: string;
}[] = [
  {
    key: "shipmozo",
    name: "Shipmozo",
    tagline: "Courier aggregator, low rates (Default Tracking Origin)",
    placeholderLabel: "JIV Shipmozo Surface & Air",
    placeholderTrackingUrl: "https://app.shipmozo.com/track-order?awb={awb}",
  },
  {
    key: "shiprocket",
    name: "Shiprocket",
    tagline: "25+ couriers with one account",
    placeholderLabel: "JIV Atelier Shiprocket Pro",
    placeholderTrackingUrl: "https://shiprocket.co/tracking/{awb}",
  },
  {
    key: "delhivery",
    name: "Delhivery",
    tagline: "Your own Delhivery business account",
    placeholderLabel: "Delhivery Insured Air",
    placeholderTrackingUrl: "https://www.delhivery.com/track/package/{awb}",
  },
  {
    key: "bluedart",
    name: "BlueDart",
    tagline: "Priority insured silk air express",
    placeholderLabel: "BlueDart Priority Silk",
    placeholderTrackingUrl:
      "https://www.bluedart.com/tracking?trackFor=0&trackNo={awb}",
  },
];

export function AdminCouriersSection({
  data,
  onRefresh,
}: SectionWithRefreshProps) {
  const initialCouriers = data.settings.store_config.couriers;
  const { refreshConfig } = useStorefrontConfig();
  const [couriers, setCouriers] = useState<StoreConfig["couriers"]>(() =>
    structuredClone(initialCouriers)
  );
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function persistCouriers(
    nextCouriers: StoreConfig["couriers"],
    busyKey: string,
    message: string
  ) {
    setSavingKey(busyKey);
    setFeedback(null);
    setError(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ store_config: { couriers: nextCouriers } }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Failed to update courier partners.");
      }
      setCouriers(nextCouriers);
      setFeedback(message);
      notifyStorefrontUpdated("couriers");
      await Promise.all([onRefresh(), refreshConfig()]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save courier configuration."
      );
    } finally {
      setSavingKey(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.22em] text-[#874E2B] uppercase">
            Insured Pan-India &amp; Global Dispatch
          </p>
          <h2 className="mt-1 font-serif text-2xl font-medium text-[#2D2020] sm:text-3xl">
            Courier Partners
          </h2>
        </div>

        <button
          type="button"
          disabled={savingKey !== null}
          onClick={() =>
            void persistCouriers(
              couriers,
              "all",
              "All courier partner configurations saved."
            )
          }
          className="inline-flex min-h-10 cursor-pointer items-center justify-center bg-[#461D28] px-5 py-2 text-xs font-bold tracking-[0.14em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B] disabled:opacity-50"
        >
          {savingKey === "all" ? "Saving..." : "Save All Couriers"}
        </button>
      </div>

      {feedback ? (
        <div className="border border-[#461D28]/30 bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#461D28]">
          {feedback}
        </div>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="border border-[#8C4A30] bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#31121B]"
        >
          {error}
        </div>
      ) : null}

      <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-[11px] font-bold tracking-[0.16em] text-[#874E2B] uppercase">
              Customer Tracking Origin Control
            </p>
            <h3 className="mt-1 font-serif text-lg font-medium text-[#2D2020]">
              Primary Shipping Partner &amp; Default Dispatch Origin
            </h3>
            <p className="mt-0.5 text-xs text-[#695B53]">
              Controls which shipping partner owns parcel tracking links shown on
              Order Confirmed, Track Order, and default Order Dispatch.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <select
              aria-label="Primary Shipping Partner"
              value={couriers.primary_provider}
              onChange={(e) => {
                const nextPrimary = e.target.value as StoreConfig["couriers"]["primary_provider"];
                const nextCouriers: StoreConfig["couriers"] = {
                  ...couriers,
                  primary_provider: nextPrimary,
                };
                void persistCouriers(
                  nextCouriers,
                  "primary",
                  `Primary shipping partner & tracking origin set to ${nextPrimary.toUpperCase()}.`
                );
              }}
              className="min-h-10 border border-[#461D28] bg-[#FCF9F3] px-3 text-xs font-bold tracking-[0.1em] text-[#461D28] uppercase focus:outline-none"
            >
              <option value="shipmozo">Shipmozo (Default)</option>
              <option value="shiprocket">Shiprocket</option>
              <option value="delhivery">Delhivery</option>
              <option value="bluedart">BlueDart</option>
            </select>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        {COURIER_CARDS.map((card) => {
          const cfg = couriers[card.key];
          const isBusy = savingKey === card.key || savingKey === "all";

          return (
            <Card
              key={card.key}
              className="flex flex-col justify-between border-[#E7DED2] bg-white p-5 sm:p-6"
            >
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3 border-b border-[#E7DED2] pb-4">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center bg-[#461D28] text-[#F8EDDA]">
                      <Truck className="h-4 w-4" aria-hidden="true" />
                    </span>
                    <div>
                      <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                        {card.name}
                      </h3>
                      <p className="text-xs italic text-[#695B53]">
                        {card.tagline}
                      </p>
                    </div>
                  </div>

                  <span
                    className={cn(
                      "inline-flex items-center gap-1 border px-2.5 py-1 text-[10px] font-bold tracking-[0.12em] uppercase",
                      cfg.connected
                        ? "border-[#461D28] bg-[#461D28] text-[#F8EDDA]"
                        : "border-[#E7DED2] bg-[#FCF9F3] text-[#695B53]"
                    )}
                  >
                    {cfg.connected ? (
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                    ) : null}
                    {cfg.connected ? "Connected" : "Not Connected"}
                  </span>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                    Account Label / Client ID
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={cfg.account_label}
                    placeholder={card.placeholderLabel}
                    onChange={(e) =>
                      setCouriers((prev) => ({
                        ...prev,
                        [card.key]: {
                          ...prev[card.key],
                          account_label: e.target.value,
                        },
                      }))
                    }
                    className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                    Partner Tracking URL Template (use &#123;awb&#125;)
                  </label>
                  <input
                    type="text"
                    maxLength={320}
                    value={cfg.tracking_url_template ?? card.placeholderTrackingUrl}
                    placeholder={card.placeholderTrackingUrl}
                    onChange={(e) =>
                      setCouriers((prev) => ({
                        ...prev,
                        [card.key]: {
                          ...prev[card.key],
                          tracking_url_template: e.target.value,
                        },
                      }))
                    }
                    className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 font-mono text-xs text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                  />
                </div>

                <AdminToggle
                  checked={cfg.enabled}
                  disabled={isBusy}
                  onChange={(next) => {
                    const nextCouriers: StoreConfig["couriers"] = {
                      ...couriers,
                      [card.key]: {
                        ...cfg,
                        enabled: next,
                      },
                    };
                    void persistCouriers(
                      nextCouriers,
                      card.key,
                      `${card.name} ${next ? "enabled" : "disabled"} for order dispatch.`
                    );
                  }}
                  label={`Enable ${card.name} Dispatch`}
                  description={`Show ${card.name} in Orders AWB generation dropdown.`}
                />
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#E7DED2] pt-4">
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => {
                    const nextConnected = !cfg.connected;
                    const nextCouriers: StoreConfig["couriers"] = {
                      ...couriers,
                      [card.key]: {
                        ...cfg,
                        connected: nextConnected,
                        enabled: nextConnected ? true : cfg.enabled,
                        account_label:
                          cfg.account_label.trim() || card.placeholderLabel,
                      },
                    };
                    void persistCouriers(
                      nextCouriers,
                      card.key,
                      nextConnected
                        ? `${card.name} account connected & enabled.`
                        : `${card.name} account disconnected.`
                    );
                  }}
                  className={cn(
                    "inline-flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 border px-4 py-2 text-xs font-bold tracking-[0.14em] uppercase transition-colors disabled:opacity-50",
                    cfg.connected
                      ? "border-[#8C4A30] bg-[#FCF9F3] text-[#8C4A30] hover:bg-[#F3EADD]"
                      : "border-[#461D28] bg-[#461D28] text-[#F8EDDA] hover:bg-[#31121B]"
                  )}
                >
                  <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {savingKey === card.key
                      ? "Updating..."
                      : cfg.connected
                        ? "Disconnect"
                        : "Connect"}
                  </span>
                </button>
              </div>
            </Card>
          );
        })}
      </div>

      <Card className="border-[#E7DED2] bg-[#F3EADD]/60 p-5">
        <p className="text-[11px] font-bold tracking-[0.16em] text-[#461D28] uppercase">
          Shipmozo &amp; Courier Adapter API Keys (Environment Variables)
        </p>
        <p className="mt-1.5 text-xs leading-relaxed text-[#695B53]">
          For live Shipmozo AWB &amp; parcel tracking, set{" "}
          <code className="bg-white px-1 font-mono text-[11px] text-[#461D28]">
            COURIER_PROVIDER=shipmozo
          </code>
          ,{" "}
          <code className="bg-white px-1 font-mono text-[11px] text-[#461D28]">
            SHIPMOZO_PUBLIC_KEY
          </code>
          ,{" "}
          <code className="bg-white px-1 font-mono text-[11px] text-[#461D28]">
            SHIPMOZO_PRIVATE_KEY
          </code>
          ,{" "}
          <code className="bg-white px-1 font-mono text-[11px] text-[#461D28]">
            SHIPMOZO_API_KEY
          </code>
          , and{" "}
          <code className="bg-white px-1 font-mono text-[11px] text-[#461D28]">
            SHIPMOZO_WAREHOUSE_ID
          </code>{" "}
          (plus Shiprocket / Delhivery / BlueDart tokens if enabled).
        </p>
      </Card>
    </div>
  );
}
