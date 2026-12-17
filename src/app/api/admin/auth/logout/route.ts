import { NextResponse } from "next/server";
import {
  clearAdminRecoveryChallengeCookie,
  clearAdminSessionCookie,
} from "@/lib/auth/admin-session";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/config";

export async function POST() {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      await supabase.auth.signOut().catch(() => {});
    }
  }

  await clearAdminSessionCookie();
  await clearAdminRecoveryChallengeCookie();

  return NextResponse.json({ signedOut: true });
}
