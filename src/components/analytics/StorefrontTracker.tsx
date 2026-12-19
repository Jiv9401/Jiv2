"use client";

import { Suspense, useEffect, useRef } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { trackStorefrontEvent } from "@/lib/analytics/client-tracker";

function StorefrontTrackerInner() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const lastTrackedKeyRef = useRef<string>("");

  useEffect(() => {
    const path = pathname || "/";
    if (path.startsWith("/admin") || path.startsWith("/api")) return;

    const search = searchParams?.toString();
    const key = search ? `${path}?${search}` : path;
    if (lastTrackedKeyRef.current === key) return;
    lastTrackedKeyRef.current = key;

    const collectionMatch = path.match(/^\/collections\/([^/?#]+)/);
    trackStorefrontEvent({
      eventType: "page_view",
      path,
      collectionSlug: collectionMatch?.[1] ?? null,
    });
  }, [pathname, searchParams]);

  return null;
}

export function StorefrontTracker() {
  return (
    <Suspense fallback={null}>
      <StorefrontTrackerInner />
    </Suspense>
  );
}
