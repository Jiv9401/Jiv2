"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  LogOut,
  Mail,
  MessageCircle,
  Phone,
  Search,
  Trash2,
  UserCheck,
} from "lucide-react";
import type { AdminDashboardPayload } from "@/lib/admin/analytics";
import {
  matchesAdminDateRange,
  type AdminDateRangePreset,
} from "@/lib/admin/date-filters";
import { AdminDateFilterBar } from "@/components/admin/AdminDateFilterBar";
import { formatINR } from "@/lib/utils";
import type { SignedInCustomerRecord } from "@/types/database";

function extractPhoneLast10Client(phone?: string | null): string {
  const digits = (phone ?? "").replace(/\D/g, "");
  return digits.length >= 10 ? digits.slice(-10) : digits;
}

function buildWhatsAppUrl(phone: string, text: string): string | null {
  const digits = phone.replace(/\D/g, "");
  if (!digits) return null;
  const waDigits = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${waDigits}?text=${encodeURIComponent(text)}`;
}

export interface SignedInCustomersSectionProps {
  data: AdminDashboardPayload;
  onRefresh: () => Promise<void>;
}

export function SignedInCustomersSection({
  data,
  onRefresh,
}: SignedInCustomersSectionProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "signed_out">("all");
  const [dateRange, setDateRange] = useState<AdminDateRangePreset>("all");
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const records = useMemo(
    () => data.signedInCustomers ?? [],
    [data.signedInCustomers]
  );

  const orderStatsByIdentity = useMemo(() => {
    const byPhone = new Map<string, { count: number; spend: number }>();
    const byEmail = new Map<string, { count: number; spend: number }>();

    for (const order of data.orders) {
      if (order.order_status === "cancelled" || order.order_status === "refunded") {
        continue;
      }
      const p10 = extractPhoneLast10Client(order.customer_phone);
      if (p10) {
        const cur = byPhone.get(p10) ?? { count: 0, spend: 0 };
        cur.count += 1;
        cur.spend += Number(order.total_inr ?? 0);
        byPhone.set(p10, cur);
      }
      const email = order.customer_email?.trim().toLowerCase();
      if (email) {
        const cur = byEmail.get(email) ?? { count: 0, spend: 0 };
        cur.count += 1;
        cur.spend += Number(order.total_inr ?? 0);
        byEmail.set(email, cur);
      }
    }

    return { byPhone, byEmail };
  }, [data.orders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((rec) => {
      if (statusFilter !== "all" && rec.status !== statusFilter) {
        return false;
      }
      if (!matchesAdminDateRange(rec.last_signed_in_at, dateRange)) {
        return false;
      }
      if (!q) return true;
      const addrText = rec.saved_address
        ? `${rec.saved_address.city} ${rec.saved_address.state} ${rec.saved_address.pincode}`
        : "";
      const hay = `${rec.full_name ?? ""} ${rec.phone_e164} ${rec.phone_last10} ${rec.email ?? ""} ${addrText}`.toLowerCase();
      return hay.includes(q);
    });
  }, [records, statusFilter, dateRange, search]);

  const activeCount = useMemo(
    () => records.filter((r) => r.status === "active").length,
    [records]
  );
  const smsVerifiedCount = useMemo(
    () => records.filter((r) => r.phone_verified).length,
    [records]
  );
  const emailVerifiedCount = useMemo(
    () => records.filter((r) => r.email_verified).length,
    [records]
  );

  async function handleDeleteRecord(record: SignedInCustomerRecord) {
    const label =
      record.full_name ||
      record.phone_e164 ||
      record.email ||
      "this signed-in customer";
    if (!window.confirm(`Remove sign-in record for "${label}"?`)) {
      return;
    }

    setDeletingId(record.id);
    setError(null);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "delete_signin",
          id: record.id,
        }),
      });
      const body = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!res.ok) {
        throw new Error(body?.error ?? "Failed to remove sign-in record.");
      }
      setFeedback(`Removed sign-in record for ${label}.`);
      await onRefresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to remove sign-in record."
      );
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-6">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="border border-[#E7DED2] bg-white p-4">
          <p className="text-[10px] font-bold tracking-[0.16em] text-[#874E2B] uppercase">
            Total Signed-In Customers
          </p>
          <p className="mt-1.5 font-serif text-2xl font-bold text-[#2D2020]">
            {records.length}
          </p>
        </div>
        <div className="border border-[#E7DED2] bg-white p-4">
          <p className="text-[10px] font-bold tracking-[0.16em] text-[#175B43] uppercase">
            Active Sessions
          </p>
          <p className="mt-1.5 font-serif text-2xl font-bold text-[#175B43]">
            {activeCount}
          </p>
        </div>
        <div className="border border-[#E7DED2] bg-white p-4">
          <p className="text-[10px] font-bold tracking-[0.16em] text-[#461D28] uppercase">
            Mobile OTP Verified
          </p>
          <p className="mt-1.5 font-serif text-2xl font-bold text-[#461D28]">
            {smsVerifiedCount}
          </p>
        </div>
        <div className="border border-[#E7DED2] bg-white p-4">
          <p className="text-[10px] font-bold tracking-[0.16em] text-[#695B53] uppercase">
            Email OTP Verified
          </p>
          <p className="mt-1.5 font-serif text-2xl font-bold text-[#2D2020]">
            {emailVerifiedCount}
          </p>
        </div>
      </div>

      {/* Main Card */}
      <div className="border border-[#E7DED2] bg-white p-5 sm:p-6">
        <div className="mb-4 flex flex-col gap-3 border-b border-[#E7DED2] pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <span className="text-[10px] font-bold tracking-[0.2em] text-[#874E2B] uppercase">
              Customer OTP Authentication Directory
            </span>
            <h2 className="font-serif text-2xl font-medium text-[#2D2020]">
              Active Sign-In Customers
            </h2>
            <p className="mt-1 text-xs text-[#695B53]">
              Customers who verified their mobile number or email via OTP sign-in.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[230px] flex-1 sm:flex-initial">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#695B53]"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, phone, email, city..."
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] pr-3 pl-8 text-xs text-[#2D2020] focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <div className="flex items-center border border-[#E7DED2] bg-[#FCF9F3]">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "active", label: "Active" },
                  { id: "signed_out", label: "Signed Out" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`min-h-10 cursor-pointer px-3 text-[11px] font-semibold tracking-[0.1em] uppercase transition-colors ${
                    statusFilter === tab.id
                      ? "bg-[#461D28] text-[#F8EDDA]"
                      : "text-[#52433D] hover:text-[#2D2020]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mb-4">
          <AdminDateFilterBar
            value={dateRange}
            onChange={setDateRange}
            totalCount={records.length}
            filteredCount={filtered.length}
            itemLabel="signed-in accounts"
          />
        </div>

        {feedback ? (
          <div className="mb-4 border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
            {feedback}
          </div>
        ) : null}
        {error ? (
          <div className="mb-4 border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
            {error}
          </div>
        ) : null}

        {filtered.length === 0 ? (
          <div className="border border-dashed border-[#E7DED2] bg-[#FCF9F3] px-5 py-10 text-center">
            <UserCheck
              className="mx-auto mb-2.5 h-7 w-7 text-[#AA8D83]"
              aria-hidden="true"
            />
            <p className="font-serif text-lg font-medium text-[#2D2020]">
              No signed-in customer records match these filters
            </p>
            <p className="mt-1 text-xs text-[#695B53]">
              Whenever a shopper verifies their mobile or email OTP on `/account` or checkout, their profile and session details appear here automatically.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[780px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#E7DED2] text-[10px] font-bold tracking-[0.14em] text-[#695B53] uppercase">
                  <th className="py-3 pr-3">Customer</th>
                  <th className="py-3 pr-3">Verified Contact</th>
                  <th className="py-3 pr-3">Saved Address</th>
                  <th className="py-3 pr-3">Orders &amp; Spend</th>
                  <th className="py-3 pr-3">Session &amp; Last Sign-In</th>
                  <th className="py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7DED2]">
                {filtered.map((rec) => {
                  const phoneMatch = rec.phone_last10
                    ? orderStatsByIdentity.byPhone.get(rec.phone_last10)
                    : undefined;
                  const emailMatch = rec.email
                    ? orderStatsByIdentity.byEmail.get(rec.email.toLowerCase())
                    : undefined;
                  const stats =
                    phoneMatch && emailMatch
                      ? phoneMatch.count >= emailMatch.count
                        ? phoneMatch
                        : emailMatch
                      : phoneMatch ?? emailMatch ?? { count: 0, spend: 0 };

                  const waHref = rec.phone_e164
                    ? buildWhatsAppUrl(
                        rec.phone_e164,
                        `Namaste ${rec.full_name || "Patron"}, welcome to JIV FASHION Atelier! Let us know if you need any styling or sizing assistance.`
                      )
                    : null;

                  return (
                    <tr key={rec.id} className="align-top">
                      <td className="py-3.5 pr-3">
                        <p className="font-semibold text-[#2D2020]">
                          {rec.full_name || "Signed-In Patron"}
                        </p>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex border border-[#E7DED2] bg-[#FCF9F3] px-1.5 py-0.5 text-[10px] font-semibold text-[#461D28] uppercase">
                            {rec.auth_channel === "sms" ? "SMS OTP" : "Email OTP"}
                          </span>
                          <span className="text-[10px] text-[#695B53]">
                            {rec.sign_in_count}{" "}
                            {rec.sign_in_count === 1 ? "sign-in" : "sign-ins"}
                          </span>
                        </div>
                      </td>

                      <td className="py-3.5 pr-3">
                        {rec.phone_e164 ? (
                          <div className="flex items-center gap-1.5 font-medium text-[#2D2020]">
                            <Phone className="h-3 w-3 text-[#874E2B]" aria-hidden="true" />
                            <span>{rec.phone_e164}</span>
                            {rec.phone_verified ? (
                              <CheckCircle2
                                className="h-3 w-3 text-emerald-700"
                                aria-label="Phone verified"
                              />
                            ) : null}
                          </div>
                        ) : null}
                        {rec.email ? (
                          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#52433D]">
                            <Mail className="h-3 w-3 text-[#874E2B]" aria-hidden="true" />
                            <span>{rec.email}</span>
                            {rec.email_verified ? (
                              <CheckCircle2
                                className="h-3 w-3 text-emerald-700"
                                aria-label="Email verified"
                              />
                            ) : null}
                          </div>
                        ) : null}
                      </td>

                      <td className="py-3.5 pr-3 text-[11px] text-[#52433D]">
                        {rec.saved_address &&
                        (rec.saved_address.city || rec.saved_address.line1) ? (
                          <div>
                            <p className="max-w-[200px] truncate text-[#2D2020]">
                              {rec.saved_address.line1}
                            </p>
                            <p>
                              {[
                                rec.saved_address.city,
                                rec.saved_address.state,
                                rec.saved_address.pincode,
                              ]
                                .filter(Boolean)
                                .join(", ")}
                            </p>
                          </div>
                        ) : (
                          <span className="text-[#8E7D75]">Not saved yet</span>
                        )}
                      </td>

                      <td className="py-3.5 pr-3">
                        <p className="font-semibold text-[#2D2020]">
                          {stats.count} {stats.count === 1 ? "order" : "orders"}
                        </p>
                        <p className="text-[11px] text-[#695B53]">
                          {formatINR(stats.spend)}
                        </p>
                      </td>

                      <td className="py-3.5 pr-3">
                        {rec.status === "active" ? (
                          <span className="inline-flex items-center gap-1 border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800 uppercase">
                            <UserCheck className="h-3 w-3" aria-hidden="true" />
                            Active
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 border border-stone-300 bg-stone-100 px-2 py-0.5 text-[10px] font-bold text-stone-700 uppercase">
                            <LogOut className="h-3 w-3" aria-hidden="true" />
                            Signed Out
                          </span>
                        )}
                        <p className="mt-1 text-[11px] text-[#52433D]">
                          {new Date(rec.last_signed_in_at).toLocaleString("en-IN")}
                        </p>
                      </td>

                      <td className="py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {waHref ? (
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex min-h-9 items-center gap-1 border border-emerald-300 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100"
                            >
                              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>WhatsApp</span>
                            </a>
                          ) : null}
                          <button
                            type="button"
                            disabled={deletingId === rec.id}
                            onClick={() => void handleDeleteRecord(rec)}
                            className="inline-flex min-h-9 cursor-pointer items-center gap-1 border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-semibold text-red-700 hover:bg-red-100 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {deletingId === rec.id ? "Removing..." : "Delete"}
                            </span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
