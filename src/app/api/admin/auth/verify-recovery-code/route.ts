import { NextRequest, NextResponse } from "next/server";
import {
  clearAdminRecoveryChallengeCookie,
  setAdminSessionCookie,
  verifyAdminRecoveryChallengeCookie,
} from "@/lib/auth/admin-session";
import { recordAdminActivity } from "@/lib/data/store";
import {
  AdminVerifyRecoverySchema,
  formatZodError,
} from "@/lib/security/validation";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { isSupabaseAdminConfigured } from "@/lib/supabase/config";

export async function POST(request: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { verified: false, error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const parsed = AdminVerifyRecoverySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { verified: false, error: formatZodError(parsed.error) },
      { status: 400 }
    );
  }

  const { code, newPassword } = parsed.data;
  const result = await verifyAdminRecoveryChallengeCookie(code);

  if (!result.ok) {
    if (result.locked && result.retryAfterSeconds) {
      return NextResponse.json(
        {
          verified: false,
          error: `Too many failed attempts. Try again in ${result.retryAfterSeconds} seconds.`,
          retryAfterSeconds: result.retryAfterSeconds,
        },
        {
          status: 429,
          headers: { "Retry-After": String(result.retryAfterSeconds) },
        }
      );
    }

    return NextResponse.json(
      {
        verified: false,
        error: "Invalid or expired verification code. Request a new code.",
      },
      { status: 401 }
    );
  }

  let passwordUpdated = false;
  if (newPassword && isSupabaseAdminConfigured()) {
    const admin = createSupabaseAdminClient();
    if (admin) {
      const { data: userList } = await admin.auth.admin.listUsers({
        perPage: 200,
      });
      const matchingUser = userList?.users?.find(
        (u) => u.email?.toLowerCase() === result.email.toLowerCase()
      );
      if (matchingUser) {
        const { error: pwErr } = await admin.auth.admin.updateUserById(
          matchingUser.id,
          { password: newPassword }
        );
        if (!pwErr) {
          passwordUpdated = true;
          await admin
            .from("profiles")
            .update({ role: "admin" })
            .eq("id", matchingUser.id);
        }
      }
    }
  }

  await clearAdminRecoveryChallengeCookie();
  await setAdminSessionCookie({
    email: result.email,
    verifiedVia: "email_recovery",
  });

  await recordAdminActivity({
    actor_email: result.email,
    action: "approved_admin_recovery_access",
    section: "Admin Auth",
    detail: passwordUpdated
      ? "Verified email recovery code and rotated password for Admin access."
      : "Verified email recovery code and approved Admin CMS access.",
  });

  return NextResponse.json({
    verified: true,
    approved: true,
    email: result.email,
    role: "admin",
    passwordUpdated,
  });
}
