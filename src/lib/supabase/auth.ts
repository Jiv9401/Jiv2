import { getAdminSessionFromCookies } from "@/lib/auth/admin-session";
import { createSupabaseServerClient } from "./server";
import { isSupabaseConfigured } from "./config";
import type { Profile, UserRole } from "@/types/database";

export interface AuthSessionContext {
  mode: "supabase" | "demo";
  userId: string | null;
  email: string | null;
  role: UserRole;
  profile: Profile | null;
}

const STAFF_ROLES: ReadonlySet<UserRole> = new Set([
  "admin",
  "accountant",
  "merchandiser",
]);

export function isStaffRole(role: UserRole): boolean {
  return STAFF_ROLES.has(role);
}

async function getVerifiedAdminCookieContext(): Promise<AuthSessionContext | null> {
  const adminSession = await getAdminSessionFromCookies().catch(() => null);
  if (!adminSession || adminSession.role !== "admin") {
    return null;
  }

  return {
    mode: "supabase",
    userId: "admin-verified",
    email: adminSession.email,
    role: "admin",
    profile: {
      id: "admin-verified",
      email: adminSession.email,
      full_name: "JIV Atelier Administrator",
      phone: null,
      role: "admin",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    },
  };
}

export async function getCurrentUserContext(): Promise<AuthSessionContext> {
  if (isSupabaseConfigured()) {
    const supabase = await createSupabaseServerClient();
    if (supabase) {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) {
        const { data: profile } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", user.id)
          .maybeSingle();

        const adminEmails = (process.env.JIV_ADMIN_EMAILS ?? "")
          .split(",")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean);

        const resolvedRole: UserRole =
          (profile?.role as UserRole | undefined) ??
          (user.email && adminEmails.includes(user.email.toLowerCase())
            ? "admin"
            : "customer");

        if (isStaffRole(resolvedRole)) {
          return {
            mode: "supabase",
            userId: user.id,
            email: user.email ?? null,
            role: resolvedRole,
            profile: (profile as Profile | null) ?? null,
          };
        }
      }
    }
  }

  const verifiedAdmin = await getVerifiedAdminCookieContext();
  if (verifiedAdmin) {
    return verifiedAdmin;
  }

  return {
    mode: "supabase",
    userId: null,
    email: null,
    role: "customer",
    profile: null,
  };
}

export async function requireStaffSession(): Promise<AuthSessionContext> {
  const ctx = await getCurrentUserContext();
  if (!ctx.userId || !isStaffRole(ctx.role)) {
    throw new Error("UNAUTHORIZED_STAFF_ACCESS");
  }
  return ctx;
}

/**
 * Enforces granular staff RBAC (admin, accountant, merchandiser).
 * Throws "UNAUTHORIZED_STAFF_ACCESS" when unauthenticated, and
 * "FORBIDDEN_ROLE" when authenticated with an insufficient role.
 */
export async function requireRole(
  allowedRoles: UserRole[]
): Promise<AuthSessionContext> {
  const ctx = await getCurrentUserContext();
  if (!ctx.userId) {
    throw new Error("UNAUTHORIZED_STAFF_ACCESS");
  }
  if (!allowedRoles.includes(ctx.role)) {
    throw new Error("FORBIDDEN_ROLE");
  }
  return ctx;
}
