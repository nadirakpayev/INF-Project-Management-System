import { MAX_RESOURCE_BOOKING_SPAN_DAYS } from "./types";

const MILLISECONDS_PER_DAY = 24 * 60 * 60 * 1_000;

function parseIsoDate(value: string): number | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const timestamp = Date.parse(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(timestamp)) return undefined;
  return new Date(timestamp).toISOString().slice(0, 10) === value
    ? timestamp
    : undefined;
}

export function getInclusiveIsoDateSpanDays(
  startDate: string,
  endDate: string,
): number | undefined {
  const start = parseIsoDate(startDate);
  const end = parseIsoDate(endDate);
  if (start === undefined || end === undefined || start > end) return undefined;
  return Math.floor((end - start) / MILLISECONDS_PER_DAY) + 1;
}

export function hasWorkingDayInDateRange(
  startDate: string,
  endDate: string,
): boolean {
  const start = parseIsoDate(startDate);
  const spanDays = getInclusiveIsoDateSpanDays(startDate, endDate);
  if (start === undefined || spanDays === undefined) return false;

  for (let offset = 0; offset < Math.min(spanDays, 7); offset += 1) {
    const day = new Date(start + offset * MILLISECONDS_PER_DAY).getUTCDay();
    if (day !== 0 && day !== 6) return true;
  }
  return false;
}

export function isSupportedResourceBookingDateRange(
  startDate: string,
  endDate: string,
): boolean {
  const spanDays = getInclusiveIsoDateSpanDays(startDate, endDate);
  return (
    spanDays !== undefined &&
    spanDays <= MAX_RESOURCE_BOOKING_SPAN_DAYS &&
    hasWorkingDayInDateRange(startDate, endDate)
  );
}
