import { NextRequest, NextResponse, connection } from "next/server";
import { z } from "zod";
import { getStaffProfiles, recordAdminActivity } from "@/lib/data/store";
import { isValidUuid, sanitizePlainText } from "@/lib/security/sanitize";
import { formatZodError } from "@/lib/security/validation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/supabase/auth";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { formatSupabaseMutationError } from "@/lib/supabase/errors";

const CreateStaffAccessSchema = z
  .object({
    email: z
      .string()
      .trim()
      .max(254)
      .toLowerCase()
      .pipe(z.email({ message: "Please enter a valid email address." })),
    full_name: z
      .string()
      .transform((val) => sanitizePlainText(val, 120))
      .optional()
      .default(""),
    role: z.enum(["admin", "merchandiser", "accountant"]),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(256),
  })
  .strict();

export async function GET() {
  await connection();
  try {
    await requireRole(["admin"]);
    const staff = await getStaffProfiles();
    return NextResponse.json(
      { staff },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED_STAFF_ACCESS") {
      return NextResponse.json(
        { error: "Unauthorized staff access." },
        { status: 401 }
      );
    }
    if (err instanceof Error && err.message === "FORBIDDEN_ROLE") {
      return NextResponse.json(
        { error: "Only administrators can view active staff accounts." },
        { status: 403 }
      );
    }
    return NextResponse.json(
      { error: "Failed to load active staff accounts." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const session = await requireRole(["admin"]);

    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "Supabase Auth is not configured." },
        { status: 503 }
      );
    }

    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json(
        { error: "SUPABASE_SERVICE_ROLE_KEY is missing." },
        { status: 503 }
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await request.json();
    } catch {
      return NextResponse.json(
        { error: "Invalid JSON payload." },
        { status: 400 }
      );
    }

    const parsed = CreateStaffAccessSchema.safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { error: formatZodError(parsed.error) },
        { status: 400 }
      );
    }

    const { email, full_name, role, password } = parsed.data;
    const emailLower = email.trim().toLowerCase();

    // Enforce 1 user access per unique email
    const { data: existingProfiles, error: existingErr } = await admin
      .from("profiles")
      .select("id, email, role")
      .ilike("email", emailLower);

    if (existingErr) {
      return NextResponse.json(
        {
          error: formatSupabaseMutationError(
            existingErr,
            "Failed to verify existing email access."
          ),
        },
        { status: 500 }
      );
    }

    const activeStaffMatch = (existingProfiles ?? []).find((p) =>
      ["admin", "accountant", "merchandiser"].includes(String(p.role))
    );
    if (activeStaffMatch) {
      return NextResponse.json(
        {
          error: `Active ${activeStaffMatch.role} access already exists for ${emailLower}. Only 1 user access is allowed per email.`,
        },
        { status: 409 }
      );
    }

    // Check if an auth user already exists for this email
    const { data: usersList } = await admin.auth.admin.listUsers({
      page: 1,
      perPage: 1000,
    });
    const existingAuthUser = (usersList?.users ?? []).find(
      (u) => u.email?.trim().toLowerCase() === emailLower
    );

    let targetUserId: string;
    if (existingAuthUser) {
      const { error: updAuthErr } = await admin.auth.admin.updateUserById(
        existingAuthUser.id,
        {
          password,
          email_confirm: true,
          user_metadata: {
            ...(existingAuthUser.user_metadata ?? {}),
            ...(full_name ? { full_name } : {}),
          },
        }
      );
      if (updAuthErr) {
        return NextResponse.json(
          { error: updAuthErr.message || "Failed to update existing user auth." },
          { status: 500 }
        );
      }
      targetUserId = existingAuthUser.id;
    } else {
      const { data: createdAuth, error: createAuthErr } =
        await admin.auth.admin.createUser({
          email: emailLower,
          password,
          email_confirm: true,
          user_metadata: {
            full_name: full_name || "JIV Staff",
          },
        });
      if (createAuthErr || !createdAuth.user) {
        return NextResponse.json(
          {
            error:
              createAuthErr?.message || "Failed to create Supabase Auth user.",
          },
          { status: 500 }
        );
      }
      targetUserId = createdAuth.user.id;
    }

    const { data: savedProfile, error: profErr } = await admin
      .from("profiles")
      .upsert(
        {
          id: targetUserId,
          email: emailLower,
          full_name: full_name || "",
          role,
        },
        { onConflict: "id" }
      )
      .select("*")
      .single();

    if (profErr || !savedProfile) {
      return NextResponse.json(
        {
          error: formatSupabaseMutationError(
            profErr,
            "Failed to grant staff profile role."
          ),
        },
        { status: 500 }
      );
    }

    await recordAdminActivity({
      actor_email: session.email ?? "admin@jivfashion.in",
      action: "granted_staff_access",
      section: "Staff & Security",
      detail: `Granted 1 user access (${role}) to ${emailLower}.`,
    });

    return NextResponse.json({ profile: savedProfile }, { status: 201 });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED_STAFF_ACCESS") {
      return NextResponse.json(
        { error: "Unauthorized staff access." },
        { status: 401 }
      );
    }
    if (err instanceof Error && err.message === "FORBIDDEN_ROLE") {
      return NextResponse.json(
        { error: "Only administrators can add staff access." },
        { status: 403 }
      );
    }
    console.error("[admin/staff] Unexpected POST error:", err);
    return NextResponse.json(
      { error: "Failed to grant staff access." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const session = await requireRole(["admin"]);

    if (!isSupabaseConfigured()) {
      return NextResponse.json(
        { error: "Supabase Auth is not configured." },
        { status: 503 }
      );
    }

    const admin = createSupabaseAdminClient();
    if (!admin) {
      return NextResponse.json(
        { error: "SUPABASE_SERVICE_ROLE_KEY is missing." },
        { status: 503 }
      );
    }

    const id = request.nextUrl.searchParams.get("id")?.trim() ?? "";
    if (!isValidUuid(id)) {
      return NextResponse.json(
        { error: "Valid staff profile id is required." },
        { status: 400 }
      );
    }

    const { data: targetProfile } = await admin
      .from("profiles")
      .select("id, email, role")
      .eq("id", id)
      .maybeSingle();

    if (!targetProfile) {
      return NextResponse.json(
        { error: "Staff account not found." },
        { status: 404 }
      );
    }

    if (
      targetProfile.id === session.userId ||
      (session.email &&
        String(targetProfile.email).toLowerCase() === session.email.toLowerCase())
    ) {
      return NextResponse.json(
        { error: "You cannot revoke your own active administrator access." },
        { status: 400 }
      );
    }

    if (targetProfile.role === "admin") {
      const { count } = await admin
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("role", "admin");
      if ((count ?? 0) <= 1) {
        return NextResponse.json(
          { error: "Cannot revoke the last remaining administrator account." },
          { status: 400 }
        );
      }
    }

    const { error: revokeErr } = await admin
      .from("profiles")
      .update({ role: "customer" })
      .eq("id", id);

    if (revokeErr) {
      return NextResponse.json(
        {
          error: formatSupabaseMutationError(
            revokeErr,
            "Failed to revoke staff access."
          ),
        },
        { status: 500 }
      );
    }

    await recordAdminActivity({
      actor_email: session.email ?? "admin@jivfashion.in",
      action: "revoked_staff_access",
      section: "Staff & Security",
      detail: `Revoked ${targetProfile.role} access for ${targetProfile.email}.`,
    });

    return NextResponse.json({ revoked: true, id });
  } catch (err) {
    if (err instanceof Error && err.message === "UNAUTHORIZED_STAFF_ACCESS") {
      return NextResponse.json(
        { error: "Unauthorized staff access." },
        { status: 401 }
      );
    }
    if (err instanceof Error && err.message === "FORBIDDEN_ROLE") {
      return NextResponse.json(
        { error: "Only administrators can revoke staff access." },
        { status: 403 }
      );
    }
    return NextResponse.json(
      { error: "Failed to revoke staff access." },
      { status: 500 }
    );
  }
}
