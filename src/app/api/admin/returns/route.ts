import { NextRequest, NextResponse } from "next/server";
import { getDemoStoreMutable, recordAdminActivity } from "@/lib/data/store";
import { isValidUuid } from "@/lib/security/sanitize";
import { AdminReturnPatchSchema, formatZodError } from "@/lib/security/validation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { formatSupabaseMutationError } from "@/lib/supabase/errors";
import { requireRole } from "@/lib/supabase/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import type { ReturnExchangeRequest } from "@/types/database";

export async function PATCH(request: NextRequest) {
  try {
    const session = await requireRole(["admin", "merchandiser", "accountant"]);

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload." },
        { status: 400 }
      );
    }

    const parsed = AdminReturnPatchSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: formatZodError(parsed.error) },
        { status: 400 }
      );
    }

    const { id, status: nextStatus } = parsed.data;
    let updated: ReturnExchangeRequest;

    if (isSupabaseConfigured()) {
      const admin = createSupabaseAdminClient();
      if (!admin) {
        return NextResponse.json(
          { error: "Storage service is not configured." },
          { status: 500 }
        );
      }

      const { data, error } = await admin
        .from("return_requests")
        .update({ status: nextStatus })
        .eq("id", id)
        .select("*")
        .maybeSingle();

      if (error) {
        console.error("[admin/returns] DB error:", error);
        return NextResponse.json(
          {
            error: formatSupabaseMutationError(
              error,
              "Failed to update return request."
            ),
          },
          { status: 500 }
        );
      }
      if (!data) {
        return NextResponse.json(
          { error: "Return/exchange request not found." },
          { status: 404 }
        );
      }
      updated = data as ReturnExchangeRequest;
    } else {
      const demoStore = getDemoStoreMutable();
      const found = demoStore.returnRequests.find((r) => r.id === id);
      if (!found) {
        return NextResponse.json(
          { error: "Return/exchange request not found." },
          { status: 404 }
        );
      }
      found.status = nextStatus;
      updated = found;
    }

    await recordAdminActivity({
      actor_email: session.email ?? "admin@jivfashion.in",
      action: "updated_return_request",
      section: "Returns & Exchanges",
      detail: `Marked ${updated.request_type} request for ${updated.order_number} (${updated.customer_name}) as "${nextStatus}".`,
    });

    return NextResponse.json({ returnRequest: updated });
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
    console.error("[admin/returns] Unexpected error:", err);
    return NextResponse.json(
      { error: "Failed to update return request." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const session = await requireRole(["admin", "merchandiser", "accountant"]);
    const id = new URL(request.url).searchParams.get("id")?.trim() ?? "";

    if (!id || id.length > 100) {
      return NextResponse.json(
        { error: "Valid return request id is required." },
        { status: 400 }
      );
    }

    if (!isSupabaseConfigured()) {
      const store = getDemoStoreMutable();
      const idx = store.returnRequests.findIndex((req) => req.id === id);
      if (idx === -1) {
        return NextResponse.json(
          { error: "Return/exchange request not found." },
          { status: 404 }
        );
      }
      const [removed] = store.returnRequests.splice(idx, 1);
      await recordAdminActivity({
        actor_email: session.email ?? "admin",
        action: "return_request_deleted",
        section: "returns",
        detail: `Deleted ${removed.request_type} request for ${removed.order_number}.`,
      });
      return NextResponse.json({ deleted: true, id });
    }

    if (!isValidUuid(id)) {
      return NextResponse.json(
        { error: "Invalid return request UUID." },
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
      .from("return_requests")
      .select("id, order_number, request_type")
      .eq("id", id)
      .maybeSingle();

    if (fetchError) {
      return NextResponse.json(
        { error: formatSupabaseMutationError(fetchError, "Failed to look up return request.") },
        { status: 500 }
      );
    }
    if (!existing) {
      return NextResponse.json(
        { error: "Return/exchange request not found." },
        { status: 404 }
      );
    }

    const { error: deleteError } = await admin
      .from("return_requests")
      .delete()
      .eq("id", id);

    if (deleteError) {
      return NextResponse.json(
        { error: formatSupabaseMutationError(deleteError, "Failed to delete return request.") },
        { status: 500 }
      );
    }

    await recordAdminActivity({
      actor_email: session.email ?? "admin",
      action: "return_request_deleted",
      section: "returns",
      detail: `Deleted ${existing.request_type} request for ${existing.order_number}.`,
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
    console.error("[admin/returns] Delete error:", err);
    return NextResponse.json(
      { error: "Failed to delete return request." },
      { status: 500 }
    );
  }
}
