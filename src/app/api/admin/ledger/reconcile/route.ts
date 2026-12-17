import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDemoStoreMutable } from "@/lib/data/store";
import { isValidProductOrCollectionId } from "@/lib/security/sanitize";
import { formatZodError } from "@/lib/security/validation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/supabase/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";

const LedgerReconcileSchema = z
  .object({
    entryId: z
      .string()
      .trim()
      .refine(isValidProductOrCollectionId, {
        message: "Invalid ledger entry identifier.",
      }),
    reconciled: z.boolean(),
  })
  .strict();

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

    const parsed = LedgerReconcileSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: formatZodError(parsed.error) },
        { status: 400 }
      );
    }

    const { entryId, reconciled } = parsed.data;

    if (isSupabaseConfigured()) {
      const admin = createSupabaseAdminClient();
      if (!admin) {
        return NextResponse.json(
          { error: "Storage service is not configured." },
          { status: 500 }
        );
      }

      const { data: entry, error } = await admin
        .from("accounting_ledger")
        .update({ reconciled })
        .eq("id", entryId)
        .select("*")
        .maybeSingle();

      if (error) {
        console.error("[admin/ledger/reconcile] DB error:", error);
        return NextResponse.json(
          { error: "Failed to reconcile ledger entry." },
          { status: 500 }
        );
      }
      if (!entry) {
        return NextResponse.json(
          { error: "Ledger entry not found." },
          { status: 404 }
        );
      }

      return NextResponse.json({ entry });
    }

    const demoStore = getDemoStoreMutable();
    const entry = demoStore.ledger.find((e) => e.id === entryId);
    if (!entry) {
      return NextResponse.json(
        { error: "Ledger entry not found." },
        { status: 404 }
      );
    }

    entry.reconciled = reconciled;
    return NextResponse.json({ entry });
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
    console.error("[admin/ledger/reconcile] Unexpected error:", err);
    return NextResponse.json(
      { error: "Failed to reconcile ledger entry." },
      { status: 500 }
    );
  }
}
