export type AdminDateRangePreset =
  | "all"
  | "today"
  | "yesterday"
  | "7d"
  | "30d"
  | "60d"
  | "this_month";

export interface AdminDateRangeOption {
  value: AdminDateRangePreset;
  label: string;
}

export const ADMIN_DATE_RANGE_OPTIONS: AdminDateRangeOption[] = [
  { value: "all", label: "All Time" },
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "7d", label: "Past 7 Days" },
  { value: "30d", label: "Past 30 Days" },
  { value: "60d", label: "Past 60 Days" },
  { value: "this_month", label: "This Month" },
];

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function getIstDayBounds(now: Date = new Date()) {
  const istNowMs = now.getTime() + IST_OFFSET_MS;
  const istDate = new Date(istNowMs);
  const year = istDate.getUTCFullYear();
  const month = istDate.getUTCMonth();
  const day = istDate.getUTCDate();

  const todayStartUtcMs = Date.UTC(year, month, day, 0, 0, 0, 0) - IST_OFFSET_MS;
  const tomorrowStartUtcMs = todayStartUtcMs + 24 * 60 * 60 * 1000;
  const yesterdayStartUtcMs = todayStartUtcMs - 24 * 60 * 60 * 1000;
  const monthStartUtcMs = Date.UTC(year, month, 1, 0, 0, 0, 0) - IST_OFFSET_MS;

  return {
    nowMs: now.getTime(),
    todayStartUtcMs,
    tomorrowStartUtcMs,
    yesterdayStartUtcMs,
    monthStartUtcMs,
  };
}

/**
 * Checks whether an ISO timestamp or YYYY-MM-DD date string falls within the
 * selected IST (Asia/Kolkata) calendar preset.
 */
export function matchesAdminDateRange(
  dateInput: string | null | undefined,
  range: AdminDateRangePreset,
  now: Date = new Date()
): boolean {
  if (range === "all") return true;
  if (!dateInput) return false;

  const trimmed = dateInput.trim();
  const normalizedInput = /^\d{4}-\d{2}-\d{2}$/.test(trimmed)
    ? `${trimmed}T12:00:00+05:30`
    : trimmed;

  const ts = Date.parse(normalizedInput);
  if (Number.isNaN(ts)) return false;

  const {
    nowMs,
    todayStartUtcMs,
    tomorrowStartUtcMs,
    yesterdayStartUtcMs,
    monthStartUtcMs,
  } = getIstDayBounds(now);

  switch (range) {
    case "today":
      return ts >= todayStartUtcMs && ts < tomorrowStartUtcMs;
    case "yesterday":
      return ts >= yesterdayStartUtcMs && ts < todayStartUtcMs;
    case "7d":
      return ts >= nowMs - 7 * 24 * 60 * 60 * 1000;
    case "30d":
      return ts >= nowMs - 30 * 24 * 60 * 60 * 1000;
    case "60d":
      return ts >= nowMs - 60 * 24 * 60 * 60 * 1000;
    case "this_month":
      return ts >= monthStartUtcMs && ts < tomorrowStartUtcMs;
    default:
      return true;
  }
}

export function getAdminDateRangeLabel(range: AdminDateRangePreset): string {
  return (
    ADMIN_DATE_RANGE_OPTIONS.find((opt) => opt.value === range)?.label ??
    "All Time"
  );
}
