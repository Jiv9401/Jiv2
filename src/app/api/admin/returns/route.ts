import { NextRequest, NextResponse } from "next/server";
import { getDemoStoreMutable, recordAdminActivity } from "@/lib/data/store";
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
