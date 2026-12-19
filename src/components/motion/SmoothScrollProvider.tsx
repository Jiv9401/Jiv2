"use client";

import { useEffect, useState, type ReactNode } from "react";
import Lenis from "lenis";
import { MotionConfig } from "framer-motion";
import { gsap, ScrollTrigger, registerGsapPlugins } from "@/lib/motion/gsap";

interface SmoothScrollProviderProps {
  children: ReactNode;
}

export function SmoothScrollProvider({ children }: SmoothScrollProviderProps) {
  const [reducedMotion, setReducedMotion] = useState(false);

  useEffect(() => {
    registerGsapPlugins();

    let lenis: Lenis | null = null;
    let userScrolled = false;
    const markUserScrolled = () => {
      userScrolled = true;
    };

    const forceScrollTop = () => {
      if (
        userScrolled ||
        window.location.hash ||
        window.location.pathname.startsWith("/admin")
      ) {
        return;
      }
      window.scrollTo({ top: 0, left: 0, behavior: "instant" as ScrollBehavior });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
      lenis?.scrollTo(0, { immediate: true, force: true });
    };

    if (
      "scrollRestoration" in window.history &&
      !window.location.pathname.startsWith("/admin")
    ) {
      window.history.scrollRestoration = "manual";
      forceScrollTop();
    }

    const mediaQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updateMotionPreference = () => setReducedMotion(mediaQuery.matches);
    updateMotionPreference();
    mediaQuery.addEventListener("change", updateMotionPreference);

    window.addEventListener("wheel", markUserScrolled, { passive: true, once: true });
    window.addEventListener("touchstart", markUserScrolled, { passive: true, once: true });
    window.addEventListener("pageshow", forceScrollTop);
    window.addEventListener("load", forceScrollTop);
    const rafId = window.requestAnimationFrame(forceScrollTop);

    if (mediaQuery.matches) {
      return () => {
        window.cancelAnimationFrame(rafId);
        window.removeEventListener("wheel", markUserScrolled);
        window.removeEventListener("touchstart", markUserScrolled);
        window.removeEventListener("pageshow", forceScrollTop);
        window.removeEventListener("load", forceScrollTop);
        mediaQuery.removeEventListener("change", updateMotionPreference);
      };
    }

    lenis = new Lenis({
      duration: 1.15,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      orientation: "vertical",
      gestureOrientation: "vertical",
      smoothWheel: true,
      wheelMultiplier: 0.95,
      touchMultiplier: 1.5,
    });

    forceScrollTop();

    lenis.on("scroll", ScrollTrigger.update);

    const tickerCallback = (time: number) => {
      lenis?.raf(time * 1000);
    };

    gsap.ticker.add(tickerCallback);
    gsap.ticker.lagSmoothing(0);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("wheel", markUserScrolled);
      window.removeEventListener("touchstart", markUserScrolled);
      window.removeEventListener("pageshow", forceScrollTop);
      window.removeEventListener("load", forceScrollTop);
      mediaQuery.removeEventListener("change", updateMotionPreference);
      gsap.ticker.remove(tickerCallback);
      lenis?.destroy();
    };
  }, []);

  return (
    <MotionConfig reducedMotion={reducedMotion ? "always" : "user"}>
      {children}
    </MotionConfig>
  );
}
