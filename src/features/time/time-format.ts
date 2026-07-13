const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 8 * MINUTES_PER_HOUR;
const MINUTES_PER_WEEK = 5 * MINUTES_PER_DAY;

const UNIT_MINUTES: Record<string, number> = {
  w: MINUTES_PER_WEEK,
  н: MINUTES_PER_WEEK,
  d: MINUTES_PER_DAY,
  д: MINUTES_PER_DAY,
  h: MINUTES_PER_HOUR,
  ч: MINUTES_PER_HOUR,
  m: 1,
  м: 1,
};

export function parseDuration(value: string): number | undefined {
  const normalized = value.trim().toLocaleLowerCase("ru");
  if (!normalized) return undefined;
  if (/^\d+(?:[.,]\d+)?$/.test(normalized)) {
    return Math.round(Number(normalized.replace(",", ".")) * MINUTES_PER_HOUR);
  }

  let total = 0;
  let matched = false;
  const remainder = normalized.replace(
    /(\d+(?:[.,]\d+)?)\s*([wнdдhчmм])/giu,
    (_match, amount: string, unit: string) => {
      matched = true;
      total += Number(amount.replace(",", ".")) * (UNIT_MINUTES[unit] ?? 0);
      return "";
    },
  );

  if (!matched || remainder.replace(/[\s,;+]/g, "")) return undefined;
  return Math.max(0, Math.round(total));
}

export function formatDuration(minutes?: number): string {
  if (minutes === undefined) return "Не задано";
  if (minutes <= 0) return "0м";

  let remaining = Math.round(minutes);
  const weeks = Math.floor(remaining / MINUTES_PER_WEEK);
  remaining %= MINUTES_PER_WEEK;
  const days = Math.floor(remaining / MINUTES_PER_DAY);
  remaining %= MINUTES_PER_DAY;
  const hours = Math.floor(remaining / MINUTES_PER_HOUR);
  const mins = remaining % MINUTES_PER_HOUR;
  return [
    weeks ? `${weeks}н` : "",
    days ? `${days}д` : "",
    hours ? `${hours}ч` : "",
    mins ? `${mins}м` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export function formatClockDuration(minutes: number): string {
  const safe = Math.max(0, Math.floor(minutes));
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  return hours ? `${hours}ч ${String(mins).padStart(2, "0")}м` : `${mins}м`;
}

export function formatTimerElapsed(startedAt: string, now = Date.now()): string {
  const elapsedSeconds = Math.max(0, Math.floor((now - new Date(startedAt).getTime()) / 1000));
  const hours = Math.floor(elapsedSeconds / 3600);
  const minutes = Math.floor((elapsedSeconds % 3600) / 60);
  const seconds = elapsedSeconds % 60;
  return [hours, minutes, seconds].map((value) => String(value).padStart(2, "0")).join(":");
}
