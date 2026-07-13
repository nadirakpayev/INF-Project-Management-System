import type { ProjectHealth, WorkItemPriority, WorkspaceRole } from "../../domain/types";

export const PRIORITY_COPY: Record<
  WorkItemPriority,
  {
    description: string;
    label: string;
    tone: "neutral" | "low" | "medium" | "high" | "urgent";
  }
> = {
  NO_PRIORITY: {
    label: "Без приоритета",
    description: "Приоритет не задан",
    tone: "neutral",
  },
  LOW: {
    label: "Низкий",
    description: "Незначительное влияние или есть обходной путь",
    tone: "low",
  },
  MEDIUM: {
    label: "Средний",
    description: "Может повлиять на выполнение",
    tone: "medium",
  },
  HIGH: {
    label: "Высокий",
    description: "Может заблокировать выполнение",
    tone: "high",
  },
  URGENT: {
    label: "Срочный",
    description: "Блокирует работу",
    tone: "urgent",
  },
};

export const ROLE_COPY: Record<WorkspaceRole, string> = {
  ADMIN: "Администратор",
  MANAGER: "Руководитель",
  MEMBER: "Участник",
  VIEWER: "Наблюдатель",
};

export const HEALTH_COPY: Record<ProjectHealth, string> = {
  ON_TRACK: "По плану",
  AT_RISK: "Есть риск",
  OFF_TRACK: "Вне плана",
  PAUSED: "На паузе",
  DONE: "Завершен",
};

const DATE_FORMATTER = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
});

const FULL_DATE_FORMATTER = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

function parseDate(value: string): Date {
  return new Date(`${value}T12:00:00`);
}

export function formatShortDate(value?: string): string {
  return value ? DATE_FORMATTER.format(parseDate(value)).replace(".", "") : "Без срока";
}

export function formatFullDate(value?: string): string {
  return value ? FULL_DATE_FORMATTER.format(parseDate(value)) : "Без срока";
}
