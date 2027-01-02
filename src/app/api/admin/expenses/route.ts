import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getDemoStoreMutable, recordAdminActivity } from "@/lib/data/store";
import { isValidUuid } from "@/lib/security/sanitize";
import {
  AdminExpenseCreateSchema,
  formatZodError,
} from "@/lib/security/validation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/supabase/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type {
  AccountingLedgerEntry,
  BusinessExpense,
} from "@/types/database";

export async function POST(request: NextRequest) {
  try {
    await requireRole(["admin", "accountant"]);

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload." },
        { status: 400 }
      );
    }

    const parsed = AdminExpenseCreateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: formatZodError(parsed.error) },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const amountInr = Math.round(data.amount_inr);
    if (amountInr <= 0) {
      return NextResponse.json(
        { error: "amount_inr must be greater than 0." },
        { status: 400 }
      );
    }

    const gstInputCreditInr = Math.min(
      amountInr,
      Math.max(0, Math.round(data.gst_input_credit_inr))
    );

    const nowIso = new Date().toISOString();
    const expenseDate = data.expense_date ?? nowIso.slice(0, 10);
    const vendorName = data.vendor_name;
    const category = data.category;
    const invoiceNumber =
      data.invoice_number && data.invoice_number.length > 0
        ? data.invoice_number
        : null;
    const status = data.status;
    const notes = data.notes && data.notes.length > 0 ? data.notes : null;

    const ledgerEntryType =
      category === "Weaver / Karigar Payout"
        ? "weaver_payout"
        : "operating_expense";

    const ledgerDescription = `${vendorName}${
      invoiceNumber ? ` (${invoiceNumber})` : ""
    }${notes ? ` — ${notes}` : ""}`;

    if (isSupabaseConfigured()) {
      const admin = createSupabaseAdminClient();
      if (!admin) {
        return NextResponse.json(
          { error: "Storage service is not configured." },
          { status: 500 }
        );
      }

      const { data: expense, error: expError } = await admin
        .from("business_expenses")
        .insert({
          expense_date: expenseDate,
          vendor_name: vendorName,
          category,
          invoice_number: invoiceNumber,
          amount_inr: amountInr,
          gst_input_credit_inr: gstInputCreditInr,
          status,
          notes,
        })
        .select("*")
        .single();

      if (expError || !expense) {
        console.error("[admin/expenses] business_expenses insert error:", expError);
        return NextResponse.json(
          { error: "Failed to record business expense." },
          { status: 500 }
        );
      }

      const { data: ledgerEntry, error: ledgerError } = await admin
        .from("accounting_ledger")
        .insert({
          entry_date: expenseDate,
          order_id: null,
          order_number: invoiceNumber,
          entry_type: ledgerEntryType,
          category,
          description: ledgerDescription,
          credit_inr: 0,
          debit_inr: amountInr,
          gst_component_inr: gstInputCreditInr,
          payment_mode: "bank_transfer",
          reconciled: status === "paid",
        })
        .select("*")
        .single();

      if (ledgerError || !ledgerEntry) {
        console.error(
          "[admin/expenses] accounting_ledger insert failed, rolling back expense:",
          ledgerError
        );
        const { error: rollbackErr } = await admin
          .from("business_expenses")
          .delete()
          .eq("id", (expense as BusinessExpense).id);
        if (rollbackErr) {
          console.error(
            "[admin/expenses] Rollback delete failed:",
            rollbackErr
          );
        }
        return NextResponse.json(
          { error: "Failed to record expense ledger entry." },
          { status: 500 }
        );
      }

      return NextResponse.json(
        { expense, ledgerEntry },
        { status: 201 }
      );
    }

    const demoStore = getDemoStoreMutable();

    const expense: BusinessExpense = {
      id: `exp-${randomUUID().slice(0, 8)}`,
      expense_date: expenseDate,
      vendor_name: vendorName,
      category,
      invoice_number: invoiceNumber,
      amount_inr: amountInr,
      gst_input_credit_inr: gstInputCreditInr,
      status,
      notes,
      created_at: nowIso,
    };

    const ledgerEntry: AccountingLedgerEntry = {
      id: `led-${randomUUID().slice(0, 8)}`,
      entry_date: expenseDate,
      order_id: null,
      order_number: invoiceNumber,
      entry_type: ledgerEntryType,
      category,
      description: ledgerDescription,
      credit_inr: 0,
      debit_inr: amountInr,
      gst_component_inr: gstInputCreditInr,
      payment_mode: "bank_transfer",
      reconciled: status === "paid",
      created_at: nowIso,
    };

    demoStore.expenses.unshift(expense);
    demoStore.ledger.unshift(ledgerEntry);

    return NextResponse.json({ expense, ledgerEntry }, { status: 201 });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED_STAFF_ACCESS") {
      return NextResponse.json(
        { error: "Unauthorized staff access." },
        { status: 401 }
      );
    }
    if (err instanceof Error && err.message === "FORBIDDEN_ROLE") {
      return NextResponse.json(
        { error: "Forbidden: insufficient role permissions." },
        { status: 403 }
      );
    }
    console.error("[admin/expenses] Unexpected error:", err);
    return NextResponse.json(
      { error: "Failed to create business expense." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const session = await requireRole(["admin", "accountant"]);
    const id = new URL(request.url).searchParams.get("id")?.trim() ?? "";

    if (!id || id.length > 100) {
      return NextResponse.json(
        { error: "Valid expense id is required." },
        { status: 400 }
      );
    }

    if (!isSupabaseConfigured()) {
      const store = getDemoStoreMutable();
      const idx = store.expenses.findIndex((exp) => exp.id === id);
      if (idx === -1) {
        return NextResponse.json(
          { error: "Expense entry not found." },
          { status: 404 }
        );
      }
      const [removed] = store.expenses.splice(idx, 1);
      if (removed.invoice_number) {
        store.ledger = store.ledger.filter(
          (entry) =>
            !(
              entry.order_number === removed.invoice_number &&
              entry.entry_date === removed.expense_date &&
              Math.round(entry.debit_inr) === Math.round(removed.amount_inr)
            )
        );
      }
      await recordAdminActivity({
        actor_email: session.email ?? "admin",
        action: "expense_deleted",
        section: "accounting",
        detail: `Deleted business expense ${removed.vendor_name} (${removed.expense_date}).`,
      });
      return NextResponse.json({ deleted: true, id });
    }

    if (!isValidUuid(id)) {
      return NextResponse.json(
        { error: "Invalid expense UUID." },
        { status: 400 }
      );
    }

    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json(
        { error: "Supabase admin client is not configured." },
        { status: 500 }
      );
    }

    const { data: existing, error: fetchError } = await admin
      .from("business_expenses")
      .select("id, vendor_name, invoice_number, expense_date, amount_inr")
      .eq("id", id)
      .maybeSingle();

    if (fetchError) {
      return NextResponse.json(
        { error: fetchError.message || "Failed to look up expense." },
        { status: 500 }
      );
    }
    if (!existing) {
      return NextResponse.json(
        { error: "Expense entry not found." },
        { status: 404 }
      );
    }

    const { error: deleteError } = await admin
      .from("business_expenses")
      .delete()
      .eq("id", id);

    if (deleteError) {
      return NextResponse.json(
        { error: deleteError.message || "Failed to delete expense." },
        { status: 500 }
      );
    }

    if (existing.invoice_number) {
      await admin
        .from("accounting_ledger")
        .delete()
        .eq("order_number", existing.invoice_number)
        .eq("entry_date", existing.expense_date);
    }

    await recordAdminActivity({
      actor_email: session.email ?? "admin",
      action: "expense_deleted",
      section: "accounting",
      detail: `Deleted expense "${existing.vendor_name}" (${existing.expense_date}).`,
    });

    return NextResponse.json({ deleted: true, id });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED_STAFF_ACCESS") {
      return NextResponse.json(
        { error: "Unauthorized staff access." },
        { status: 401 }
      );
    }
    if (err instanceof Error && err.message === "FORBIDDEN_ROLE") {
      return NextResponse.json(
        { error: "Forbidden: insufficient role permissions." },
        { status: 403 }
      );
    }
    console.error("[admin/expenses] Delete error:", err);
    return NextResponse.json(
      { error: "Failed to delete business expense." },
      { status: 500 }
    );
  }
}
