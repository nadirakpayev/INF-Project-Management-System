import {
  MAX_SAVED_VIEW_CONDITIONS,
  MAX_SAVED_VIEW_FILTER_VALUES,
  MAX_SAVED_VIEW_FILTER_VALUE_LENGTH,
  MAX_SAVED_VIEW_SORT_FIELDS,
  SAVED_VIEW_FILTER_FIELDS,
  SAVED_VIEW_FILTER_MATCHES,
  SAVED_VIEW_FILTER_OPERATORS,
  SAVED_VIEW_SORT_FIELDS,
  SORT_DIRECTIONS,
} from "../../domain/types";
import type {
  SavedViewFilterField,
  SavedViewFilterOperator,
  SavedWorkItemViewCondition,
  SavedWorkItemViewQuery,
  SavedWorkItemViewSort,
} from "../../domain/types";
import { isSavedViewConfigurationWithinLimit } from "../../domain/saved-view-limits";
import type { WorkItemView } from "./view-model";

export const WORK_ITEM_QUERY_SEARCH_PARAM = "workItemQuery";
export const WORK_ITEM_SORT_SEARCH_PARAM = "workItemSort";
export const WORK_ITEM_VIEW_ID_SEARCH_PARAM = "viewId";
export const CURRENT_USER_FILTER_VALUE = "CURRENT_USER";
export const UNASSIGNED_FILTER_VALUE = "UNASSIGNED";

const SEARCH_FORMAT_VERSION = 1;
const MAX_SEARCH_PAYLOAD_LENGTH = 20_000;

export const EMPTY_WORK_ITEM_QUERY: SavedWorkItemViewQuery = {
  match: "ALL",
  conditions: [],
};

export interface WorkItemQueryContext {
  currentUserId: string;
  today: string;
}

export interface WorkItemQueryValidationResult {
  valid: boolean;
  errors: string[];
  query?: SavedWorkItemViewQuery;
}

export interface WorkItemSortValidationResult {
  valid: boolean;
  errors: string[];
  sort?: SavedWorkItemViewSort[];
}

export interface ParsedWorkItemQuery {
  query: SavedWorkItemViewQuery;
  sort: SavedWorkItemViewSort[];
}

export interface WorkItemQuerySummaryOptions {
  resolveValue?: (
    field: SavedViewFilterField,
    value: string,
  ) => string | undefined;
}

const allowedOperators: Record<
  SavedViewFilterField,
  ReadonlySet<SavedViewFilterOperator>
> = {
  TYPE: new Set(["IS", "IS_NOT", "IN", "NOT_IN"]),
  STATUS: new Set(["IS", "IS_NOT", "IN", "NOT_IN"]),
  ASSIGNEE: new Set([
    "IS",
    "IS_NOT",
    "IN",
    "NOT_IN",
    "IS_EMPTY",
    "IS_NOT_EMPTY",
  ]),
  PRIORITY: new Set(["IS", "IS_NOT", "IN", "NOT_IN"]),
  PLANNING_BUCKET: new Set(["IS", "IS_NOT", "IN", "NOT_IN"]),
  PROJECT: new Set(["IS", "IS_NOT", "IN", "NOT_IN"]),
  STAGE: new Set([
    "IS",
    "IS_NOT",
    "IN",
    "NOT_IN",
    "IS_EMPTY",
    "IS_NOT_EMPTY",
  ]),
  LABEL: new Set([
    "IS",
    "IS_NOT",
    "IN",
    "NOT_IN",
    "CONTAINS",
    "IS_EMPTY",
    "IS_NOT_EMPTY",
  ]),
  DUE_DATE: new Set([
    "IS",
    "IS_NOT",
    "IS_EMPTY",
    "IS_NOT_EMPTY",
    "BEFORE",
    "AFTER",
    "ON_OR_BEFORE",
    "ON_OR_AFTER",
  ]),
};

