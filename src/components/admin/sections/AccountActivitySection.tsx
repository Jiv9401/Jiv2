"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  History,
  KeyRound,
  Lock,
  Mail,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import type { AdminDashboardPayload } from "@/lib/admin/analytics";
import type { UserRole } from "@/types/database";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { Card } from "@/components/ui/card";

export interface AdminAccountActivitySectionProps {
  data: AdminDashboardPayload;
  onRefresh?: () => Promise<void>;
}

export function AdminAccountActivitySection({
  data,
  onRefresh,
}: AdminAccountActivitySectionProps) {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [pwFeedback, setPwFeedback] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);

  const [logQuery, setLogQuery] = useState("");
  const [sectionFilter, setSectionFilter] = useState("all");

  // Grant 1 User Access by Email
  const [staffEmail, setStaffEmail] = useState("");
  const [staffName, setStaffName] = useState("");
  const [staffRole, setStaffRole] = useState<Exclude<UserRole, "customer">>("admin");
  const [staffPassword, setStaffPassword] = useState("");
  const [savingStaff, setSavingStaff] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [staffFeedback, setStaffFeedback] = useState<string | null>(null);
  const [staffError, setStaffError] = useState<string | null>(null);

  const staffProfiles = useMemo(
    () => data.staffProfiles ?? [],
    [data.staffProfiles]
  );

  const logs = useMemo(() => data.activityLogs ?? [], [data.activityLogs]);

  const sections = useMemo(() => {
    const set = new Set<string>();
    for (const log of logs) {
      if (log.section) set.add(log.section);
    }
    return Array.from(set).sort();
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = logQuery.trim().toLowerCase();
    return logs.filter((log) => {
      if (sectionFilter !== "all" && log.section !== sectionFilter) {
        return false;
      }
      if (!q) return true;
      return (
        log.actor_email.toLowerCase().includes(q) ||
        log.action.toLowerCase().includes(q) ||
        log.section.toLowerCase().includes(q) ||
        log.detail.toLowerCase().includes(q)
      );
    });
  }, [logs, logQuery, sectionFilter]);

  async function handleUpdatePassword(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPwFeedback(null);
    setPwError(null);

    if (newPassword.length < 8) {
      setPwError("New password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError("New password and confirmation do not match.");
      return;
    }

    setSavingPassword(true);
    try {
      if (data.mode === "supabase") {
        const supabase = createSupabaseBrowserClient();
        if (!supabase) {
          throw new Error("Supabase client is unavailable in this browser.");
        }
        const { error: updateErr } = await supabase.auth.updateUser({
          password: newPassword,
        });
        if (updateErr) {
          throw new Error(updateErr.message);
        }
        setPwFeedback("Staff CMS password updated successfully in Supabase Auth.");
      } else {
        throw new Error(
          "Live Supabase Auth is not connected yet. Connect Supabase Auth env keys to update password."
        );
      }
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      setPwError(
        err instanceof Error ? err.message : "Unable to update password."
      );
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleGrantStaffAccess(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setStaffFeedback(null);
    setStaffError(null);
    setSavingStaff(true);
    try {
      const res = await fetch("/api/admin/staff", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: staffEmail.trim(),
          full_name: staffName.trim(),
          role: staffRole,
          password: staffPassword,
        }),
      });
      const body = (await res.json().catch(() => null)) as {
        error?: string;
        profile?: { email?: string; role?: string };
      } | null;
      if (!res.ok) {
        throw new Error(body?.error ?? "Unable to grant staff access.");
      }
      setStaffFeedback(
        `Granted 1 user access (${body?.profile?.role ?? staffRole}) to ${body?.profile?.email ?? staffEmail.trim()}.`
      );
      setStaffEmail("");
      setStaffName("");
      setStaffPassword("");
      if (onRefresh) await onRefresh();
    } catch (err) {
      setStaffError(
        err instanceof Error ? err.message : "Failed to grant access."
      );
    } finally {
      setSavingStaff(false);
    }
  }

  async function handleRevokeStaff(id: string, email: string) {
    setStaffFeedback(null);
    setStaffError(null);
    setRevokingId(id);
    try {
      const res = await fetch(
        `/api/admin/staff?id=${encodeURIComponent(id)}`,
        { method: "DELETE" }
      );
      const body = (await res.json().catch(() => null)) as {
        error?: string;
      } | null;
      if (!res.ok) {
        throw new Error(body?.error ?? "Failed to revoke access.");
      }
      setStaffFeedback(`Revoked staff access for ${email}.`);
      if (onRefresh) await onRefresh();
    } catch (err) {
      setStaffError(
        err instanceof Error ? err.message : "Unable to revoke staff access."
      );
    } finally {
      setRevokingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-semibold tracking-[0.22em] text-[#874E2B] uppercase">
          Security &amp; Governance Audit
        </p>
        <h2 className="mt-1 font-serif text-2xl font-medium text-[#2D2020] sm:text-3xl">
          Admin Account &amp; Activity Log
        </h2>
      </div>

      {/* Active Admin & Staff Accounts (1 Email -> 1 User Access) */}
      <Card className="border-[#E7DED2] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7DED2] pb-4">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-10 w-10 items-center justify-center bg-[#461D28] text-[#F8EDDA]">
              <Users className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                Active Admin &amp; Staff Accounts ({staffProfiles.length})
              </h3>
              <p className="text-xs text-[#695B53]">
                Live authorized staff operators in Supabase. Each email holds 1 unique user access.
              </p>
            </div>
          </div>
          <span className="border border-[#E7DED2] bg-[#F3EADD] px-3 py-1 text-[10px] font-bold tracking-[0.14em] text-[#461D28] uppercase">
            1 Email = 1 Access Rule
          </span>
        </div>

        {staffFeedback ? (
          <div className="mt-4 border border-[#461D28]/30 bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#461D28]">
            {staffFeedback}
          </div>
        ) : null}
        {staffError ? (
          <div
            role="alert"
            className="mt-4 border border-[#8C4A30] bg-[#F3EADD] px-4 py-3 text-xs font-semibold text-[#31121B]"
          >
            {staffError}
          </div>
        ) : null}

        <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Active Accounts Table */}
          <div className="overflow-x-auto lg:col-span-7">
            <table className="w-full min-w-[460px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E7DED2] text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  <th className="py-2.5 pr-3">Account Email</th>
                  <th className="py-2.5 pr-3">Name</th>
                  <th className="py-2.5 pr-3">Role</th>
                  <th className="py-2.5 pr-3">Added</th>
                  <th className="py-2.5 text-right">Access</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7DED2]/70">
                {staffProfiles.map((member) => {
                  const isCurrent =
                    Boolean(data.user.email) &&
                    member.email.toLowerCase() === data.user.email?.toLowerCase();
                  return (
                    <tr key={member.id} className="hover:bg-[#FCF9F3]">
                      <td className="py-3 pr-3 font-mono font-semibold text-[#2D2020]">
                        {member.email}
                        {isCurrent ? (
                          <span className="ml-2 border border-[#874E2B]/40 bg-[#F3EADD] px-1.5 py-0.5 font-sans text-[9px] font-bold text-[#874E2B] uppercase">
                            You
                          </span>
                        ) : null}
                      </td>
                      <td className="py-3 pr-3 text-[#695B53]">
                        {member.full_name || "Atelier Staff"}
                      </td>
                      <td className="py-3 pr-3">
                        <span className="bg-[#461D28] px-2 py-0.5 text-[10px] font-bold tracking-[0.12em] text-[#F8EDDA] uppercase">
                          {member.role}
                        </span>
                      </td>
                      <td className="py-3 pr-3 font-mono text-[11px] text-[#695B53]">
                        {member.created_at.slice(0, 10)}
                      </td>
                      <td className="py-3 text-right">
                        {data.user.role === "admin" && !isCurrent ? (
                          <button
                            type="button"
                            disabled={revokingId === member.id}
                            onClick={() =>
                              void handleRevokeStaff(member.id, member.email)
                            }
                            className="inline-flex min-h-8 cursor-pointer items-center gap-1 border border-[#E7DED2] bg-white px-2.5 text-[10px] font-bold text-[#8C4A30] uppercase hover:border-[#8C4A30] disabled:opacity-50"
                          >
                            <Trash2 className="h-3 w-3" aria-hidden="true" />
                            <span>
                              {revokingId === member.id ? "..." : "Revoke"}
                            </span>
                          </button>
                        ) : (
                          <span className="text-[11px] font-medium text-[#874E2B]">
                            Active
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {staffProfiles.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-6 text-center text-xs text-[#695B53]"
                    >
                      No staff profiles found in Supabase yet.
                    </td>
                  </tr>
                ) : null}
              </tbody>
            </table>
          </div>

          {/* Add 1 User Access Form */}
          {data.user.role === "admin" ? (
            <form
              onSubmit={handleGrantStaffAccess}
              className="space-y-3 border border-[#E7DED2] bg-[#FCF9F3] p-4 lg:col-span-5"
            >
              <div className="flex items-center gap-2 text-xs font-bold tracking-[0.14em] text-[#461D28] uppercase">
                <UserPlus className="h-4 w-4 text-[#874E2B]" aria-hidden="true" />
                <span>Add 1 User Access by Email</span>
              </div>
              <p className="text-[11px] text-[#695B53]">
                Creates a dedicated login account with 1 unique access slot for the entered email.
              </p>

              <div>
                <label className="mb-1 flex items-center gap-1 text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  <Mail className="h-3 w-3" aria-hidden="true" />
                  User Email
                </label>
                <input
                  type="email"
                  required
                  maxLength={254}
                  value={staffEmail}
                  onChange={(e) => setStaffEmail(e.target.value)}
                  placeholder="operator@jivfashion.in"
                  className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-xs text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                    Full Name
                  </label>
                  <input
                    type="text"
                    maxLength={120}
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                    placeholder="Atelier Manager"
                    className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-xs text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                    Role
                  </label>
                  <select
                    value={staffRole}
                    onChange={(e) =>
                      setStaffRole(
                        e.target.value as Exclude<UserRole, "customer">
                      )
                    }
                    className="min-h-10 w-full border border-[#E7DED2] bg-white px-2.5 text-xs font-semibold text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                  >
                    <option value="admin">Admin (Full Access)</option>
                    <option value="merchandiser">Merchandiser</option>
                    <option value="accountant">Accountant</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-[10px] font-semibold tracking-[0.14em] text-[#695B53] uppercase">
                  Login Password (min 8 chars)
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  maxLength={256}
                  autoComplete="new-password"
                  value={staffPassword}
                  onChange={(e) => setStaffPassword(e.target.value)}
                  placeholder="Set initial staff password"
                  className="min-h-10 w-full border border-[#E7DED2] bg-white px-3 text-xs text-[#2D2020] focus:border-[#461D28] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={savingStaff}
                className="inline-flex min-h-10 w-full cursor-pointer items-center justify-center gap-2 bg-[#461D28] px-4 py-2 text-xs font-bold tracking-[0.14em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B] disabled:opacity-50"
              >
                <UserPlus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {savingStaff ? "Granting Access..." : "Grant 1 User Access"}
                </span>
              </button>
            </form>
          ) : null}
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Admin Account & Password Management */}
        <Card className="border-[#E7DED2] bg-white p-5 sm:p-6 xl:col-span-5">
          <div className="flex items-center gap-3 border-b border-[#E7DED2] pb-4">
            <span className="inline-flex h-10 w-10 items-center justify-center bg-[#461D28] text-[#F8EDDA]">
              <UserCheck className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                Staff Account &amp; Password
              </h3>
              <p className="text-xs text-[#695B53]">
                Active session operator credentials and password rotation.
              </p>
            </div>
          </div>

          <dl className="mt-4 space-y-2.5 border border-[#E7DED2] bg-[#FCF9F3] p-4 text-xs">
            <div className="flex items-center justify-between gap-2">
              <dt className="font-semibold tracking-[0.12em] text-[#695B53] uppercase">
                Operator Email
              </dt>
              <dd className="font-mono font-semibold text-[#2D2020]">
                {data.user.email ?? "admin@jivfashion.in"}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="font-semibold tracking-[0.12em] text-[#695B53] uppercase">
                Role
              </dt>
              <dd className="border border-[#461D28] bg-[#461D28] px-2 py-0.5 text-[10px] font-bold tracking-[0.14em] text-[#F8EDDA] uppercase">
                {data.user.role}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="font-semibold tracking-[0.12em] text-[#695B53] uppercase">
                Auth Provider
              </dt>
              <dd className="inline-flex items-center gap-1 font-medium text-[#874E2B]">
                <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                {data.user.id === "admin-verified"
                  ? "Email Recovery Approved"
                  : "Supabase Staff Auth"}
              </dd>
            </div>
          </dl>

          <form onSubmit={handleUpdatePassword} className="mt-5 space-y-4">
            <div className="flex items-center gap-2 text-xs font-bold tracking-[0.14em] text-[#461D28] uppercase">
              <KeyRound className="h-3.5 w-3.5 text-[#874E2B]" aria-hidden="true" />
              <span>Change CMS Password</span>
            </div>

            {pwFeedback ? (
              <div className="border border-[#461D28]/30 bg-[#F3EADD] px-3.5 py-2.5 text-xs font-semibold text-[#461D28]">
                {pwFeedback}
              </div>
            ) : null}

            {pwError ? (
              <div
                role="alert"
                className="border border-[#8C4A30] bg-[#F3EADD] px-3.5 py-2.5 text-xs font-semibold text-[#31121B]"
              >
                {pwError}
              </div>
            ) : null}

            <div>
              <label
                htmlFor="admin-new-pw"
                className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
              >
                New Password (min 8 chars)
              </label>
              <input
                id="admin-new-pw"
                type="password"
                required
                minLength={8}
                maxLength={256}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter strong staff password"
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="admin-confirm-pw"
                className="mb-1.5 block text-[11px] font-semibold tracking-[0.14em] text-[#695B53] uppercase"
              >
                Confirm New Password
              </label>
              <input
                id="admin-confirm-pw"
                type="password"
                required
                minLength={8}
                maxLength={256}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-sm text-[#2D2020] focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <button
              type="submit"
              disabled={savingPassword}
              className="inline-flex min-h-10 w-full cursor-pointer items-center justify-center gap-2 bg-[#461D28] px-5 py-2.5 text-xs font-bold tracking-[0.14em] text-[#F8EDDA] uppercase transition-colors hover:bg-[#31121B] disabled:opacity-50"
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {savingPassword ? "Updating Password..." : "Update Password"}
              </span>
            </button>
          </form>
        </Card>

        {/* Live Activity Log Table */}
        <Card className="border-[#E7DED2] bg-white p-5 sm:p-6 xl:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E7DED2] pb-4">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-10 w-10 items-center justify-center bg-[#F3EADD] text-[#461D28]">
                <History className="h-4 w-4" aria-hidden="true" />
              </span>
              <div>
                <h3 className="font-serif text-xl font-medium text-[#2D2020]">
                  Live Activity Log ({filteredLogs.length})
                </h3>
                <p className="text-xs text-[#695B53]">
                  Every catalog, order, policy, and channel update across the
                  atelier.
                </p>
              </div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="relative sm:col-span-8">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#695B53]"
                aria-hidden="true"
              />
              <input
                type="search"
                maxLength={120}
                value={logQuery}
                onChange={(e) => setLogQuery(e.target.value)}
                placeholder="Search actor, action, section, or detail..."
                aria-label="Search activity logs"
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] pr-3 pl-9 text-sm text-[#2D2020] placeholder:text-[#695B53] focus:border-[#461D28] focus:outline-none"
              />
            </div>

            <div className="sm:col-span-4">
              <select
                value={sectionFilter}
                onChange={(e) => setSectionFilter(e.target.value)}
                aria-label="Filter activity log by section"
                className="min-h-10 w-full border border-[#E7DED2] bg-[#FCF9F3] px-3 text-xs font-medium text-[#2D2020] focus:border-[#461D28] focus:outline-none"
              >
                <option value="all">All Sections</option>
                {sections.map((sec) => (
                  <option key={sec} value={sec}>
                    {sec}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[#E7DED2] text-[10px] font-semibold tracking-[0.16em] text-[#695B53] uppercase">
                  <th className="py-2.5 pr-3">Timestamp</th>
                  <th className="py-2.5 pr-3">Staff Operator</th>
                  <th className="py-2.5 pr-3">Section</th>
                  <th className="py-2.5 pr-3">Action</th>
                  <th className="py-2.5">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E7DED2]">
                {filteredLogs.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-8 text-center text-xs text-[#695B53]"
                    >
                      No activity log entries match your filter.
                    </td>
                  </tr>
                ) : (
                  filteredLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-[#FCF9F3]">
                      <td className="py-3 pr-3 font-mono text-[11px] whitespace-nowrap text-[#695B53]">
                        {new Date(log.created_at).toLocaleString("en-IN", {
                          day: "2-digit",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="py-3 pr-3 font-mono text-[11px] text-[#2D2020]">
                        {log.actor_email}
                      </td>
                      <td className="py-3 pr-3">
                        <span className="border border-[#E7DED2] bg-[#F3EADD] px-2 py-0.5 text-[10px] font-bold tracking-[0.1em] text-[#461D28] uppercase">
                          {log.section}
                        </span>
                      </td>
                      <td className="py-3 pr-3 font-semibold text-[#874E2B]">
                        {log.action}
                      </td>
                      <td className="py-3 text-[#2D2020]">{log.detail}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}
