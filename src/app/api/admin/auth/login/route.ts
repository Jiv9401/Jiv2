import { NextRequest, NextResponse } from "next/server";
import {
  setAdminSessionCookie,
  verifyEnvAdminPassword,
} from "@/lib/auth/admin-session";
import { recordAdminActivity } from "@/lib/data/store";
import { AdminLoginBodySchema, formatZodError } from "@/lib/security/validation";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function POST(request: NextRequest) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json(
      { authenticated: false, error: "Invalid JSON payload." },
      { status: 400 }
    );
  }

  const parsed = AdminLoginBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { authenticated: false, error: formatZodError(parsed.error) },
      { status: 400 }
    );
  }

  const email = parsed.data.email.trim().toLowerCase();
  const password = parsed.data.password;

  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json(
        { authenticated: false, error: "Supabase client unavailable." },
        { status: 500 }
      );
    }

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.user) {
      return NextResponse.json(
        {
          authenticated: false,
          error: error?.message ?? "Invalid staff email or password.",
        },
        { status: 401 }
      );
    }

    return NextResponse.json({
      authenticated: true,
      email: data.user.email ?? email,
    });
  }

  if (!verifyEnvAdminPassword(email, password)) {
    return NextResponse.json(
      {
        authenticated: false,
        error:
          "Invalid staff credentials. Configure Supabase Auth / ADMIN_ACCESS_PASSWORD or use Forgot Password to receive a verification code.",
      },
      { status: 401 }
    );
  }

  await setAdminSessionCookie({
    email,
    verifiedVia: "password",
  });

  await recordAdminActivity({
    actor_email: email,
    action: "admin_password_login",
    section: "Admin Auth",
    detail: "Signed in to Admin CMS via verified staff password.",
  });

  return NextResponse.json({
    authenticated: true,
    email,
    role: "admin",
  });
}
