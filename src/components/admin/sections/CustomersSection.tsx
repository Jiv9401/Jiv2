"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  Ban,
  Check,
  CheckCircle2,
  Copy,
  Mail,
  MessageCircle,
  MessageSquare,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Users,
} from "lucide-react";
import type { AdminDashboardPayload } from "@/lib/admin/analytics";
import {
  matchesAdminDateRange,
  type AdminDateRangePreset,
} from "@/lib/admin/date-filters";
import { AdminDateFilterBar } from "@/components/admin/AdminDateFilterBar";
import { formatINR } from "@/lib/utils";
import { Card } from "@/components/ui/card";

export interface AdminCustomersSectionProps {
  data: AdminDashboardPayload;
  onRefresh: () => Promise<void>;
}

type CustomersSubTab = "customers" | "enquiries" | "newsletter" | "blocked";

function extractWhatsAppDigits(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 10) return `91${digits}`;
  if (digits.length > 10 && digits.startsWith("91")) return digits;
  return digits;
}

export function AdminCustomersSection({
  data,
  onRefresh,
}: AdminCustomersSectionProps) {
  const [subTab, setSubTab] = useState<CustomersSubTab>("customers");
  const [query, setQuery] = useState("");
  const [dateRange, setDateRange] = useState<AdminDateRangePreset>("all");
  const [enquiryFilter, setEnquiryFilter] = useState<
    "all" | "open" | "resolved"
  >("all");
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedEmails, setCopiedEmails] = useState(false);

  // Block number form state
  const [blockPhone, setBlockPhone] = useState("");
  const [blockReason, setBlockReason] = useState("");
  const [blockingNew, setBlockingNew] = useState(false);

  const openEnquiriesCount = data.enquiries.filter(
    (e) => e.status === "open"
  ).length;

  const filteredCustomers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.customerRecords.filter((c) => {
      if (!matchesAdminDateRange(c.lastOrderDate, dateRange)) {
        return false;
      }
      if (!q) return true;
      return (
        c.customerName.toLowerCase().includes(q) ||
        c.customerEmail.toLowerCase().includes(q) ||
        c.customerPhone.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q) ||
        c.state.toLowerCase().includes(q)
      );
    });
  }, [data.customerRecords, dateRange, query]);

  const filteredEnquiries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.enquiries.filter((enq) => {
      if (!matchesAdminDateRange(enq.created_at, dateRange)) {
        return false;
      }
      if (enquiryFilter !== "all" && enq.status !== enquiryFilter) {
        return false;
      }
      if (!q) return true;
      return (
        enq.name.toLowerCase().includes(q) ||
        enq.phone.toLowerCase().includes(q) ||
        enq.email.toLowerCase().includes(q) ||
        enq.message.toLowerCase().includes(q)
      );
    });
  }, [data.enquiries, dateRange, enquiryFilter, query]);

  const filteredSubscribers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.subscribers.filter((s) => {
      if (!matchesAdminDateRange(s.created_at, dateRange)) {
        return false;
      }
      if (!q) return true;
      return (
        s.email.toLowerCase().includes(q) || s.source.toLowerCase().includes(q)
      );
    });
  }, [data.subscribers, dateRange, query]);

  const filteredBlocked = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.blockedNumbers.filter((b) => {
      if (!matchesAdminDateRange(b.blocked_at, dateRange)) {
        return false;
      }
      if (!q) return true;
      return (
        b.phone.toLowerCase().includes(q) || b.reason.toLowerCase().includes(q)
      );
    });
  }, [data.blockedNumbers, dateRange, query]);

  async function callCustomersApi(payload: Record<string, unknown>) {
    const res = await fetch("/api/admin/customers", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const body = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      throw new Error(body?.error ?? "Customer action failed");
    }
    return res.json();
  }

  async function handleToggleCustomerBlock(
    phone: string,
    currentlyBlocked: boolean,
    key: string
  ) {
    setBusyKey(key);
    setFeedback(null);
    setError(null);
    try {
      if (currentlyBlocked) {
        await callCustomersApi({ action: "unblock_number", phone });
        setFeedback(`Unblocked ${phone} for checkout & enquiries.`);
      } else {
        await callCustomersApi({
          action: "block_number",
          phone,
          reason: "Blocked by Atelier Staff from Customers desk",
        });
        setFeedback(`Blocked ${phone} from placing checkout orders.`);
      }
      await onRefresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update block status"
      );
    } finally {
      setBusyKey(null);
    }
  }

  async function handleResolveEnquiry(
    id: string,
    nextStatus: "resolved" | "open"
  ) {
    setBusyKey(`enq-${id}`);
    setFeedback(null);
    setError(null);
    try {
      await callCustomersApi({
        action: "resolve_enquiry",
        id,
        status: nextStatus,
      });
      setFeedback(
        nextStatus === "resolved"
          ? "Enquiry marked as resolved."
          : "Enquiry reopened."
      );
      await onRefresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update enquiry"
      );
    } finally {
      setBusyKey(null);
    }
  }

  async function handleBlockNewSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!blockPhone.trim()) return;
    setBlockingNew(true);
    setFeedback(null);
    setError(null);
    try {
      await callCustomersApi({
        action: "block_number",
        phone: blockPhone.trim(),
        reason: blockReason.trim() || "Blocked via Admin Guard",
      });
      setFeedback(`Number ${blockPhone.trim()} added to checkout blocklist.`);
      setBlockPhone("");
      setBlockReason("");
      await onRefresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Unable to block phone number"
      );
    } finally {
      setBlockingNew(false);
    }
  }

  async function handleUnblockEntry(id: string, phone: string) {
    setBusyKey(`blk-${id}`);
    setFeedback(null);
    setError(null);
    try {
      await callCustomersApi({ action: "unblock_number", id, phone });
      setFeedback(`Removed ${phone} from blocked numbers.`);
      await onRefresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to unblock phone number"
      );
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDeleteCustomer(cust: AdminDashboardPayload["customerRecords"][number]) {
    if (
      !window.confirm(
        `Delete customer "${cust.customerName}" and their ${cust.ordersCount} order(s) permanently?`
      )
    ) {
      return;
    }
    setBusyKey(`del-cust-${cust.key}`);
    setFeedback(null);
    setError(null);
    try {
      await callCustomersApi({
        action: "delete_customer",
        ...(cust.customerPhone ? { phone: cust.customerPhone } : {}),
        ...(cust.customerEmail ? { email: cust.customerEmail } : {}),
      });
      setFeedback(`Deleted customer "${cust.customerName}" and associated order records.`);
      await onRefresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete customer"
      );
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDeleteEnquiry(id: string, name: string) {
    if (!window.confirm(`Delete enquiry from "${name}" permanently?`)) {
      return;
    }
    setBusyKey(`del-enq-${id}`);
    setFeedback(null);
    setError(null);
    try {
      await callCustomersApi({ action: "delete_enquiry", id });
      setFeedback(`Deleted enquiry from ${name}.`);
      await onRefresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete enquiry"
      );
    } finally {
      setBusyKey(null);
    }
  }

  async function handleDeleteSubscriber(id: string, email: string) {
    if (!window.confirm(`Delete newsletter subscriber "${email}"?`)) {
      return;
    }
    setBusyKey(`del-sub-${id}`);
    setFeedback(null);
    setError(null);
    try {
      await callCustomersApi({ action: "delete_subscriber", id });
      setFeedback(`Removed ${email} from newsletter subscribers.`);
      await onRefresh();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to delete subscriber"
      );
    } finally {
      setBusyKey(null);
    }
  }

  async function handleCopySubscribers() {
    try {
      const list = data.subscribers.map((s) => s.email).join(", ");
      await navigator.clipboard.writeText(list);
      setCopiedEmails(true);
      setTimeout(() => setCopiedEmails(false), 2000);
    } catch {
      setCopiedEmails(false);
    }
  }

  const subTabs: {
    id: CustomersSubTab;
    label: string;
    count: number;
    icon: typeof Users;
  }[] = [
    {
      id: "customers",
      label: "Customers",
      count: data.customerRecords.length,
      icon: Users,
    },
    {
      id: "enquiries",
      label: "Enquiries",
      count: openEnquiriesCount,
      icon: MessageSquare,
    },
    {
      id: "newsletter",
      label: "Newsletter",
      count: data.subscribers.length,
      icon: Mail,
    },
    {
      id: "blocked",
      label: "Blocked Numbers",
      count: data.blockedNumbers.length,
      icon: ShieldAlert,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold tracking-[0.22em] text-[#874E2B] uppercase">
            Client Directory &amp; Trust Guard
          </p>
          <h2 className="mt-1 font-serif text-2xl font-medium text-[#2D2020] sm:text-3xl">
            Customers, Enquiries &amp; Blocked Numbers
          </h2>
        </div>

        <div className="relative min-w-[230px]">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#695B53]"
            aria-hidden="true"
          />
          <input
            type="search"
            maxLength={120}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, phone, email..."
            aria-label="Search customers section"
            className="min-h-10 w-full border border-[#E7DED2] bg-white pr-3 pl-9 text-xs text-[#2D2020] placeholder:text-[#695B53] focus:border-[#461D28] focus:outline-none"
          />
        </div>
      </div>

      {/* 4 Sub-Tab Pills */}
      <div
        role="tablist"
        aria-label="Customer directory tabs"
        className="flex flex-wrap gap-2 border-b border-[#E7DED2] pb-3"
      >
        {subTabs.map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(tab.id)}
              className={`inline-flex min-h-10 items-center gap-2 border px-4 py-2 text-xs font-bold tracking-[0.12em] uppercase transition-colors ${
                active
                  ? "border-[#31121B] bg-[#461D28] text-[#F8EDDA]"
                  : "border-[#E7DED2] bg-white text-[#2D2020] hover:border-[#461D28] hover:bg-[#F3EADD]"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.5 text-[10px] tabular-nums ${
                  active
                    ? "bg-[#31121B] text-[#F8EDDA]"
                    : "bg-[#F3EADD] text-[#461D28]"
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      <AdminDateFilterBar value={dateRange} onChange={setDateRange} />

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

      {/* 1. Customers (who ordered) */}
      {subTab === "customers" ? (
        <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
          <div className="border-b border-[#E7DED2] pb-4">
            <p className="text-[10px] font-semibold tracking-[0.2em] text-[#874E2B] uppercase">
              Verified Buyers
            </p>
            <h3 className="mt-0.5 font-serif text-xl font-medium text-[#2D2020]">
              Customers Who Ordered ({filteredCustomers.length})
            </h3>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[#E7DED2] text-[10px] font-semibold tracking-[0.16em] text-[#695B53] uppercase">
                  <th className="py-3 pr-3">Customer &amp; City</th>
                  <th className="py-3 pr-3">Contact</th>
                  <th className="py-3 pr-3 text-right">Orders</th>
                  <th className="py-3 pr-3 text-right">Lifetime Spend</th>
                  <th className="py-3 pr-3">Latest Order</th>
                  <th className="py-3 text-right">Checkout Access</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7DED2]/70">
                {filteredCustomers.map((cust) => {
                  const isBusy = busyKey === `cust-${cust.key}`;
                  return (
                    <tr key={cust.key} className="hover:bg-[#FCF9F3]">
                      <td className="py-3.5 pr-3">
                        <p className="font-semibold text-[#2D2020]">
                          {cust.customerName}
                        </p>
                        <p className="text-[11px] text-[#695B53]">
                          {cust.city}, {cust.state}
                        </p>
                      </td>
                      <td className="py-3.5 pr-3">
                        <p className="text-xs text-[#2D2020]">
                          {cust.customerPhone}
                        </p>
                        <p className="text-[11px] text-[#695B53]">
                          {cust.customerEmail}
                        </p>
                      </td>
                      <td className="py-3.5 pr-3 text-right font-bold text-[#461D28] tabular-nums">
                        {cust.ordersCount}
                      </td>
                      <td className="py-3.5 pr-3 text-right font-serif text-base font-semibold text-[#31121B] tabular-nums">
                        {formatINR(cust.lifetimeValueInr)}
                      </td>
                      <td className="py-3.5 pr-3 whitespace-nowrap">
                        <p className="font-mono text-xs font-semibold text-[#461D28]">
                          {cust.lastOrderNumber}
                        </p>
                        <p className="text-[11px] text-[#695B53]">
                          {cust.lastOrderDate.slice(0, 10)}
                        </p>
                      </td>
                      <td className="py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            role="switch"
                            aria-checked={cust.isBlocked}
                            disabled={isBusy}
                            onClick={() => {
                              void handleToggleCustomerBlock(
                                cust.customerPhone,
                                cust.isBlocked,
                                `cust-${cust.key}`
                              );
                            }}
                            className={`inline-flex min-h-10 items-center gap-1.5 border px-3 py-1.5 text-[11px] font-bold tracking-[0.1em] uppercase transition-colors disabled:opacity-50 ${
                              cust.isBlocked
                                ? "border-[#31121B] bg-[#31121B] text-[#F8EDDA] hover:bg-[#461D28]"
                                : "border-[#E7DED2] bg-[#FCF9F3] text-[#8C4A30] hover:border-[#8C4A30]"
                            }`}
                          >
                            {cust.isBlocked ? (
                              <>
                                <ShieldCheck
                                  className="h-3.5 w-3.5"
                                  aria-hidden="true"
                                />
                                <span>Blocked · Unblock</span>
                              </>
                            ) : (
                              <>
                                <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Block Number</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={busyKey === `del-cust-${cust.key}`}
                            onClick={() => void handleDeleteCustomer(cust)}
                            className="inline-flex min-h-10 cursor-pointer items-center gap-1 border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-bold tracking-[0.08em] text-red-700 uppercase hover:bg-red-100 disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>
                              {busyKey === `del-cust-${cust.key}`
                                ? "..."
                                : "Delete"}
                            </span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {filteredCustomers.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      className="py-8 text-center text-sm text-[#695B53]"
                    >
                      No customers match your search.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      {/* 2. Enquiries (Resolve action) */}
      {subTab === "enquiries" ? (
        <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7DED2] pb-4">
            <div>
              <p className="text-[10px] font-semibold tracking-[0.2em] text-[#874E2B] uppercase">
                Bridal &amp; Drape Concierge Inbox
              </p>
              <h3 className="mt-0.5 font-serif text-xl font-medium text-[#2D2020]">
                Client Enquiries ({filteredEnquiries.length})
              </h3>
            </div>

            <div className="inline-flex border border-[#E7DED2] bg-[#FCF9F3] p-1">
              {(["all", "open", "resolved"] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setEnquiryFilter(status)}
                  className={`min-h-10 px-3 text-xs font-bold tracking-[0.12em] uppercase ${
                    enquiryFilter === status
                      ? "bg-[#461D28] text-[#F8EDDA]"
                      : "text-[#695B53] hover:text-[#461D28]"
                  }`}
                >
                  {status}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-4 space-y-3">
            {filteredEnquiries.map((enq) => {
              const isBusy = busyKey === `enq-${enq.id}`;
              const isOpen = enq.status === "open";
              const waDigits = extractWhatsAppDigits(enq.phone);
              const waReply = encodeURIComponent(
                `Namaste ${enq.name}, thank you for contacting JIV FASHION Atelier regarding your drape enquiry. How may our textile stylists assist you today?`
              );

              return (
                <div
                  key={enq.id}
                  className="flex flex-col justify-between gap-4 border border-[#E7DED2] bg-[#FCF9F3] p-4 lg:flex-row lg:items-center"
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-[#2D2020]">
                        {enq.name}
                      </span>
                      <span className="border border-[#E7DED2] bg-white px-2 py-0.5 font-mono text-[10px] font-semibold text-[#695B53] uppercase">
                        {enq.source.replace("_", " ")}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-bold uppercase ${
                          isOpen
                            ? "border border-[#874E2B]/40 bg-[#F3EADD] text-[#874E2B]"
                            : "bg-[#461D28] text-[#F8EDDA]"
                        }`}
                      >
                        {enq.status}
                      </span>
                      <span className="text-[11px] text-[#695B53]">
                        {enq.created_at.slice(0, 10)}
                      </span>
                    </div>

                    <p className="text-sm leading-relaxed text-[#2D2020]">
                      {enq.message}
                    </p>
                    <p className="text-xs text-[#695B53]">
                      {enq.phone} · {enq.email}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    {waDigits ? (
                      <a
                        href={`https://wa.me/${waDigits}?text=${waReply}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-10 items-center gap-1.5 border border-[#E7DED2] bg-white px-3 text-xs font-semibold text-[#461D28] hover:border-[#461D28]"
                      >
                        <MessageCircle
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                        <span>WhatsApp Reply</span>
                      </a>
                    ) : null}

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => {
                        void handleResolveEnquiry(
                          enq.id,
                          isOpen ? "resolved" : "open"
                        );
                      }}
                      className={`inline-flex min-h-10 items-center gap-1.5 border px-4 text-xs font-bold tracking-[0.12em] uppercase transition-colors disabled:opacity-50 ${
                        isOpen
                          ? "border-[#31121B] bg-[#461D28] text-[#F8EDDA] hover:bg-[#31121B]"
                          : "border-[#E7DED2] bg-white text-[#695B53] hover:border-[#461D28] hover:text-[#461D28]"
                      }`}
                    >
                      <CheckCircle2
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                      <span>{isOpen ? "Resolve" : "Reopen"}</span>
                    </button>

                    <button
                      type="button"
                      disabled={busyKey === `del-enq-${enq.id}`}
                      onClick={() =>
                        void handleDeleteEnquiry(enq.id, enq.name)
                      }
                      className="inline-flex min-h-10 cursor-pointer items-center gap-1 border border-red-200 bg-red-50 px-3 text-xs font-bold tracking-[0.1em] text-red-700 uppercase hover:bg-red-100 disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {busyKey === `del-enq-${enq.id}` ? "..." : "Delete"}
                      </span>
                    </button>
                  </div>
                </div>
              );
            })}
            {filteredEnquiries.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#695B53]">
                No client enquiries match this filter.
              </p>
            ) : null}
          </div>
        </Card>
      ) : null}

      {/* 3. Newsletter Sign-ups */}
      {subTab === "newsletter" ? (
        <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7DED2] pb-4">
            <div>
              <p className="text-[10px] font-semibold tracking-[0.2em] text-[#874E2B] uppercase">
                Private Preview List
              </p>
              <h3 className="mt-0.5 font-serif text-xl font-medium text-[#2D2020]">
                Newsletter Subscribers ({filteredSubscribers.length})
              </h3>
            </div>

            <button
              type="button"
              onClick={() => {
                void handleCopySubscribers();
              }}
              className="inline-flex min-h-10 items-center gap-1.5 border border-[#E7DED2] bg-[#FCF9F3] px-3.5 text-xs font-semibold text-[#461D28] hover:border-[#461D28] hover:bg-[#F3EADD]"
            >
              {copiedEmails ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copied All Emails</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Copy Email List</span>
                </>
              )}
            </button>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[#E7DED2] text-[10px] font-semibold tracking-[0.16em] text-[#695B53] uppercase">
                  <th className="py-3 pr-3">Subscriber Email</th>
                  <th className="py-3 pr-3">Signup Source</th>
                  <th className="py-3 pr-3 text-right">Joined Date</th>
                  <th className="py-3 text-right">Delete</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7DED2]/70">
                {filteredSubscribers.map((sub) => (
                  <tr key={sub.id} className="hover:bg-[#FCF9F3]">
                    <td className="py-3 pr-3 font-medium text-[#2D2020]">
                      {sub.email}
                    </td>
                    <td className="py-3 pr-3">
                      <span className="border border-[#E7DED2] bg-[#F3EADD] px-2 py-0.5 text-[10px] font-bold tracking-[0.1em] text-[#461D28] uppercase">
                        {sub.source.replace("_", " ")}
                      </span>
                    </td>
                    <td className="py-3 pr-3 text-right text-xs text-[#695B53] tabular-nums">
                      {sub.created_at.slice(0, 10)}
                    </td>
                    <td className="py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        disabled={busyKey === `del-sub-${sub.id}`}
                        onClick={() =>
                          void handleDeleteSubscriber(sub.id, sub.email)
                        }
                        className="inline-flex min-h-9 cursor-pointer items-center gap-1 border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-bold tracking-[0.08em] text-red-700 uppercase hover:bg-red-100 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {busyKey === `del-sub-${sub.id}` ? "..." : "Delete"}
                        </span>
                      </button>
                    </td>
                  </tr>
                ))}
                {filteredSubscribers.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="py-8 text-center text-sm text-[#695B53]"
                    >
                      No newsletter sign-ups match your search.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>
        </Card>
      ) : null}

      {/* 4. Blocked Numbers (Block / On-Off / Unblock) */}
      {subTab === "blocked" ? (
        <div className="space-y-6">
          <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
            <form onSubmit={handleBlockNewSubmit} className="space-y-4">
              <div className="border-b border-[#E7DED2] pb-3">
                <p className="text-[10px] font-semibold tracking-[0.2em] text-[#874E2B] uppercase">
                  Checkout &amp; RTO Fraud Guard
                </p>
                <h3 className="mt-0.5 font-serif text-xl font-medium text-[#2D2020]">
                  Block a Phone Number
                </h3>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-12">
                <div className="sm:col-span-4">
                  <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                    Phone Number *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={24}
                    value={blockPhone}
                    onChange={(e) => setBlockPhone(e.target.value)}
                    placeholder="+91 98XXXXXXXX"
                    className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-6">
                  <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                    Reason
                  </label>
                  <input
                    type="text"
                    maxLength={300}
                    value={blockReason}
                    onChange={(e) => setBlockReason(e.target.value)}
                    placeholder="Repeated unverified COD RTO or spam"
                    className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                  />
                </div>
                <div className="flex items-end sm:col-span-2">
                  <button
                    type="submit"
                    disabled={blockingNew}
                    className="min-h-10 w-full border border-[#31121B] bg-[#461D28] px-4 text-xs font-bold tracking-[0.12em] text-[#F8EDDA] uppercase hover:bg-[#31121B] disabled:opacity-50"
                  >
                    {blockingNew ? "Blocking..." : "Block"}
                  </button>
                </div>
              </div>
            </form>
          </Card>

          <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
            <div className="border-b border-[#E7DED2] pb-4">
              <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                Blocked Numbers ({filteredBlocked.length})
              </h3>
              <p className="mt-0.5 text-xs text-[#695B53]">
                Numbers listed below are automatically rejected (HTTP 403) at
                checkout. Toggle Off or click Unblock to restore access.
              </p>
            </div>

            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-[#E7DED2] text-[10px] font-semibold tracking-[0.16em] text-[#695B53] uppercase">
                    <th className="py-3 pr-3">Phone Number</th>
                    <th className="py-3 pr-3">Reason</th>
                    <th className="py-3 pr-3">Blocked Date</th>
                    <th className="py-3 text-right">Block Status / Unblock</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E7DED2]/70">
                  {filteredBlocked.map((entry) => {
                    const isBusy = busyKey === `blk-${entry.id}`;
                    return (
                      <tr key={entry.id} className="hover:bg-[#FCF9F3]">
                        <td className="py-3.5 pr-3 font-mono text-xs font-bold text-[#31121B]">
                          {entry.phone}
                        </td>
                        <td className="py-3.5 pr-3 text-xs text-[#2D2020]">
                          {entry.reason}
                        </td>
                        <td className="py-3.5 pr-3 text-xs whitespace-nowrap text-[#695B53] tabular-nums">
                          {entry.blocked_at.slice(0, 10)}
                        </td>
                        <td className="py-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              role="switch"
                              aria-checked={true}
                              aria-label={`Block status for ${entry.phone}`}
                              disabled={isBusy}
                              onClick={() => {
                                void handleUnblockEntry(entry.id, entry.phone);
                              }}
                              className="inline-flex min-h-10 items-center gap-2 border border-[#31121B] bg-[#461D28] px-3 text-[10px] font-bold tracking-[0.14em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B] disabled:opacity-50"
                            >
                              <span>Block On</span>
                              <span
                                aria-hidden="true"
                                className="inline-block h-2.5 w-2.5 bg-[#F8EDDA]"
                              />
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => {
                                void handleUnblockEntry(entry.id, entry.phone);
                              }}
                              className="inline-flex min-h-10 items-center gap-1.5 border border-[#E7DED2] bg-white px-3 text-xs font-semibold text-[#461D28] hover:border-[#461D28] hover:bg-[#F3EADD] disabled:opacity-50"
                            >
                              <ShieldCheck
                                className="h-3.5 w-3.5"
                                aria-hidden="true"
                              />
                              <span>{isBusy ? "Removing..." : "Unblock"}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredBlocked.length === 0 ? (
                    <tr>
                      <td
                        colSpan={4}
                        className="py-8 text-center text-sm text-[#695B53]"
                      >
                        No blocked phone numbers.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
