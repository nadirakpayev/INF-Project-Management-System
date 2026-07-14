import type { CurrencyCode } from "../../domain/types";

export const CURRENCY_OPTIONS: ReadonlyArray<{
  description: string;
  label: string;
  value: CurrencyCode;
}> = [
  { value: "KZT", label: "KZT — Казахстанский тенге", description: "₸" },
  { value: "USD", label: "USD — Доллар США", description: "$" },
  { value: "EUR", label: "EUR — Евро", description: "€" },
];

export function moneyMinorToInput(value: number | undefined): string {
  if (value === undefined) return "";
  return (value / 100).toFixed(2).replace(/\.00$/, "");
}

export function parseMoneyMinor(value: string): number | undefined {
  const normalized = value.trim().replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(?:\.\d{0,2})?$/.test(normalized)) return undefined;
  const amount = Number(normalized);
  if (!Number.isFinite(amount)) return undefined;
  const minor = Math.round(amount * 100);
  return Number.isSafeInteger(minor) ? minor : undefined;
}

export function currencySymbol(currency: CurrencyCode): string {
  switch (currency) {
    case "KZT":
      return "₸";
    case "USD":
      return "$";
    case "EUR":
      return "€";
  }
}