const emptyOperators = new Set<SavedViewFilterOperator>([
  "IS_EMPTY",
  "IS_NOT_EMPTY",
]);
const listOperators = new Set<SavedViewFilterOperator>(["IN", "NOT_IN"]);
const dateOperators = new Set<SavedViewFilterOperator>([
  "IS",
  "IS_NOT",
  "BEFORE",
  "AFTER",
  "ON_OR_BEFORE",
  "ON_OR_AFTER",
]);
const priorityValues = new Set([
  "NO_PRIORITY",
  "LOW",
  "MEDIUM",
  "HIGH",
  "URGENT",
]);
const planningBucketValues = new Set(["BACKLOG", "ACTIVE"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isMember<T extends string>(
  value: unknown,
  values: readonly T[],
): value is T {
  return typeof value === "string" && values.includes(value as T);
}

function isIsoDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const normalized = new Date(
    Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])),
  )
    .toISOString()
    .slice(0, 10);
  return normalized === value;
}

function normalizeString(
  value: unknown,
  label: string,
  errors: string[],
): string | undefined {
  if (typeof value !== "string") {
    errors.push(`${label}: ожидается строка.`);
    return undefined;
  }
  const normalized = value.trim();
  if (!normalized) {
    errors.push(`${label}: значение не может быть пустым.`);
    return undefined;
  }
  if (normalized.length > MAX_SAVED_VIEW_FILTER_VALUE_LENGTH) {
    errors.push(`${label}: значение слишком длинное.`);
    return undefined;
  }
  return normalized;
}

function validateSemanticValue(
  field: SavedViewFilterField,
  value: string,
  label: string,
  errors: string[],
): void {
  if (
    (value === CURRENT_USER_FILTER_VALUE || value === UNASSIGNED_FILTER_VALUE) &&
    field !== "ASSIGNEE"
  ) {
    errors.push(`${label}: специальное значение доступно только исполнителю.`);
    return;
  }
  if (field === "PRIORITY" && !priorityValues.has(value)) {
    errors.push(`${label}: неизвестный приоритет.`);
  }
  if (field === "PLANNING_BUCKET" && !planningBucketValues.has(value)) {
    errors.push(`${label}: неизвестная очередь планирования.`);
  }
  if (field === "DUE_DATE" && !isIsoDate(value)) {
    errors.push(`${label}: дата должна быть в формате YYYY-MM-DD.`);
  }
}

