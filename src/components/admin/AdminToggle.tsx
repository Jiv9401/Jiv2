"use client";

import { cn } from "@/lib/utils";

export interface AdminToggleProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
  id?: string;
  className?: string;
}

export function AdminToggle({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  id,
  className,
}: AdminToggleProps) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => {
        if (!disabled) {
          onChange(!checked);
        }
      }}
      className={cn(
        "flex min-h-10 w-full items-center justify-between gap-4 border border-[#E7DED2] bg-[#FCF9F3] px-4 py-3 text-left transition-colors hover:border-[#874E2B]/60 focus-visible:border-[#461D28] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-60",
        checked ? "border-[#461D28]/40 bg-[#FCF9F3]" : "bg-white",
        className
      )}
    >
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium text-[#2D2020]">
          {label}
        </span>
        {description ? (
          <span className="mt-0.5 block text-xs leading-relaxed text-[#695B53]">
            {description}
          </span>
        ) : null}
      </span>

      <span className="flex shrink-0 items-center gap-2.5">
        <span
          className={cn(
            "text-[10px] font-bold tracking-[0.16em] uppercase",
            checked ? "text-[#461D28]" : "text-[#695B53]"
          )}
        >
          {checked ? "On" : "Off"}
        </span>
        <span
          aria-hidden="true"
          className={cn(
            "relative inline-flex h-6 w-11 shrink-0 items-center border transition-colors duration-200",
            checked
              ? "border-[#31121B] bg-[#461D28]"
              : "border-[#E7DED2] bg-[#F3EADD]"
          )}
        >
          <span
            className={cn(
              "inline-block h-4 w-4 transition-transform duration-200",
              checked
                ? "translate-x-5 bg-[#F8EDDA]"
                : "translate-x-1 bg-[#695B53]"
            )}
          />
        </span>
      </span>
    </button>
  );
}
