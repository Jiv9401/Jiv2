"use client";

import * as React from "react";
import { useReducedMotion } from "framer-motion";
import { Button, type ButtonProps } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface MagneticButtonProps extends ButtonProps {
  /** Multiplier for pointer attraction relative to button bounds (default 0.2). */
  strength?: number;
  /** Maximum displacement in pixels along X/Y axes (default 7). */
  maxOffset?: number;
}

export const MagneticButton = React.forwardRef<
  HTMLButtonElement,
  MagneticButtonProps
>(
  (
    {
      className,
      strength = 0.2,
      maxOffset = 7,
      disabled,
      onPointerMove,
      onPointerLeave,
      onBlur,
      style,
      children,
      ...props
    },
    forwardedRef
  ) => {
    const prefersReducedMotion = Boolean(useReducedMotion());
    const buttonRef = React.useRef<HTMLButtonElement | null>(null);
    const rafIdRef = React.useRef<number | null>(null);

    const setRefs = React.useCallback(
      (node: HTMLButtonElement | null) => {
        buttonRef.current = node;
        if (typeof forwardedRef === "function") {
          forwardedRef(node);
        } else if (forwardedRef) {
          forwardedRef.current = node;
        }
      },
      [forwardedRef]
    );

    const resetTransform = React.useCallback(() => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
      const el = buttonRef.current;
      if (!el) return;
      el.style.transition = "transform 360ms cubic-bezier(0.22, 1, 0.36, 1)";
      el.style.transform = "translate3d(0px, 0px, 0)";
    }, []);

    React.useEffect(() => {
      if (prefersReducedMotion || disabled) {
        resetTransform();
      }
      return () => {
        if (rafIdRef.current !== null) {
          cancelAnimationFrame(rafIdRef.current);
        }
      };
    }, [prefersReducedMotion, disabled, resetTransform]);

    const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
      onPointerMove?.(e);

      if (prefersReducedMotion || disabled) return;
      if (e.pointerType && e.pointerType !== "mouse" && e.pointerType !== "pen") {
        return;
      }
      if (
        typeof window !== "undefined" &&
        !window.matchMedia("(pointer: fine)").matches
      ) {
        return;
      }

      const el = buttonRef.current;
      if (!el) return;

      const rect = el.getBoundingClientRect();
      const relX = (e.clientX - (rect.left + rect.width / 2)) * strength;
      const relY = (e.clientY - (rect.top + rect.height / 2)) * strength;
      const clampedX = Math.max(-maxOffset, Math.min(maxOffset, relX));
      const clampedY = Math.max(-maxOffset, Math.min(maxOffset, relY));

      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
      }

      rafIdRef.current = requestAnimationFrame(() => {
        if (!buttonRef.current) return;
        buttonRef.current.style.transition =
          "transform 110ms cubic-bezier(0.22, 1, 0.36, 1)";
        buttonRef.current.style.transform = `translate3d(${clampedX.toFixed(
          2
        )}px, ${clampedY.toFixed(2)}px, 0)`;
      });
    };

    const handlePointerLeave = (e: React.PointerEvent<HTMLButtonElement>) => {
      onPointerLeave?.(e);
      resetTransform();
    };

    const handleBlur = (e: React.FocusEvent<HTMLButtonElement>) => {
      onBlur?.(e);
      resetTransform();
    };

    return (
      <Button
        ref={setRefs}
        disabled={disabled}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        onBlur={handleBlur}
        style={style}
        className={cn("will-change-transform", className)}
        {...props}
      >
        {children}
      </Button>
    );
  }
);
MagneticButton.displayName = "MagneticButton";
