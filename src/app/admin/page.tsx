import { Suspense } from "react";
import type { Metadata } from "next";
import { getCurrentUserContext, isStaffRole } from "@/lib/supabase/auth";
import { AdminDashboardClient } from "@/components/admin/AdminDashboardClient";

export const metadata: Metadata = {
  title: "Atelier Admin CMS",
  description:
    "Executive revenue analytics, HSN 5007 GST accounting ledger, saree catalog management, courier dispatch, and seasonal theme CMS for JIV FASHION.",
  robots: {
    index: false,
    follow: false,
  },
};

async function AdminGateContent() {
  const ctx = await getCurrentUserContext();
  const initialNeedsLogin =
    ctx.mode === "supabase" && (!ctx.userId || !isStaffRole(ctx.role));

  return (
    <AdminDashboardClient
      initialNeedsLogin={initialNeedsLogin}
      staffEmail={ctx.email}
      initialMode={ctx.mode}
    />
  );
}

function AdminLoadingFallback() {
  return (
    <div className="flex min-h-screen bg-[#FCF9F3] text-[#2D2020]">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-[#461D28] bg-[#31121B] p-6 lg:flex">
        <div className="h-7 w-36 animate-pulse bg-[#461D28]" />
        <div className="mt-2 h-3 w-24 animate-pulse bg-[#461D28]" />
        <div className="mt-8 space-y-3">
          {Array.from({ length: 5 }).map((_, index) => (
            <div
              key={index}
              className="h-11 w-full animate-pulse bg-[#461D28]"
            />
          ))}
        </div>
      </aside>

      <div className="flex flex-1 flex-col">
        <header className="border-b border-[#E7DED2] bg-[#FCF9F3] px-4 py-4 sm:px-6">
          <div className="flex items-center justify-between gap-4">
            <div className="h-6 w-48 animate-pulse bg-[#F3EADD]" />
            <div className="flex gap-2">
              <div className="h-10 w-28 animate-pulse bg-[#F3EADD]" />
              <div className="h-10 w-36 animate-pulse bg-[#F3EADD]" />
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <div
                key={index}
                className="h-28 animate-pulse border border-[#E7DED2] bg-[#F3EADD]"
              />
            ))}
          </div>
          <div className="mt-6 h-80 animate-pulse border border-[#E7DED2] bg-[#F3EADD]" />
        </main>
      </div>
    </div>
  );
}

export default function AdminPage() {
  return (
    <Suspense fallback={<AdminLoadingFallback />}>
      <AdminGateContent />
    </Suspense>
  );
}
