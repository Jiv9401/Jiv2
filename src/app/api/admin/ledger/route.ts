import { NextRequest, NextResponse } from "next/server";
import { getDemoStoreMutable, recordAdminActivity } from "@/lib/data/store";
import { isValidUuid } from "@/lib/security/sanitize";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { formatSupabaseMutationError } from "@/lib/supabase/errors";
import { requireRole } from "@/lib/supabase/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function DELETE(request: NextRequest) {
  try {
    const session = await requireRole(["admin", "accountant"]);

    const id = new URL(request.url).searchParams.get("id")?.trim() ?? "";
    if (!id || id.length > 100) {
      return NextResponse.json(
        { error: "Valid ledger entry id is required." },
        { status: 400 }
      );
    }

    if (!isSupabaseConfigured()) {
      const store = getDemoStoreMutable();
      const idx = store.ledger.findIndex((entry) => entry.id === id);
      if (idx === -1) {
        return NextResponse.json(
          { error: "Ledger entry not found." },
          { status: 404 }
        );
      }
      const [removed] = store.ledger.splice(idx, 1);
      await recordAdminActivity({
        actor_email: session.email ?? "admin",
        action: "ledger_entry_deleted",
        section: "accounting",
        detail: `Deleted ledger entry ${removed.description} (${removed.entry_date}).`,
      });
      return NextResponse.json({ deleted: true, id });
    }

    if (!isValidUuid(id)) {
      return NextResponse.json(
        { error: "Invalid ledger entry UUID." },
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
      .from("accounting_ledger")
      .select("id, description, entry_date")
      .eq("id", id)
      .maybeSingle();

    if (fetchError) {
      return NextResponse.json(
        { error: formatSupabaseMutationError(fetchError, "Failed to verify ledger entry.") },
        { status: 500 }
      );
    }
    if (!existing) {
      return NextResponse.json(
        { error: "Ledger entry not found." },
        { status: 404 }
      );
    }

    const { error: deleteError } = await admin
      .from("accounting_ledger")
      .delete()
      .eq("id", id);

    if (deleteError) {
      return NextResponse.json(
        { error: formatSupabaseMutationError(deleteError, "Failed to delete ledger entry.") },
        { status: 500 }
      );
    }

    await recordAdminActivity({
      actor_email: session.email ?? "admin",
      action: "ledger_entry_deleted",
      section: "accounting",
      detail: `Deleted ledger entry "${existing.description}" (${existing.entry_date}).`,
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
    console.error("[admin/ledger] Unexpected error:", err);
    return NextResponse.json(
      { error: "Failed to delete ledger entry." },
      { status: 500 }
    );
  }
}
