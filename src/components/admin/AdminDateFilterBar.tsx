"use client";

import { Calendar } from "lucide-react";
import {
  ADMIN_DATE_RANGE_OPTIONS,
  type AdminDateRangePreset,
} from "@/lib/admin/date-filters";

export interface AdminDateFilterBarProps {
  value: AdminDateRangePreset;
  onChange: (value: AdminDateRangePreset) => void;
  totalCount?: number;
  filteredCount?: number;
  itemLabel?: string;
}

export function AdminDateFilterBar({
  value,
  onChange,
  totalCount,
  filteredCount,
  itemLabel = "entries",
}: AdminDateFilterBarProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border border-[#E7DED2] bg-[#FCF9F3] px-3.5 py-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 inline-flex items-center gap-1.5 text-[10px] font-bold tracking-[0.16em] text-[#874E2B] uppercase">
          <Calendar className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Period (IST):</span>
        </span>
        {ADMIN_DATE_RANGE_OPTIONS.map((option) => {
          const active = value === option.value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => onChange(option.value)}
              className={`min-h-8 cursor-pointer px-2.5 py-1 text-[11px] font-semibold tracking-[0.08em] uppercase transition-colors ${
                active
                  ? "bg-[#461D28] text-[#F8EDDA]"
                  : "border border-[#E7DED2] bg-white text-[#52433D] hover:border-[#461D28] hover:text-[#461D28]"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      {typeof filteredCount === "number" && typeof totalCount === "number" ? (
        <span className="text-[11px] font-medium text-[#695B53]">
          Showing <strong className="text-[#2D2020]">{filteredCount}</strong> of{" "}
          {totalCount} {itemLabel}
        </span>
      ) : null}
    </div>
  );
}
