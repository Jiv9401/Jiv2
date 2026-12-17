"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  History,
  KeyRound,
  Lock,
  Search,
  ShieldCheck,
  UserCheck,
} from "lucide-react";
import type { AdminDashboardPayload } from "@/lib/admin/analytics";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { Card } from "@/components/ui/card";

export interface AdminAccountActivitySectionProps {
  data: AdminDashboardPayload;
}

export function AdminAccountActivitySection({
  data,
}: AdminAccountActivitySectionProps) {
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [pwFeedback, setPwFeedback] = useState<string | null>(null);
  const [pwError, setPwError] = useState<string | null>(null);

  const [logQuery, setLogQuery] = useState("");
  const [sectionFilter, setSectionFilter] = useState("all");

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
