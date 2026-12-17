import { randomBytes, randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { normalizeIndianPhone } from "@/lib/auth/customer-session";
import { getDemoStoreMutable, recordAdminActivity } from "@/lib/data/store";
import {
  AdminInvoiceCreateSchema,
  formatZodError,
} from "@/lib/security/validation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { formatSupabaseMutationError } from "@/lib/supabase/errors";
import { requireRole } from "@/lib/supabase/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { ManualInvoice, ManualInvoiceItem } from "@/types/database";

function generateInvoiceNumber(docType: "invoice" | "quotation"): string {
  const year = new Date().getFullYear();
  const prefix = docType === "quotation" ? "JIV-QUO" : "JIV-INV";
  const suffix = `${Date.now().toString().slice(-3)}${randomBytes(1)
    .toString("hex")
    .toUpperCase()}`;
  return `${prefix}-${year}-${suffix}`;
}

export async function POST(request: NextRequest) {
  try {
    const session = await requireRole(["admin", "accountant"]);

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload." },
        { status: 400 }
      );
    }

    const parsed = AdminInvoiceCreateSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: formatZodError(parsed.error) },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const docType = data.doc_type;
    const customerName = data.customer_name;
    const customerPhone = normalizeIndianPhone(data.customer_phone).e164;

    const normalizedItems: ManualInvoiceItem[] = data.items.map((item) => {
      const unitPriceInr = Math.round(item.unit_price_inr);
      return {
        title: item.title,
        sku: item.sku && item.sku.length > 0 ? item.sku : "JIV-CUSTOM",
        qty: item.qty,
        unit_price_inr: unitPriceInr,
        gst_rate_percent: item.gst_rate_percent,
      };
    });

    if (normalizedItems.some((item) => item.unit_price_inr <= 0)) {
      return NextResponse.json(
        { error: "Each item unit_price_inr must round to a positive INR amount." },
        { status: 400 }
      );
    }

    const subtotalInr = normalizedItems.reduce(
      (sum, item) => sum + Math.round(item.qty * item.unit_price_inr),
      0
    );
    const rawDiscount = Math.max(0, Math.round(data.discount_inr));
    const discountInr = Math.min(subtotalInr, rawDiscount);
    const totalInr = Math.max(0, subtotalInr - discountInr);

    // Inclusive GST calculation across line items net of proportional discount
    const gstTotalInr = normalizedItems.reduce((sum, item) => {
      const lineGross = item.qty * item.unit_price_inr;
      const lineShare = subtotalInr > 0 ? lineGross / subtotalInr : 0;
      const netLine = Math.max(0, lineGross - discountInr * lineShare);
      const rate = item.gst_rate_percent;
      const lineGst = rate > 0 ? (netLine * rate) / (100 + rate) : 0;
      return sum + Math.round(lineGst);
    }, 0);

    const status = data.status;
    const invoiceNumber =
      data.invoice_number && data.invoice_number.length > 0
        ? data.invoice_number.toUpperCase()
        : generateInvoiceNumber(docType);

    const customerEmail = data.customer_email ?? "";
    const shippingState = data.shipping_state;
    const notes = data.notes ?? "";
    const nowIso = new Date().toISOString();

    let savedInvoice: ManualInvoice;

    if (isSupabaseConfigured()) {
      const admin = createSupabaseAdminClient();
      if (!admin) {
        return NextResponse.json(
          { error: "Storage service is not configured." },
          { status: 500 }
        );
      }

      const { data: inserted, error } = await admin
        .from("manual_invoices")
        .insert({
          invoice_number: invoiceNumber,
          doc_type: docType,
          customer_name: customerName,
          customer_phone: customerPhone,
          customer_email: customerEmail,
          shipping_state: shippingState,
          items: normalizedItems,
          subtotal_inr: subtotalInr,
          discount_inr: discountInr,
          gst_total_inr: gstTotalInr,
          total_inr: totalInr,
          status,
          notes,
        })
        .select("*")
        .single();

      if (error || !inserted) {
        if (error?.code === "23505") {
          return NextResponse.json(
            { error: `Invoice number "${invoiceNumber}" already exists.` },
            { status: 409 }
          );
        }
        console.error("[admin/invoices] DB error:", error);
        return NextResponse.json(
          {
            error: formatSupabaseMutationError(
              error,
              "Failed to create invoice."
            ),
          },
          { status: 500 }
        );
      }
      savedInvoice = inserted as ManualInvoice;
    } else {
      const demoStore = getDemoStoreMutable();
      if (
        demoStore.manualInvoices.some(
          (inv) => inv.invoice_number.toUpperCase() === invoiceNumber
        )
      ) {
        return NextResponse.json(
          { error: `Invoice number "${invoiceNumber}" already exists.` },
          { status: 409 }
        );
      }

      savedInvoice = {
        id: `inv-${randomUUID().slice(0, 8)}`,
        invoice_number: invoiceNumber,
        doc_type: docType,
        customer_name: customerName,
        customer_phone: customerPhone,
        customer_email: customerEmail,
        shipping_state: shippingState,
        items: normalizedItems,
        subtotal_inr: subtotalInr,
        discount_inr: discountInr,
        gst_total_inr: gstTotalInr,
        total_inr: totalInr,
        status,
        notes,
        created_at: nowIso,
      };
      demoStore.manualInvoices.unshift(savedInvoice);
    }

    await recordAdminActivity({
      actor_email: session.email ?? "admin@jivfashion.in",
      action:
        docType === "quotation" ? "created_quotation" : "created_manual_invoice",
      section: "Invoices & Quotations",
      detail: `Created ${docType} ${savedInvoice.invoice_number} for ${customerName} (₹${totalInr.toLocaleString("en-IN")}).`,
    });

    return NextResponse.json({ invoice: savedInvoice }, { status: 201 });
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
    console.error("[admin/invoices] Unexpected error:", err);
    return NextResponse.json(
      { error: "Failed to create invoice." },
      { status: 500 }
    );
  }
}
