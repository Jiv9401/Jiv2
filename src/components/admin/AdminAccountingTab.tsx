"use client";

import { useMemo, useState } from "react";
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Plus,
  Receipt,
  Search,
  Trash2,
} from "lucide-react";
import type { AdminDashboardPayload } from "@/lib/admin/analytics";
import {
  matchesAdminDateRange,
  type AdminDateRangePreset,
} from "@/lib/admin/date-filters";
import { AdminDateFilterBar } from "@/components/admin/AdminDateFilterBar";
import type { BusinessExpense, LedgerEntryType } from "@/types/database";
import { formatINR } from "@/lib/utils";
import { Card } from "@/components/ui/card";

export interface AdminAccountingTabProps {
  data: AdminDashboardPayload;
  onRefresh: () => Promise<void>;
}

const LEDGER_TYPE_OPTIONS: { value: "all" | LedgerEntryType; label: string }[] =
  [
    { value: "all", label: "All Entries" },
    { value: "sale_revenue", label: "Sale Revenue" },
    { value: "gst_collected", label: "GST Collected" },
    { value: "cogs_inventory", label: "COGS / Inventory" },
    { value: "payment_gateway_fee", label: "Gateway Fee" },
    { value: "courier_expense", label: "Courier Expense" },
    { value: "weaver_payout", label: "Weaver Payout" },
    { value: "operating_expense", label: "Operating Expense" },
    { value: "refund_outflow", label: "Refund Outflow" },
  ];

const EXPENSE_CATEGORIES: BusinessExpense["category"][] = [
  "Weaver / Karigar Payout",
  "Packaging & Luxury Boxes",
  "Marketing & Lookbook Shoot",
  "Logistics & Insurance",
  "Atelier Operations",
];

function formatLedgerTypeLabel(type: LedgerEntryType): string {
  return type.replace(/_/g, " ");
}