function normalizeCondition(
  input: unknown,
  index: number,
  errors: string[],
): SavedWorkItemViewCondition | undefined {
  const label = `Условие ${index + 1}`;
  if (!isRecord(input)) {
    errors.push(`${label}: ожидается объект.`);
    return undefined;
  }
  if (!isMember(input.field, SAVED_VIEW_FILTER_FIELDS)) {
    errors.push(`${label}: неизвестное поле.`);
    return undefined;
  }
  if (!isMember(input.operator, SAVED_VIEW_FILTER_OPERATORS)) {
    errors.push(`${label}: неизвестный оператор.`);
    return undefined;
  }

  const field = input.field;
  const operator = input.operator;
  if (!allowedOperators[field].has(operator)) {
    errors.push(`${label}: оператор ${operator} неприменим к полю ${field}.`);
    return undefined;
  }

  if (emptyOperators.has(operator)) {
    if (input.value !== undefined) {
      errors.push(`${label}: оператор ${operator} не принимает значение.`);
      return undefined;
    }
    return { field, operator };
  }

  if (listOperators.has(operator)) {
    if (!Array.isArray(input.value) || input.value.length === 0) {
      errors.push(`${label}: оператор ${operator} ожидает непустой список.`);
      return undefined;
    }
    if (input.value.length > MAX_SAVED_VIEW_FILTER_VALUES) {
      errors.push(`${label}: в списке слишком много значений.`);
      return undefined;
    }
    const values: string[] = [];
    input.value.forEach((candidate, valueIndex) => {
      const normalized = normalizeString(
        candidate,
        `${label}, значение ${valueIndex + 1}`,
        errors,
      );
      if (normalized === undefined) return;
      validateSemanticValue(field, normalized, label, errors);
      values.push(normalized);
    });
    if (errors.length > 0 && values.length !== input.value.length) {
      return undefined;
    }
    const uniqueValues = [...new Set(values)].sort(compareText);
    return { field, operator, value: uniqueValues };
  }

  const value = normalizeString(input.value, label, errors);
  if (value === undefined) return undefined;
  validateSemanticValue(field, value, label, errors);
  if (field === "DUE_DATE" && !dateOperators.has(operator)) {
    errors.push(`${label}: оператор не поддерживается для даты.`);
    return undefined;
  }
  return { field, operator, value };
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function conditionKey(condition: SavedWorkItemViewCondition): string {
  return JSON.stringify([
    condition.field,
    condition.operator,
    condition.value ?? null,
  ]);
}

function canonicalizeConditions(
  conditions: SavedWorkItemViewCondition[],
): SavedWorkItemViewCondition[] {
  const unique = new Map<string, SavedWorkItemViewCondition>();
  for (const condition of conditions) {
    unique.set(conditionKey(condition), condition);
  }
  return [...unique.values()].sort((left, right) =>
    compareText(conditionKey(left), conditionKey(right)),
  );
}

export function validateWorkItemQuery(
  input: unknown,
): WorkItemQueryValidationResult {
  const errors: string[] = [];
  if (!isRecord(input)) {
    return { valid: false, errors: ["Фильтр должен быть объектом."] };
  }
  if (!isMember(input.match, SAVED_VIEW_FILTER_MATCHES)) {
    errors.push("Неизвестный режим объединения условий.");
  }
  if (!Array.isArray(input.conditions)) {
    errors.push("Список условий отсутствует.");
    return { valid: false, errors };
  }
  if (input.conditions.length > MAX_SAVED_VIEW_CONDITIONS) {
    errors.push(`Допустимо не более ${MAX_SAVED_VIEW_CONDITIONS} условий.`);
  }

  const conditions = input.conditions
    .slice(0, MAX_SAVED_VIEW_CONDITIONS)
    .map((condition, index) => normalizeCondition(condition, index, errors))
    .filter(
      (condition): condition is SavedWorkItemViewCondition =>
        condition !== undefined,
    );

  if (errors.length > 0 || !isMember(input.match, SAVED_VIEW_FILTER_MATCHES)) {
    return { valid: false, errors };
  }
  const normalizedConditions = canonicalizeConditions(conditions);
  return {
    valid: true,
    errors: [],
    query: {
      match: normalizedConditions.length === 0 ? "ALL" : input.match,
      conditions: normalizedConditions,
    },
  };
}

export function normalizeWorkItemQuery(
  input: unknown,
): SavedWorkItemViewQuery {
  const result = validateWorkItemQuery(input);
  return result.query ?? { match: "ALL", conditions: [] };
}

/**
 * Produces the executable part of an editor draft. A newly added condition is
 * intentionally allowed to be incomplete while the user is choosing its
 * value; complete sibling conditions must continue to filter the list and be
 * reflected in the URL during that edit.
 */
export function getApplicableWorkItemQuery(
  input: SavedWorkItemViewQuery,
): SavedWorkItemViewQuery {
  const match = isMember(input.match, SAVED_VIEW_FILTER_MATCHES)
    ? input.match
    : "ALL";
  const conditions = input.conditions
    .slice(0, MAX_SAVED_VIEW_CONDITIONS)
    .flatMap((condition) => {
      const result = validateWorkItemQuery({
        match: "ALL",
        conditions: [condition],
      });
      return result.valid && result.query ? result.query.conditions : [];
    });
  return normalizeWorkItemQuery({ match, conditions });
}

export function validateWorkItemSort(
  input: unknown,
): WorkItemSortValidationResult {
  if (!Array.isArray(input)) {
    return { valid: false, errors: ["Сортировка должна быть списком."] };
  }
  const errors: string[] = [];
  if (input.length > MAX_SAVED_VIEW_SORT_FIELDS) {
    errors.push(`Допустимо не более ${MAX_SAVED_VIEW_SORT_FIELDS} полей сортировки.`);
  }
  const seenFields = new Set<string>();
  const sort: SavedWorkItemViewSort[] = [];
  input.slice(0, MAX_SAVED_VIEW_SORT_FIELDS).forEach((candidate, index) => {
    if (!isRecord(candidate)) {
      errors.push(`Сортировка ${index + 1}: ожидается объект.`);
      return;
    }
    if (!isMember(candidate.field, SAVED_VIEW_SORT_FIELDS)) {
      errors.push(`Сортировка ${index + 1}: неизвестное поле.`);
      return;
    }
    if (!isMember(candidate.direction, SORT_DIRECTIONS)) {
      errors.push(`Сортировка ${index + 1}: неизвестное направление.`);
      return;
    }
    if (seenFields.has(candidate.field)) {
      errors.push(`Сортировка ${index + 1}: поле уже используется.`);
      return;
    }
    seenFields.add(candidate.field);
    sort.push({ field: candidate.field, direction: candidate.direction });
  });
  return errors.length > 0
    ? { valid: false, errors }
    : { valid: true, errors: [], sort };
}

export function normalizeWorkItemSort(input: unknown): SavedWorkItemViewSort[] {
  return validateWorkItemSort(input).sort ?? [];
}

function fieldValues(
  view: WorkItemView,
  field: SavedViewFilterField,
): string[] {
  switch (field) {
    case "TYPE":
      return [view.item.typeId];
    case "STATUS":
      return [view.item.statusId];
    case "ASSIGNEE":
      return view.item.assigneeId ? [view.item.assigneeId] : [];
    case "PRIORITY":
      return [view.item.priority];
    case "PLANNING_BUCKET":
      return [view.item.planningBucket];
    case "PROJECT":
      return [view.item.projectId];
    case "STAGE":
      return view.effectiveStage ? [view.effectiveStage.id] : [];
    case "LABEL":
      return view.item.labels.map((label) => label.trim()).filter(Boolean);
    case "DUE_DATE":
      return view.item.dueDate ? [view.item.dueDate] : [];
  }
}

function resolveFilterValue(value: string, context: WorkItemQueryContext): string {
  return value === CURRENT_USER_FILTER_VALUE ? context.currentUserId : value;
}

function equalValue(
  field: SavedViewFilterField,
  actual: string,
  expected: string,
): boolean {
  if (field === "LABEL") {
    return actual.toLocaleLowerCase("ru") === expected.toLocaleLowerCase("ru");
  }
  return actual === expected;
}

function matchesAnyExpected(
  field: SavedViewFilterField,
  actualValues: string[],
  expectedValues: string[],
  context: WorkItemQueryContext,
): boolean {
  const wantsUnassigned = expectedValues.includes(UNASSIGNED_FILTER_VALUE);
  if (actualValues.length === 0) return wantsUnassigned;
  return expectedValues.some((expected) => {
    if (expected === UNASSIGNED_FILTER_VALUE) return false;
    const resolved = resolveFilterValue(expected, context);
    return actualValues.some((actual) => equalValue(field, actual, resolved));
  });
}

export function matchesWorkItemQuery(
  view: WorkItemView,
  query: SavedWorkItemViewQuery,
  context: WorkItemQueryContext,
): boolean {
  const normalized = normalizeWorkItemQuery(query);
  if (normalized.conditions.length === 0) return true;

  const matchesCondition = (condition: SavedWorkItemViewCondition): boolean => {
    const values = fieldValues(view, condition.field);
    if (condition.operator === "IS_EMPTY") return values.length === 0;
    if (condition.operator === "IS_NOT_EMPTY") return values.length > 0;

    const expected = Array.isArray(condition.value)
      ? condition.value
      : condition.value === undefined
        ? []
        : [condition.value];

    if (condition.operator === "IS" || condition.operator === "IN") {
      return matchesAnyExpected(condition.field, values, expected, context);
    }
    if (condition.operator === "IS_NOT" || condition.operator === "NOT_IN") {
      return !matchesAnyExpected(condition.field, values, expected, context);
    }
    if (condition.operator === "CONTAINS") {
      const needle = expected[0]?.toLocaleLowerCase("ru") ?? "";
      return values.some((value) =>
        value.toLocaleLowerCase("ru").includes(needle),
      );
    }

    const actualDate = values[0];
    const expectedDate = expected[0];
    if (!actualDate || !expectedDate) return false;
    switch (condition.operator) {
      case "BEFORE":
        return actualDate < expectedDate;
      case "AFTER":
        return actualDate > expectedDate;
      case "ON_OR_BEFORE":
        return actualDate <= expectedDate;
      case "ON_OR_AFTER":
        return actualDate >= expectedDate;
      default:
        return false;
    }
  };

  return normalized.match === "ALL"
    ? normalized.conditions.every(matchesCondition)
    : normalized.conditions.some(matchesCondition);
}

const priorityRank: Record<string, number> = {
  NO_PRIORITY: 0,
  LOW: 1,
  MEDIUM: 2,
  HIGH: 3,
  URGENT: 4,
};

function compareOptional(
  left: string | undefined,
  right: string | undefined,
  direction: "ASC" | "DESC",
): number {
  if (left === undefined && right === undefined) return 0;
  if (left === undefined) return 1;
  if (right === undefined) return -1;
  return compareText(left, right) * (direction === "ASC" ? 1 : -1);
}

function compareSortField(
  left: WorkItemView,
  right: WorkItemView,
  sort: SavedWorkItemViewSort,
): number {
  const multiplier = sort.direction === "ASC" ? 1 : -1;
  switch (sort.field) {
    case "UPDATED_AT":
      return compareText(left.item.updatedAt, right.item.updatedAt) * multiplier;
    case "CREATED_AT":
      return compareText(left.item.createdAt, right.item.createdAt) * multiplier;
    case "DUE_DATE":
      return compareOptional(left.item.dueDate, right.item.dueDate, sort.direction);
    case "PRIORITY":
      return (
        (priorityRank[left.item.priority] - priorityRank[right.item.priority]) *
        multiplier
      );
    case "STATUS": {
      const orderComparison = (left.status.order - right.status.order) * multiplier;
      return (
        orderComparison ||
        left.status.name.localeCompare(right.status.name, "ru", {
          numeric: true,
          sensitivity: "base",
        }) * multiplier
      );
    }
    case "TITLE":
      return (
        left.item.title.localeCompare(right.item.title, "ru", {
          numeric: true,
          sensitivity: "base",
        }) * multiplier
      );
    case "PROJECT":
      return (
        left.project.name.localeCompare(right.project.name, "ru", {
          numeric: true,
          sensitivity: "base",
        }) * multiplier
      );
    case "ASSIGNEE":
      return compareOptional(
        left.assignee?.displayName,
        right.assignee?.displayName,
        sort.direction,
      );
  }
}

export function applyWorkItemQuery(
  views: readonly WorkItemView[],
  query: SavedWorkItemViewQuery,
  context: WorkItemQueryContext,
  sort: readonly SavedWorkItemViewSort[] = [],
): WorkItemView[] {
  const normalizedSort = normalizeWorkItemSort(sort);
  const filtered = views.filter((view) =>
    matchesWorkItemQuery(view, query, context),
  );
  if (normalizedSort.length === 0) return filtered;

  return filtered.sort((left, right) => {
    for (const sortItem of normalizedSort) {
      const comparison = compareSortField(left, right, sortItem);
      if (comparison !== 0) return comparison;
    }
    return compareText(left.key, right.key) || compareText(left.item.id, right.item.id);
  });
}

function emptyParsedQuery(): ParsedWorkItemQuery {
  return { query: { match: "ALL", conditions: [] }, sort: [] };
}

function toSearchParams(input: URLSearchParams | string): URLSearchParams {
  if (typeof input !== "string") return new URLSearchParams(input);
  return new URLSearchParams(input.startsWith("?") ? input.slice(1) : input);
}

export function hasAddressedWorkItemViewSearch(
  input: URLSearchParams | string,
): boolean {
  const params = toSearchParams(input);
  return (
    params.has(WORK_ITEM_QUERY_SEARCH_PARAM) ||
    params.has(WORK_ITEM_SORT_SEARCH_PARAM) ||
    params.has(WORK_ITEM_VIEW_ID_SEARCH_PARAM)
  );
}

export function serializeWorkItemQuery(
  query: SavedWorkItemViewQuery,
  sort: readonly SavedWorkItemViewSort[] = [],
): URLSearchParams {
  const normalizedQuery = normalizeWorkItemQuery(query);
  const normalizedSort = normalizeWorkItemSort(sort);
  if (!isSavedViewConfigurationWithinLimit(normalizedQuery, normalizedSort)) {
    throw new RangeError("Конфигурация представления слишком велика для адресной строки.");
  }
  const params = new URLSearchParams();
  if (normalizedQuery.conditions.length > 0) {
    params.set(
      WORK_ITEM_QUERY_SEARCH_PARAM,
      JSON.stringify({ version: SEARCH_FORMAT_VERSION, ...normalizedQuery }),
    );
  }
  if (normalizedSort.length > 0) {
    params.set(
      WORK_ITEM_SORT_SEARCH_PARAM,
      JSON.stringify({ version: SEARCH_FORMAT_VERSION, sort: normalizedSort }),
    );
  }
  return params;
}

export function parseWorkItemQuery(
  input: URLSearchParams | string,
): ParsedWorkItemQuery {
  try {
    const params = toSearchParams(input);
    const queryPayloads = params.getAll(WORK_ITEM_QUERY_SEARCH_PARAM);
    const sortPayloads = params.getAll(WORK_ITEM_SORT_SEARCH_PARAM);
    if (queryPayloads.length > 1 || sortPayloads.length > 1) {
      return emptyParsedQuery();
    }
    const queryPayload = queryPayloads[0];
    const sortPayload = sortPayloads[0];
    if (
      (queryPayload?.length ?? 0) > MAX_SEARCH_PAYLOAD_LENGTH ||
      (sortPayload?.length ?? 0) > MAX_SEARCH_PAYLOAD_LENGTH
    ) {
      return emptyParsedQuery();
    }

    let query: SavedWorkItemViewQuery = { match: "ALL", conditions: [] };
    if (queryPayload !== undefined) {
      const parsed: unknown = JSON.parse(queryPayload);
      if (!isRecord(parsed) || parsed.version !== SEARCH_FORMAT_VERSION) {
        return emptyParsedQuery();
      }
      const validation = validateWorkItemQuery({
        match: parsed.match,
        conditions: parsed.conditions,
      });
      if (!validation.valid || !validation.query) return emptyParsedQuery();
      query = validation.query;
    }

    let sort: SavedWorkItemViewSort[] = [];
    if (sortPayload !== undefined) {
      const parsed: unknown = JSON.parse(sortPayload);
      if (!isRecord(parsed) || parsed.version !== SEARCH_FORMAT_VERSION) {
        return emptyParsedQuery();
      }
      const validation = validateWorkItemSort(parsed.sort);
      if (!validation.valid || !validation.sort) return emptyParsedQuery();
      sort = validation.sort;
    }
    return isSavedViewConfigurationWithinLimit(query, sort)
      ? { query, sort }
      : emptyParsedQuery();
  } catch {
    return emptyParsedQuery();
  }
}

const fieldLabels: Record<SavedViewFilterField, string> = {
  TYPE: "Тип",
  STATUS: "Статус",
  ASSIGNEE: "Исполнитель",
  PRIORITY: "Приоритет",
  PLANNING_BUCKET: "Планирование",
  PROJECT: "Проект",
  STAGE: "Этап",
  LABEL: "Метка",
  DUE_DATE: "Срок",
};

const operatorLabels: Record<SavedViewFilterOperator, string> = {
  IS: "равно",
  IS_NOT: "не равно",
  IN: "один из",
  NOT_IN: "не входит в",
  CONTAINS: "содержит",
  IS_EMPTY: "не заполнено",
  IS_NOT_EMPTY: "заполнено",
  BEFORE: "до",
  AFTER: "после",
  ON_OR_BEFORE: "не позднее",
  ON_OR_AFTER: "не раньше",
};

const builtInValueLabels: Record<string, string> = {
  CURRENT_USER: "текущий пользователь",
  UNASSIGNED: "не назначено",
  NO_PRIORITY: "без приоритета",
  LOW: "низкий",
  MEDIUM: "средний",
  HIGH: "высокий",
  URGENT: "срочный",
  BACKLOG: "бэклог",
  ACTIVE: "в работе",
};

export function getWorkItemQuerySummary(
  query: SavedWorkItemViewQuery,
  options: WorkItemQuerySummaryOptions = {},
): string {
  const normalized = normalizeWorkItemQuery(query);
  if (normalized.conditions.length === 0) return "Все задачи";

  const conditions = normalized.conditions.map((condition) => {
    const value = Array.isArray(condition.value)
      ? condition.value
          .map(
            (item) =>
              options.resolveValue?.(condition.field, item) ??
              builtInValueLabels[item] ??
              item,
          )
          .join(", ")
      : condition.value === undefined
        ? ""
        : (options.resolveValue?.(condition.field, condition.value) ??
          builtInValueLabels[condition.value] ??
          condition.value);
    return [fieldLabels[condition.field], operatorLabels[condition.operator], value]
      .filter(Boolean)
      .join(" ");
  });
  const prefix = normalized.match === "ALL" ? "Все условия" : "Любое условие";
  return `${prefix}: ${conditions.join(normalized.match === "ALL" ? "; и " : "; или ")}`;
}
