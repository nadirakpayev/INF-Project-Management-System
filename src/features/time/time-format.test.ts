import { describe, expect, it } from "vitest";
import {
  formatClockDuration,
  formatDuration,
  formatTimerElapsed,
  parseDuration,
} from "./time-format";

describe("parseDuration", () => {
  it.each([
    ["1w", 2_400],
    ["1d", 480],
    ["1h", 60],
    ["1m", 1],
    ["1н", 2_400],
    ["1д", 480],
    ["1ч", 60],
    ["1м", 1],
  ])("понимает Jira-style единицу %s", (value, expected) => {
    expect(parseDuration(value)).toBe(expected);
  });

  it("складывает составную Jira-style длительность на английском и русском", () => {
    expect(parseDuration("1w 2d 3h 4m")).toBe(3_544);
    expect(parseDuration("1н 2д 3ч 4м")).toBe(3_544);
    expect(parseDuration("1w2d3h4m")).toBe(3_544);
  });

  it("игнорирует регистр и разрешенные пробелы и разделители", () => {
    expect(parseDuration("  1W, 2D + 3H; 4M  ")).toBe(3_544);
    expect(parseDuration("\t1Н  2Д\n3Ч + 4М ")).toBe(3_544);
  });

  it("считает число без единицы часами и поддерживает дробные значения", () => {
    expect(parseDuration("2")).toBe(120);
    expect(parseDuration("1.5")).toBe(90);
    expect(parseDuration("1,25")).toBe(75);
    expect(parseDuration("0.01h")).toBe(1);
  });

  it.each(["", "   ", "abc", "1y", "1h later", "-1", "-1h", "+1h x"])(
    "отклоняет пустое или некорректное значение %j",
    (value) => {
      expect(parseDuration(value)).toBeUndefined();
    },
  );

  it("возвращает ноль для явной нулевой длительности", () => {
    expect(parseDuration("0")).toBe(0);
    expect(parseDuration("0h")).toBe(0);
    expect(parseDuration("0ч 0м")).toBe(0);
  });
});

describe("formatDuration", () => {
  it.each([
    [undefined, "Не задано"],
    [-1, "0м"],
    [0, "0м"],
    [1, "1м"],
    [59, "59м"],
    [60, "1ч"],
    [479, "7ч 59м"],
    [480, "1д"],
    [2_399, "4д 7ч 59м"],
    [2_400, "1н"],
    [2_941, "1н 1д 1ч 1м"],
  ] as const)("форматирует %s минут как %s", (minutes, expected) => {
    expect(formatDuration(minutes)).toBe(expected);
  });
});

describe("timer and clock formatting", () => {
  it.each([
    [-1, "0м"],
    [0, "0м"],
    [59, "59м"],
    [60, "1ч 00м"],
    [61, "1ч 01м"],
    [125, "2ч 05м"],
    [60.9, "1ч 00м"],
  ])("форматирует clock duration %s как %s", (minutes, expected) => {
    expect(formatClockDuration(minutes)).toBe(expected);
  });

  it.each([
    [0, "00:00:00"],
    [999, "00:00:00"],
    [1_000, "00:00:01"],
    [59_000, "00:00:59"],
    [60_000, "00:01:00"],
    [3_661_000, "01:01:01"],
    [36_061_000, "10:01:01"],
  ])("форматирует прошедшие %s мс как %s", (elapsedMs, expected) => {
    const startedAt = "2026-07-11T12:00:00.000Z";
    expect(formatTimerElapsed(startedAt, Date.parse(startedAt) + elapsedMs)).toBe(
      expected,
    );
  });

  it("не показывает отрицательное время при clock skew", () => {
    const startedAt = "2026-07-11T12:00:00.000Z";
    expect(formatTimerElapsed(startedAt, Date.parse(startedAt) - 1_000)).toBe(
      "00:00:00",
    );
  });
});