export function AdminAccountingTab({
  data,
  onRefresh,
}: AdminAccountingTabProps) {
  const [entryFilter, setEntryFilter] = useState<"all" | LedgerEntryType>(
    "all"
  );
  const [ledgerDateRange, setLedgerDateRange] =
    useState<AdminDateRangePreset>("all");
  const [expenseDateRange, setExpenseDateRange] =
    useState<AdminDateRangePreset>("all");
  const [ledgerQuery, setLedgerQuery] = useState("");
  const [reconcilingId, setReconcilingId] = useState<string | null>(null);
  const [deletingLedgerId, setDeletingLedgerId] = useState<string | null>(null);
  const [deletingExpenseId, setDeletingExpenseId] = useState<string | null>(
    null
  );
  const [ledgerError, setLedgerError] = useState<string | null>(null);

  // Add Expense form state
  const [showExpenseForm, setShowExpenseForm] = useState(false);
  const [expenseDate, setExpenseDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [vendorName, setVendorName] = useState("");
  const [category, setCategory] = useState<BusinessExpense["category"]>(
    "Weaver / Karigar Payout"
  );
  const [invoiceNumber, setInvoiceNumber] = useState("");
  const [amountInr, setAmountInr] = useState("");
  const [gstInputCreditInr, setGstInputCreditInr] = useState("0");
  const [expenseStatus, setExpenseStatus] = useState<
    "paid" | "pending_approval"
  >("paid");
  const [expenseNotes, setExpenseNotes] = useState("");
  const [submittingExpense, setSubmittingExpense] = useState(false);
  const [expenseError, setExpenseError] = useState<string | null>(null);
  const [expenseSuccess, setExpenseSuccess] = useState<string | null>(null);

  const filteredLedger = useMemo(() => {
    const q = ledgerQuery.trim().toLowerCase();
    return data.ledger.filter((entry) => {
      if (entryFilter !== "all" && entry.entry_type !== entryFilter) {
        return false;
      }
      if (!matchesAdminDateRange(entry.entry_date, ledgerDateRange)) {
        return false;
      }
      if (!q) return true;
      return (
        entry.description.toLowerCase().includes(q) ||
        entry.category.toLowerCase().includes(q) ||
        (entry.order_number ?? "").toLowerCase().includes(q)
      );
    });
  }, [data.ledger, entryFilter, ledgerDateRange, ledgerQuery]);

  const filteredExpenses = useMemo(() => {
    return data.expenses.filter((expense) =>
      matchesAdminDateRange(expense.expense_date, expenseDateRange)
    );
  }, [data.expenses, expenseDateRange]);

  const filteredLedgerTotals = useMemo(() => {
    return filteredLedger.reduce(
      (acc, entry) => {
        acc.credit += Number(entry.credit_inr ?? 0);
        acc.debit += Number(entry.debit_inr ?? 0);
        acc.gst += Number(entry.gst_component_inr ?? 0);
        return acc;
      },
      { credit: 0, debit: 0, gst: 0 }
    );
  }, [filteredLedger]);

  async function handleDeleteLedgerEntry(entryId: string, label: string) {
    if (
      !window.confirm(
        `Delete ledger entry "${label}"? This will update ledger totals.`
      )
    ) {
      return;
    }
    setDeletingLedgerId(entryId);
    setLedgerError(null);
    try {
      const res = await fetch(
        `/api/admin/ledger?id=${encodeURIComponent(entryId)}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Failed to delete ledger entry");
      }
      await onRefresh();
    } catch (err) {
      setLedgerError(
        err instanceof Error ? err.message : "Failed to delete ledger entry"
      );
    } finally {
      setDeletingLedgerId(null);
    }
  }

  async function handleDeleteExpense(expenseId: string, vendor: string) {
    if (
      !window.confirm(
        `Delete expense entry for "${vendor}"? Paired ledger debit entries will also be cleaned up.`
      )
    ) {
      return;
    }
    setDeletingExpenseId(expenseId);
    setExpenseError(null);
    setExpenseSuccess(null);
    try {
      const res = await fetch(
        `/api/admin/expenses?id=${encodeURIComponent(expenseId)}`,
        { method: "DELETE" }
      );
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Failed to delete expense");
      }
      setExpenseSuccess(`Deleted expense record for ${vendor}.`);
      await onRefresh();
    } catch (err) {
      setExpenseError(
        err instanceof Error ? err.message : "Failed to delete expense"
      );
    } finally {
      setDeletingExpenseId(null);
    }
  }

  async function handleToggleReconcile(entryId: string, nextValue: boolean) {
    setReconcilingId(entryId);
    setLedgerError(null);
    try {
      const res = await fetch("/api/admin/ledger/reconcile", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entryId, reconciled: nextValue }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Failed to update reconciliation status");
      }
      await onRefresh();
    } catch (err) {
      setLedgerError(
        err instanceof Error ? err.message : "Reconciliation update failed"
      );
    } finally {
      setReconcilingId(null);
    }
  }

  async function handleCreateExpense(e: React.FormEvent) {
    e.preventDefault();
    setSubmittingExpense(true);
    setExpenseError(null);
    setExpenseSuccess(null);

    try {
      const parsedAmount = Number(amountInr);
      const parsedItc = Number(gstInputCreditInr || 0);
      if (!vendorName.trim()) {
        throw new Error("Vendor or Karigar Guild name is required.");
      }
      if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
        throw new Error("Please enter a valid positive amount in INR.");
      }

      const res = await fetch("/api/admin/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          expense_date: expenseDate,
          vendor_name: vendorName.trim(),
          category,
          invoice_number: invoiceNumber.trim() || null,
          amount_inr: parsedAmount,
          gst_input_credit_inr: Number.isFinite(parsedItc) ? parsedItc : 0,
          status: expenseStatus,
          notes: expenseNotes.trim() || null,
        }),
      });

      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as {
          error?: string;
        } | null;
        throw new Error(body?.error ?? "Unable to record expense");
      }

      setVendorName("");
      setInvoiceNumber("");
      setAmountInr("");
      setGstInputCreditInr("0");
      setExpenseNotes("");
      setShowExpenseForm(false);
      setExpenseSuccess(
        "Expense recorded and double-entry ledger updated automatically."
      );
      await onRefresh();
    } catch (err) {
      setExpenseError(
        err instanceof Error ? err.message : "Failed to save expense"
      );
    } finally {
      setSubmittingExpense(false);
    }
  }

  const { gstSummary } = data;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-semibold tracking-[0.22em] text-[#874E2B] uppercase">
          Indian GST &amp; Double-Entry Books
        </p>
        <h2 className="mt-1 font-serif text-2xl font-medium text-[#2D2020] sm:text-3xl">
          Accounting, GST Reconciliation &amp; Weaver Expenses
        </h2>
      </div>

      {/* GST Output vs Input Tax Credit Reconciliation Summary */}
      <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7DED2] pb-4">
          <div>
            <p className="text-[10px] font-semibold tracking-[0.2em] text-[#874E2B] uppercase">
              GSTR-1 / GSTR-3B Working Summary
            </p>
            <h3 className="mt-0.5 font-serif text-xl font-medium text-[#2D2020]">
              GST Output vs. Input Tax Credit (ITC)
            </h3>
          </div>
          <div className="bg-[#461D28] px-4 py-2 text-right text-[#FCF9F3]">
            <p className="text-[10px] font-semibold tracking-[0.18em] text-[#F8EDDA]/80 uppercase">
              Net GST Liability
            </p>
            <p className="font-serif text-xl font-semibold tabular-nums">
              {formatINR(gstSummary.netGstPayableInr)}
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <div className="border border-[#E7DED2] bg-[#FCF9F3] p-4">
            <p className="text-[10px] font-semibold tracking-[0.18em] text-[#695B53] uppercase">
              Output CGST
            </p>
            <p className="mt-1.5 font-serif text-xl font-semibold text-[#2D2020] tabular-nums">
              {formatINR(gstSummary.outputCgstInr)}
            </p>
          </div>
          <div className="border border-[#E7DED2] bg-[#FCF9F3] p-4">
            <p className="text-[10px] font-semibold tracking-[0.18em] text-[#695B53] uppercase">
              Output SGST
            </p>
            <p className="mt-1.5 font-serif text-xl font-semibold text-[#2D2020] tabular-nums">
              {formatINR(gstSummary.outputSgstInr)}
            </p>
          </div>
          <div className="border border-[#E7DED2] bg-[#FCF9F3] p-4">
            <p className="text-[10px] font-semibold tracking-[0.18em] text-[#695B53] uppercase">
              Output IGST
            </p>
            <p className="mt-1.5 font-serif text-xl font-semibold text-[#2D2020] tabular-nums">
              {formatINR(gstSummary.outputIgstInr)}
            </p>
          </div>
          <div className="border border-[#E7DED2] bg-[#F3EADD] p-4">
            <p className="text-[10px] font-semibold tracking-[0.18em] text-[#461D28] uppercase">
              Total Output GST
            </p>
            <p className="mt-1.5 font-serif text-xl font-semibold text-[#31121B] tabular-nums">
              {formatINR(gstSummary.totalOutputGstInr)}
            </p>
          </div>
          <div className="col-span-2 border border-[#874E2B]/35 bg-[#F3EADD]/65 p-4 sm:col-span-1">
            <p className="text-[10px] font-semibold tracking-[0.18em] text-[#874E2B] uppercase">
              Input Tax Credit
            </p>
            <p className="mt-1.5 font-serif text-xl font-semibold text-[#8C4A30] tabular-nums">
              - {formatINR(gstSummary.inputTaxCreditInr)}
            </p>
          </div>
        </div>
      </Card>

      {/* Double-Entry Ledger Table */}
      <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 border-b border-[#E7DED2] pb-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center bg-[#461D28] text-[#F8EDDA]">
              <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[10px] font-semibold tracking-[0.2em] text-[#874E2B] uppercase">
                Double-Entry Journal
              </p>
              <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                Accounting Ledger ({filteredLedger.length})
              </h3>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[200px] flex-1 sm:flex-initial">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#695B53]"
                aria-hidden="true"
              />
              <input
                type="search"
                maxLength={120}
                value={ledgerQuery}
                onChange={(e) => setLedgerQuery(e.target.value)}
                placeholder="Search order #, category..."
                aria-label="Search ledger entries"
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] pr-3 pl-9 text-xs text-[#2D2020] placeholder:text-[#695B53] focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <select
              value={entryFilter}
              onChange={(e) =>
                setEntryFilter(e.target.value as "all" | LedgerEntryType)
              }
              aria-label="Filter ledger by entry type"
              className="min-h-10 border border-[#E7DED2] bg-[#FCF9F3] px-3 text-xs font-medium text-[#2D2020] focus:border-[#461D28] focus:outline-none"
            >
              {LEDGER_TYPE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <a
              href="/api/admin/ledger/export"
              download="jiv-fashion-ledger.csv"
              className="inline-flex min-h-10 items-center justify-center gap-2 border border-[#31121B] bg-[#461D28] px-4 py-2 text-xs font-bold tracking-[0.14em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#682D3D]"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Export CSV</span>
            </a>
          </div>
        </div>

        <div className="mt-4 space-y-3">
          <AdminDateFilterBar
            value={ledgerDateRange}
            onChange={setLedgerDateRange}
            totalCount={data.ledger.length}
            filteredCount={filteredLedger.length}
            itemLabel="ledger entries"
          />

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="border border-[#E7DED2] bg-[#FCF9F3] px-3.5 py-2">
              <span className="text-[10px] font-bold tracking-[0.14em] text-[#695B53] uppercase">
                Period Credits
              </span>
              <p className="font-serif text-base font-semibold text-[#461D28] tabular-nums">
                {formatINR(filteredLedgerTotals.credit)}
              </p>
            </div>
            <div className="border border-[#E7DED2] bg-[#FCF9F3] px-3.5 py-2">
              <span className="text-[10px] font-bold tracking-[0.14em] text-[#695B53] uppercase">
                Period Debits
              </span>
              <p className="font-serif text-base font-semibold text-[#8C4A30] tabular-nums">
                {formatINR(filteredLedgerTotals.debit)}
              </p>
            </div>
            <div className="border border-[#E7DED2] bg-[#F3EADD] px-3.5 py-2">
              <span className="text-[10px] font-bold tracking-[0.14em] text-[#461D28] uppercase">
                Period GST Component
              </span>
              <p className="font-serif text-base font-semibold text-[#31121B] tabular-nums">
                {formatINR(filteredLedgerTotals.gst)}
              </p>
            </div>
          </div>
        </div>

        {ledgerError ? (
          <div className="mt-4 border border-[#8C4A30] bg-[#F3EADD] px-4 py-3 text-xs font-medium text-[#31121B]">
            {ledgerError}
          </div>
        ) : null}

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[880px] border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-[#E7DED2] text-[10px] font-semibold tracking-[0.18em] text-[#695B53] uppercase">
                <th className="py-3 pr-3">Date</th>
                <th className="py-3 pr-3">Order #</th>
                <th className="py-3 pr-3">Type</th>
                <th className="py-3 pr-3">Category &amp; Narration</th>
                <th className="py-3 pr-3">Mode</th>
                <th className="py-3 pr-3 text-right">Credit</th>
                <th className="py-3 pr-3 text-right">Debit</th>
                <th className="py-3 pr-3 text-right">GST</th>
                <th className="py-3 text-right">Reconcile &amp; Delete</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7DED2]/70">
              {filteredLedger.map((entry) => (
                <tr key={entry.id} className="hover:bg-[#FCF9F3]">
                  <td className="py-3 pr-3 whitespace-nowrap text-xs text-[#695B53] tabular-nums">
                    {entry.entry_date}
                  </td>
                  <td className="py-3 pr-3 font-mono text-xs whitespace-nowrap text-[#461D28]">
                    {entry.order_number ?? "—"}
                  </td>
                  <td className="py-3 pr-3 whitespace-nowrap">
                    <span className="border border-[#E7DED2] bg-[#F3EADD] px-2 py-0.5 text-[10px] font-bold tracking-[0.12em] text-[#461D28] uppercase">
                      {formatLedgerTypeLabel(entry.entry_type)}
                    </span>
                  </td>
                  <td className="py-3 pr-3">
                    <p className="font-semibold text-[#2D2020]">
                      {entry.category}
                    </p>
                    <p className="text-xs text-[#695B53]">
                      {entry.description}
                    </p>
                  </td>
                  <td className="py-3 pr-3 text-xs whitespace-nowrap text-[#695B53] uppercase">
                    {entry.payment_mode.replace("_", " ")}
                  </td>
                  <td className="py-3 pr-3 text-right font-semibold whitespace-nowrap text-[#461D28] tabular-nums">
                    {entry.credit_inr > 0 ? formatINR(entry.credit_inr) : "—"}
                  </td>
                  <td className="py-3 pr-3 text-right font-semibold whitespace-nowrap text-[#8C4A30] tabular-nums">
                    {entry.debit_inr > 0 ? formatINR(entry.debit_inr) : "—"}
                  </td>
                  <td className="py-3 pr-3 text-right whitespace-nowrap text-xs text-[#695B53] tabular-nums">
                    {entry.gst_component_inr > 0
                      ? formatINR(entry.gst_component_inr)
                      : "—"}
                  </td>
                  <td className="py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={reconcilingId === entry.id}
                        onClick={() => {
                          void handleToggleReconcile(
                            entry.id,
                            !entry.reconciled
                          );
                        }}
                        className={`inline-flex min-h-10 items-center gap-1.5 px-3 py-1.5 text-[11px] font-bold tracking-[0.12em] uppercase transition-colors disabled:opacity-50 ${
                          entry.reconciled
                            ? "bg-[#461D28] text-[#F8EDDA] hover:bg-[#682D3D]"
                            : "border border-[#874E2B] bg-[#FCF9F3] text-[#874E2B] hover:bg-[#F3EADD]"
                        }`}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {reconcilingId === entry.id
                            ? "Saving..."
                            : entry.reconciled
                              ? "Reconciled"
                              : "Reconcile"}
                        </span>
                      </button>

                      <button
                        type="button"
                        disabled={deletingLedgerId === entry.id}
                        onClick={() =>
                          void handleDeleteLedgerEntry(entry.id, entry.description)
                        }
                        className="inline-flex min-h-10 cursor-pointer items-center gap-1 border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11px] font-bold tracking-[0.08em] text-red-700 uppercase hover:bg-red-100 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {deletingLedgerId === entry.id ? "..." : "Delete"}
                        </span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredLedger.length === 0 ? (
                <tr>
                  <td
                    colSpan={9}
                    className="py-8 text-center text-sm text-[#695B53]"
                  >
                    No ledger entries match the current filter.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Business & Weaver Expense Tracker */}
      <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-3 border-b border-[#E7DED2] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center bg-[#F3EADD] text-[#874E2B]">
              <Receipt className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-[10px] font-semibold tracking-[0.2em] text-[#874E2B] uppercase">
                Karigar Guild &amp; Atelier Outflows
              </p>
              <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                Business &amp; Weaver Expense Tracker ({data.expenses.length})
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setShowExpenseForm((prev) => !prev);
              setExpenseError(null);
            }}
            className="inline-flex min-h-10 items-center justify-center gap-2 border border-[#31121B] bg-[#461D28] px-4 py-2 text-xs font-bold tracking-[0.14em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#682D3D]"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{showExpenseForm ? "Close Form" : "Add Expense"}</span>
          </button>
        </div>

        {expenseSuccess ? (
          <div className="mt-4 border border-[#461D28]/30 bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#461D28]">
            {expenseSuccess}
          </div>
        ) : null}

        {showExpenseForm ? (
          <form
            onSubmit={handleCreateExpense}
            className="mt-5 space-y-4 border border-[#E7DED2] bg-[#FCF9F3] p-4 sm:p-5"
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Expense Date
                </label>
                <input
                  type="date"
                  required
                  value={expenseDate}
                  onChange={(e) => setExpenseDate(e.target.value)}
                  className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Vendor / Weaver Guild
                </label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={vendorName}
                  onChange={(e) => setVendorName(e.target.value)}
                  placeholder="e.g., Varanasi Silk Loom Guild"
                  className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) =>
                    setCategory(e.target.value as BusinessExpense["category"])
                  }
                  className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                >
                  {EXPENSE_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Invoice #
                </label>
                <input
                  type="text"
                  maxLength={80}
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  placeholder="e.g., VNS-2026-904"
                  className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Total Amount (INR)
                </label>
                <input
                  type="number"
                  min={1}
                  required
                  value={amountInr}
                  onChange={(e) => setAmountInr(e.target.value)}
                  placeholder="25000"
                  className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  GST Input Credit (INR)
                </label>
                <input
                  type="number"
                  min={0}
                  value={gstInputCreditInr}
                  onChange={(e) => setGstInputCreditInr(e.target.value)}
                  placeholder="0"
                  className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Payment Status
                </label>
                <select
                  value={expenseStatus}
                  onChange={(e) =>
                    setExpenseStatus(
                      e.target.value as "paid" | "pending_approval"
                    )
                  }
                  className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                >
                  <option value="paid">Paid</option>
                  <option value="pending_approval">Pending Approval</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Notes
                </label>
                <input
                  type="text"
                  maxLength={500}
                  value={expenseNotes}
                  onChange={(e) => setExpenseNotes(e.target.value)}
                  placeholder="Loom batch reference or settlement note"
                  className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>
            </div>

            {expenseError ? (
              <p className="text-xs font-semibold text-[#8C4A30]">
                {expenseError}
              </p>
            ) : null}

            <div className="flex flex-wrap justify-end gap-3">
              <button
                type="button"
                onClick={() => setShowExpenseForm(false)}
                className="min-h-10 border border-[#E7DED2] bg-white px-4 py-2 text-xs font-semibold tracking-[0.14em] text-[#695B53] uppercase hover:border-[#461D28] hover:text-[#461D28]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingExpense}
                className="min-h-10 border border-[#31121B] bg-[#461D28] px-5 py-2 text-xs font-bold tracking-[0.14em] text-[#F8EDDA] uppercase hover:bg-[#682D3D] disabled:opacity-50"
              >
                {submittingExpense ? "Recording..." : "Save Expense & Post Ledger"}
              </button>
            </div>
          </form>
        ) : null}

        <div className="mt-4">
          <AdminDateFilterBar
            value={expenseDateRange}
            onChange={setExpenseDateRange}
            totalCount={data.expenses.length}
            filteredCount={filteredExpenses.length}
            itemLabel="expenses"
          />
        </div>

        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-[#E7DED2] text-[10px] font-semibold tracking-[0.18em] text-[#695B53] uppercase">
                <th className="py-3 pr-3">Date</th>
                <th className="py-3 pr-3">Vendor / Guild</th>
                <th className="py-3 pr-3">Category</th>
                <th className="py-3 pr-3">Invoice #</th>
                <th className="py-3 pr-3 text-right">Amount</th>
                <th className="py-3 pr-3 text-right">GST ITC</th>
                <th className="py-3 text-right">Status &amp; Delete</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E7DED2]/70">
              {filteredExpenses.map((expense) => (
                <tr key={expense.id} className="hover:bg-[#FCF9F3]">
                  <td className="py-3 pr-3 whitespace-nowrap text-xs text-[#695B53] tabular-nums">
                    {expense.expense_date}
                  </td>
                  <td className="py-3 pr-3">
                    <p className="font-semibold text-[#2D2020]">
                      {expense.vendor_name}
                    </p>
                    {expense.notes ? (
                      <p className="text-xs text-[#695B53]">{expense.notes}</p>
                    ) : null}
                  </td>
                  <td className="py-3 pr-3 text-xs text-[#461D28]">
                    {expense.category}
                  </td>
                  <td className="py-3 pr-3 font-mono text-xs text-[#695B53]">
                    {expense.invoice_number ?? "—"}
                  </td>
                  <td className="py-3 pr-3 text-right font-semibold whitespace-nowrap text-[#2D2020] tabular-nums">
                    {formatINR(expense.amount_inr)}
                  </td>
                  <td className="py-3 pr-3 text-right whitespace-nowrap text-xs text-[#874E2B] tabular-nums">
                    {formatINR(expense.gst_input_credit_inr)}
                  </td>
                  <td className="py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-2">
                      <span
                        className={`inline-flex px-2.5 py-1 text-[10px] font-bold tracking-[0.12em] uppercase ${
                          expense.status === "paid"
                            ? "bg-[#461D28] text-[#F8EDDA]"
                            : "border border-[#874E2B]/40 bg-[#F3EADD] text-[#874E2B]"
                        }`}
                      >
                        {expense.status === "paid" ? "Paid" : "Pending Approval"}
                      </span>

                      <button
                        type="button"
                        disabled={deletingExpenseId === expense.id}
                        onClick={() =>
                          void handleDeleteExpense(
                            expense.id,
                            expense.vendor_name
                          )
                        }
                        className="inline-flex min-h-9 cursor-pointer items-center gap-1 border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-bold tracking-[0.08em] text-red-700 uppercase hover:bg-red-100 disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {deletingExpenseId === expense.id ? "..." : "Delete"}
                        </span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredExpenses.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-8 text-center text-sm text-[#695B53]"
                  >
                    No expenses match the selected period.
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
