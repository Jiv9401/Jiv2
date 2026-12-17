"use client";

import { Suspense, useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

function RouteChangeObserverInner({
  onRouteChange,
}: {
  onRouteChange: () => void;
}) {
  const pathname = usePathname();
  const prevPathnameRef = useRef<string | null>(null);
  const onRouteChangeRef = useRef(onRouteChange);

  useEffect(() => {
    onRouteChangeRef.current = onRouteChange;
  }, [onRouteChange]);

  useEffect(() => {
    if (
      prevPathnameRef.current !== null &&
      prevPathnameRef.current !== pathname
    ) {
      onRouteChangeRef.current();
    }
    prevPathnameRef.current = pathname;
  }, [pathname]);

  return null;
}

export function RouteChangeObserver({
  onRouteChange,
}: {
  onRouteChange: () => void;
}) {
  return (
    <Suspense fallback={null}>
      <RouteChangeObserverInner onRouteChange={onRouteChange} />
    </Suspense>
  );
}
