import type { DomainCommand } from "../src/domain/commands";
import {
  getInclusiveIsoDateSpanDays,
  hasWorkingDayInDateRange,
} from "../src/domain/resource-calendar";
import { isSavedViewConfigurationWithinLimit } from "../src/domain/saved-view-limits";
import {
  DOMAIN_SCHEMA_VERSION,
  MAX_APPROVAL_RESPONSE_COMMENT_LENGTH,
  MAX_PROJECT_DECISION_DESCRIPTION_LENGTH,
  MAX_PROJECT_DECISION_TITLE_LENGTH,
  MAX_CLIENT_COMPANY_NAME_LENGTH,
  MAX_BUDGET_SERVICE_NAME_LENGTH,
  MAX_MONEY_MINOR_UNITS,
  MAX_RATE_MINOR_PER_HOUR,
  CURRENCY_CODES,
  BILLING_MODELS,
  MAX_SAVED_VIEW_CONDITIONS,
  MAX_SAVED_VIEW_FILTER_VALUES,
  MAX_SAVED_VIEW_FILTER_VALUE_LENGTH,
  MAX_SAVED_VIEW_SORT_FIELDS,
  MAX_RESOURCE_NOTES_LENGTH,
  MAX_RESOURCE_BOOKING_SPAN_DAYS,
  MAX_RESOURCE_TITLE_LENGTH,
  MAX_WORK_ITEM_APPROVERS,
  MAX_WORK_ITEM_CHECKLIST_ITEM_TEXT_LENGTH,
  MAX_WORK_ITEM_CHECKLIST_ITEMS_PER_CHECKLIST,
  MAX_WORK_ITEM_CHECKLIST_TITLE_LENGTH,
  MAX_CAPACITY_MINUTES_PER_DAY,
  RESOURCE_ABSENCE_KINDS,
  RESOURCE_BOOKING_STATUSES,
  type DomainState,
  type SavedWorkItemViewQuery,
  type SavedWorkItemViewSort,
} from "../src/domain/types";

const MAX_COMMANDS_PER_REQUEST = 50;
const MAX_REQUEST_ID_LENGTH = 128;
const MAX_ID_LENGTH = 512;
const MAX_TEXT_LENGTH = 250_000;
const MAX_STRING_ARRAY_LENGTH = 10_000;

const SAVED_VIEW_ALLOWED_OPERATORS: Record<string, ReadonlySet<string>> = {
  TYPE: new Set(["IS", "IS_NOT", "IN", "NOT_IN"]),
  STATUS: new Set(["IS", "IS_NOT", "IN", "NOT_IN"]),
  ASSIGNEE: new Set(["IS", "IS_NOT", "IN", "NOT_IN", "IS_EMPTY", "IS_NOT_EMPTY"]),
  PRIORITY: new Set(["IS", "IS_NOT", "IN", "NOT_IN"]),
  PLANNING_BUCKET: new Set(["IS", "IS_NOT", "IN", "NOT_IN"]),
  PROJECT: new Set(["IS", "IS_NOT", "IN", "NOT_IN"]),
  STAGE: new Set(["IS", "IS_NOT", "IN", "NOT_IN", "IS_EMPTY", "IS_NOT_EMPTY"]),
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

const COMMAND_TYPES = [
  "ADD_WORKSPACE_USER",
  "UPDATE_USER",
  "SET_USER_ROLE",
  "SET_USER_STATUS",
  "CREATE_PROJECT",
  "UPDATE_PROJECT",
  "ARCHIVE_PROJECT",
  "CREATE_CLIENT_COMPANY",
  "UPDATE_CLIENT_COMPANY",
  "ARCHIVE_CLIENT_COMPANY",
  "UPSERT_PROJECT_BUDGET",
  "CREATE_BUDGET_SERVICE",
  "UPDATE_BUDGET_SERVICE",
  "ARCHIVE_BUDGET_SERVICE",
  "ASSIGN_WORK_ITEM_BUDGET_SERVICE",
  "ASSIGN_RESOURCE_BOOKING_BUDGET_SERVICE",
  "CREATE_STAGE",
  "UPDATE_STAGE",
  "REORDER_STAGES",
  "DELETE_STAGE",
  "CREATE_WORK_ITEM",
  "UPDATE_WORK_ITEM",
  "BULK_UPDATE_WORK_ITEMS",
  "MOVE_WORK_ITEM",
  "ARCHIVE_WORK_ITEM",
  "TRANSITION_WORK_ITEM",
  "SET_PLANNING_BUCKET",
  "ADD_COMMENT",
  "LOG_WORK",
  "UPDATE_WORKLOG",
  "DELETE_WORKLOG",
  "START_TIMER",
  "STOP_TIMER",
  "DISCARD_TIMER",
  "SCHEDULE_WORK_ITEM",
  "WATCH_WORK_ITEM",
  "UNWATCH_WORK_ITEM",
  "SET_NOTIFICATION_READ",
  "MARK_ALL_NOTIFICATIONS_READ",
  "CREATE_SAVED_VIEW",
  "UPDATE_SAVED_VIEW",
  "DELETE_SAVED_VIEW",
  "SET_SAVED_VIEW_FAVORITE",
  "CREATE_RESOURCE_BOOKING",
  "UPDATE_RESOURCE_BOOKING",
  "DELETE_RESOURCE_BOOKING",
  "CREATE_RESOURCE_ABSENCE",
  "UPDATE_RESOURCE_ABSENCE",
  "DELETE_RESOURCE_ABSENCE",
  "CREATE_WORK_ITEM_CHECKLIST",
  "UPDATE_WORK_ITEM_CHECKLIST",
  "DELETE_WORK_ITEM_CHECKLIST",
  "CREATE_WORK_ITEM_CHECKLIST_ITEM",
  "UPDATE_WORK_ITEM_CHECKLIST_ITEM",
  "DELETE_WORK_ITEM_CHECKLIST_ITEM",
  "REORDER_WORK_ITEM_CHECKLIST_ITEMS",
  "CREATE_WORK_ITEM_APPROVAL",
  "RESPOND_WORK_ITEM_APPROVAL",
  "CANCEL_WORK_ITEM_APPROVAL",
  "CREATE_PROJECT_DECISION",
  "SUPERSEDE_PROJECT_DECISION",
] as const;

type RemoteCommandType = (typeof COMMAND_TYPES)[number];
type JsonObject = Record<string, unknown>;

export class ApiInputError extends Error {
  readonly code = "INVALID_REQUEST";

  constructor(message: string) {
    super(message);
    this.name = "ApiInputError";
  }
}

export interface ValidatedCommandRequest {
  requestId: string;
  expectedRevision: number;
  commands: DomainCommand[];
  actorId: string;
}

function isObject(value: unknown): value is JsonObject {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function requireObject(value: unknown, path: string): JsonObject {
  if (!isObject(value)) {
    throw new ApiInputError(`${path} должен быть объектом.`);
  }
  return value;
}

function assertAllowedKeys(
  object: JsonObject,
  allowedKeys: readonly string[],
  path: string,
): void {
  const allowed = new Set(allowedKeys);
  const unknownKey = Object.keys(object).find((key) => !allowed.has(key));
  if (unknownKey) {
    throw new ApiInputError(`${path}.${unknownKey} не поддерживается.`);
  }
}

function requireString(
  object: JsonObject,
  key: string,
  path: string,
  maxLength = MAX_TEXT_LENGTH,
): string {
  const value = object[key];
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new ApiInputError(`${path}.${key} должен быть непустой строкой.`);
  }
  if (value.length > maxLength) {
    throw new ApiInputError(`${path}.${key} превышает допустимую длину.`);
  }
  return value;
}

function optionalString(
  object: JsonObject,
  key: string,
  path: string,
  options: { nullable?: boolean; maxLength?: number } = {},
): void {
  const value = object[key];
  if (value === undefined || (options.nullable && value === null)) {
    return;
  }
  if (typeof value !== "string") {
    throw new ApiInputError(`${path}.${key} должен быть строкой.`);
  }
  if (value.length > (options.maxLength ?? MAX_TEXT_LENGTH)) {
    throw new ApiInputError(`${path}.${key} превышает допустимую длину.`);
  }
}

function requireId(object: JsonObject, key: string, path: string): string {
  return requireString(object, key, path, MAX_ID_LENGTH);
}

function optionalId(
  object: JsonObject,
  key: string,
  path: string,
  nullable = false,
): void {
  optionalString(object, key, path, {
    nullable,
    maxLength: MAX_ID_LENGTH,
  });
}

function requireInteger(
  object: JsonObject,
  key: string,
  path: string,
  minimum?: number,
): number {
  const value = object[key];
  if (!Number.isSafeInteger(value)) {
    throw new ApiInputError(`${path}.${key} должен быть целым числом.`);
  }
  const result = value as number;
  if (minimum !== undefined && result < minimum) {
    throw new ApiInputError(`${path}.${key} должен быть не меньше ${minimum}.`);
  }
  return result;
}

function requireBoolean(object: JsonObject, key: string, path: string): boolean {
  const value = object[key];
  if (typeof value !== "boolean") {
    throw new ApiInputError(`${path}.${key} должен быть логическим значением.`);
  }
  return value;
}

function optionalInteger(
  object: JsonObject,
  key: string,
  path: string,
  options: { nullable?: boolean; minimum?: number } = {},
): void {
  const value = object[key];
  if (value === undefined || (options.nullable && value === null)) {
    return;
  }
  requireInteger(object, key, path, options.minimum);
}

function requireBoundedInteger(
  object: JsonObject,
  key: string,
  path: string,
  maximum: number,
): void {
  const value = requireInteger(object, key, path, 0);
  if (value > maximum) {
    throw new ApiInputError(`${path}.${key} не может быть больше ${maximum}.`);
  }
}

function optionalBoundedInteger(
  object: JsonObject,
  key: string,
  path: string,
  maximum: number,
  nullable = false,
): void {
  if (object[key] === undefined || (nullable && object[key] === null)) return;
  requireBoundedInteger(object, key, path, maximum);
}

function requireNullableId(object: JsonObject, key: string, path: string): void {
  if (!(key in object)) {
    throw new ApiInputError(`${path}.${key} обязательно.`);
  }
  if (object[key] !== null) requireId(object, key, path);
}

function requireEnum(
  object: JsonObject,
  key: string,
  allowedValues: readonly string[],
  path: string,
): void {
  const value = requireString(object, key, path, 128);
  if (!allowedValues.includes(value)) {
    throw new ApiInputError(`${path}.${key} содержит неподдерживаемое значение.`);
  }
}

function optionalEnum(
  object: JsonObject,
  key: string,
  allowedValues: readonly string[],
  path: string,
): void {
  if (object[key] !== undefined) {
    requireEnum(object, key, allowedValues, path);
  }
}

function validateStringArray(
  object: JsonObject,
  key: string,
  path: string,
  required: boolean,
): void {
  const value = object[key];
  if (value === undefined && !required) {
    return;
  }
  if (!Array.isArray(value) || value.length > MAX_STRING_ARRAY_LENGTH) {
    throw new ApiInputError(`${path}.${key} должен быть допустимым массивом строк.`);
  }
  for (const item of value) {
    if (typeof item !== "string" || item.length > MAX_TEXT_LENGTH) {
      throw new ApiInputError(`${path}.${key} должен содержать только строки.`);
    }
  }
}

function validateActorCommand(
  command: JsonObject,
  path: string,
  allowedKeys: readonly string[],
): string {
  assertAllowedKeys(command, ["type", "actorId", ...allowedKeys], path);
  return requireId(command, "actorId", path);
}

function validateUserInput(input: JsonObject, path: string): void {
  assertAllowedKeys(
    input,
    [
      "id",
      "workspaceMemberId",
      "teamMemberId",
      "workspaceId",
      "teamId",
      "displayName",
      "email",
      "role",
      "jobTitle",
      "avatarColor",
      "capacityMinutesPerDay",
    ],
    path,
  );
  optionalId(input, "id", path);
  optionalId(input, "workspaceMemberId", path);
  optionalId(input, "teamMemberId", path);
  requireId(input, "workspaceId", path);
  optionalId(input, "teamId", path);
  requireString(input, "displayName", path);
  requireString(input, "email", path);
  requireEnum(input, "role", ["ADMIN", "MANAGER", "MEMBER", "VIEWER"], path);
  optionalString(input, "jobTitle", path);
  optionalString(input, "avatarColor", path);
  optionalInteger(input, "capacityMinutesPerDay", path, { minimum: 0 });
}

function validateUpdateUserInput(input: JsonObject, path: string): void {
  assertAllowedKeys(
    input,
    [
      "displayName",
      "email",
      "jobTitle",
      "avatarColor",
      "capacityMinutesPerDay",
    ],
    path,
  );
  optionalString(input, "displayName", path);
  optionalString(input, "email", path);
  optionalString(input, "jobTitle", path, { nullable: true });
  optionalString(input, "avatarColor", path, { nullable: true });
  optionalInteger(input, "capacityMinutesPerDay", path, {
    nullable: true,
    minimum: 0,
  });
}

function validateCreateProjectInput(input: JsonObject, path: string): void {
  assertAllowedKeys(
    input,
    [
      "id",
      "workspaceId",
      "teamId",
      "key",
      "name",
      "ownerId",
      "status",
      "health",
      "typeSchemeId",
      "workflowSchemeId",
      "summary",
      "description",
      "startDate",
      "targetDate",
      "color",
    ],
    path,
  );
  optionalId(input, "id", path);
  requireId(input, "workspaceId", path);
  requireId(input, "teamId", path);
  requireString(input, "key", path);
  requireString(input, "name", path);
  requireId(input, "ownerId", path);
  optionalEnum(input, "status", ["PLANNED", "ACTIVE", "PAUSED", "COMPLETED"], path);
  optionalEnum(input, "health", ["ON_TRACK", "AT_RISK", "OFF_TRACK", "PAUSED", "DONE"], path);
  optionalId(input, "typeSchemeId", path);
  optionalId(input, "workflowSchemeId", path);
  optionalString(input, "summary", path);
  optionalString(input, "description", path);
  optionalString(input, "startDate", path);
  optionalString(input, "targetDate", path);
  optionalString(input, "color", path);
}

function validateUpdateProjectInput(input: JsonObject, path: string): void {
  assertAllowedKeys(
    input,
    [
      "key",
      "name",
      "ownerId",
      "status",
      "health",
      "summary",
      "description",
      "startDate",
      "targetDate",
      "color",
    ],
    path,
  );
  optionalString(input, "key", path);
  optionalString(input, "name", path);
  optionalId(input, "ownerId", path);
  optionalEnum(input, "status", ["PLANNED", "ACTIVE", "PAUSED", "COMPLETED"], path);
  optionalEnum(input, "health", ["ON_TRACK", "AT_RISK", "OFF_TRACK", "PAUSED", "DONE"], path);
  for (const key of ["summary", "description", "startDate", "targetDate", "color"] as const) {
    optionalString(input, key, path, { nullable: true });
  }
}

function validateCreateStageInput(input: JsonObject, path: string): void {
  assertAllowedKeys(
    input,
    ["id", "projectId", "title", "startDate", "endDate", "description", "sequence"],
    path,
  );
  optionalId(input, "id", path);
  requireId(input, "projectId", path);
  requireString(input, "title", path);
  requireString(input, "startDate", path);
  requireString(input, "endDate", path);
  optionalString(input, "description", path);
  optionalInteger(input, "sequence", path, { minimum: 1 });
}

function validateUpdateStageInput(input: JsonObject, path: string): void {
  assertAllowedKeys(input, ["title", "startDate", "endDate", "description"], path);
  optionalString(input, "title", path);
  optionalString(input, "startDate", path);
  optionalString(input, "endDate", path);
  optionalString(input, "description", path, { nullable: true });
}

function validateCreateWorkItemInput(input: JsonObject, path: string): void {
  assertAllowedKeys(
    input,
    [
      "id",
      "projectId",
      "title",
      "typeId",
      "statusId",
      "reporterId",
      "priority",
      "planningBucket",
      "description",
      "assigneeId",
      "startDate",
      "dueDate",
      "originalEstimateMinutes",
      "remainingEstimateMinutes",
      "labels",
      "parentId",
      "directStageId",
    ],
    path,
  );
  optionalId(input, "id", path);
  requireId(input, "projectId", path);
  requireString(input, "title", path);
  for (const key of ["typeId", "statusId", "reporterId", "assigneeId", "parentId", "directStageId"] as const) {
    optionalId(input, key, path);
  }
  optionalEnum(input, "priority", ["NO_PRIORITY", "LOW", "MEDIUM", "HIGH", "URGENT"], path);
  optionalEnum(input, "planningBucket", ["BACKLOG", "ACTIVE"], path);
  optionalString(input, "description", path);
  optionalString(input, "startDate", path);
  optionalString(input, "dueDate", path);
  optionalInteger(input, "originalEstimateMinutes", path, { minimum: 0 });
  optionalInteger(input, "remainingEstimateMinutes", path, { minimum: 0 });
  validateStringArray(input, "labels", path, false);
}

function validateUpdateWorkItemInput(input: JsonObject, path: string): void {
  assertAllowedKeys(
    input,
    [
      "title",
      "typeId",
      "description",
      "assigneeId",
      "priority",
      "startDate",
      "dueDate",
      "originalEstimateMinutes",
      "remainingEstimateMinutes",
      "labels",
      "parentId",
      "directStageId",
    ],
    path,
  );
  optionalString(input, "title", path);
  optionalId(input, "typeId", path);
  optionalString(input, "description", path, { nullable: true });
  optionalId(input, "assigneeId", path, true);
  optionalEnum(input, "priority", ["NO_PRIORITY", "LOW", "MEDIUM", "HIGH", "URGENT"], path);
  optionalString(input, "startDate", path, { nullable: true });
  optionalString(input, "dueDate", path, { nullable: true });
  optionalInteger(input, "originalEstimateMinutes", path, { nullable: true, minimum: 0 });
  optionalInteger(input, "remainingEstimateMinutes", path, { nullable: true, minimum: 0 });
  validateStringArray(input, "labels", path, false);
  optionalId(input, "parentId", path, true);
  optionalId(input, "directStageId", path, true);
}

function validateBulkUpdateWorkItemsInput(input: JsonObject, path: string): void {
  const allowedKeys = [
    "statusId",
    "assigneeId",
    "priority",
    "planningBucket",
    "stageId",
  ] as const;
  assertAllowedKeys(input, allowedKeys, path);
  if (!allowedKeys.some((key) => key in input)) {
    throw new ApiInputError(`${path} должен содержать хотя бы одно изменяемое поле.`);
  }
  optionalId(input, "statusId", path);
  optionalId(input, "assigneeId", path, true);
  optionalEnum(
    input,
    "priority",
    ["NO_PRIORITY", "LOW", "MEDIUM", "HIGH", "URGENT"],
    path,
  );
  optionalEnum(input, "planningBucket", ["BACKLOG", "ACTIVE"], path);
  optionalId(input, "stageId", path, true);
}

function validateSavedViewLocation(value: unknown, path: string): void {
  const location = requireObject(value, path);
  requireEnum(location, "type", ["WORKSPACE", "PROJECT"], path);
  if (location.type === "PROJECT") {
    assertAllowedKeys(location, ["type", "projectId"], path);
    requireId(location, "projectId", path);
  } else {
    assertAllowedKeys(location, ["type"], path);
  }
}

function isIsoDateString(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  return (
    new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])))
      .toISOString()
      .slice(0, 10) === value
  );
}

function validateIsoDateField(
  input: JsonObject,
  key: string,
  path: string,
  required: boolean,
): void {
  const value = input[key];
  if (value === undefined && !required) return;
  if (typeof value !== "string" || !isIsoDateString(value)) {
    throw new ApiInputError(`${path}.${key} должен содержать дату YYYY-MM-DD.`);
  }
}

function validateResourceBookingDateRange(
  input: JsonObject,
  path: string,
): void {
  if (typeof input.startDate !== "string" || typeof input.endDate !== "string") {
    return;
  }
  const spanDays = getInclusiveIsoDateSpanDays(input.startDate, input.endDate);
  if (spanDays === undefined) {
    throw new ApiInputError(
      `${path}.startDate не может быть позже ${path}.endDate.`,
    );
  }
  if (spanDays > MAX_RESOURCE_BOOKING_SPAN_DAYS) {
    throw new ApiInputError(
      `${path} не может охватывать более ${MAX_RESOURCE_BOOKING_SPAN_DAYS} календарных дней.`,
    );
  }
  if (!hasWorkingDayInDateRange(input.startDate, input.endDate)) {
    throw new ApiInputError(
      `${path} должно включать хотя бы один рабочий день.`,
    );
  }
}

function validateCreateClientCompanyInput(
  input: JsonObject,
  path: string,
): void {
  assertAllowedKeys(input, ["id", "workspaceId", "name"], path);
  optionalId(input, "id", path);
  requireId(input, "workspaceId", path);
  requireString(input, "name", path, MAX_CLIENT_COMPANY_NAME_LENGTH);
}

function validateUpdateClientCompanyInput(
  input: JsonObject,
  path: string,
): void {
  assertAllowedKeys(input, ["name"], path);
  requireString(input, "name", path, MAX_CLIENT_COMPANY_NAME_LENGTH);
}

function validateUpsertProjectBudgetInput(
  input: JsonObject,
  path: string,
): void {
  assertAllowedKeys(
    input,
    ["id", "projectId", "clientCompanyId", "currencyCode", "budgetMinor"],
    path,
  );
  optionalId(input, "id", path);
  requireId(input, "projectId", path);
  optionalId(input, "clientCompanyId", path, true);
  requireEnum(input, "currencyCode", CURRENCY_CODES, path);
  requireBoundedInteger(input, "budgetMinor", path, MAX_MONEY_MINOR_UNITS);
}

function validateCreateBudgetServiceInput(
  input: JsonObject,
  path: string,
): void {
  assertAllowedKeys(
    input,
    [
      "id",
      "projectBudgetId",
      "name",
      "billingModel",
      "budgetMinor",
      "billableRateMinorPerHour",
      "costRateMinorPerHour",
    ],
    path,
  );
  optionalId(input, "id", path);
  requireId(input, "projectBudgetId", path);
  requireString(input, "name", path, MAX_BUDGET_SERVICE_NAME_LENGTH);
  requireEnum(input, "billingModel", BILLING_MODELS, path);
  optionalBoundedInteger(input, "budgetMinor", path, MAX_MONEY_MINOR_UNITS);
  optionalBoundedInteger(
    input,
    "billableRateMinorPerHour",
    path,
    MAX_RATE_MINOR_PER_HOUR,
  );
  requireBoundedInteger(
    input,
    "costRateMinorPerHour",
    path,
    MAX_RATE_MINOR_PER_HOUR,
  );
}

function validateUpdateBudgetServiceInput(
  input: JsonObject,
  path: string,
): void {
  assertAllowedKeys(
    input,
    [
      "name",
      "billingModel",
      "budgetMinor",
      "billableRateMinorPerHour",
      "costRateMinorPerHour",
    ],
    path,
  );
  if (Object.keys(input).length === 0) {
    throw new ApiInputError(`${path} должен содержать хотя бы одно изменение.`);
  }
  optionalString(input, "name", path, {
    maxLength: MAX_BUDGET_SERVICE_NAME_LENGTH,
  });
  optionalEnum(input, "billingModel", BILLING_MODELS, path);
  optionalBoundedInteger(
    input,
    "budgetMinor",
    path,
    MAX_MONEY_MINOR_UNITS,
    true,
  );
  optionalBoundedInteger(
    input,
    "billableRateMinorPerHour",
    path,
    MAX_RATE_MINOR_PER_HOUR,
    true,
  );
  optionalBoundedInteger(
    input,
    "costRateMinorPerHour",
    path,
    MAX_RATE_MINOR_PER_HOUR,
  );
}

function validateCreateResourceBookingInput(
  input: JsonObject,
  path: string,
): void {
  assertAllowedKeys(
    input,
    [
      "id",
      "workspaceId",
      "projectId",
      "userId",
      "workItemId",
      "budgetServiceId",
      "title",
      "startDate",
      "endDate",
      "totalMinutes",
      "status",
      "notes",
    ],
    path,
  );
  optionalId(input, "id", path);
  requireId(input, "workspaceId", path);
  requireId(input, "projectId", path);
  requireId(input, "userId", path);
  optionalId(input, "workItemId", path);
  optionalId(input, "budgetServiceId", path);
  optionalString(input, "title", path, { maxLength: MAX_RESOURCE_TITLE_LENGTH });
  if (
    input.workItemId === undefined &&
    (typeof input.title !== "string" || !input.title.trim())
  ) {
    throw new ApiInputError(`${path}.title обязателен для бронирования без задачи.`);
  }
  validateIsoDateField(input, "startDate", path, true);
  validateIsoDateField(input, "endDate", path, true);
  validateResourceBookingDateRange(input, path);
  requireInteger(input, "totalMinutes", path, 1);
  optionalEnum(input, "status", RESOURCE_BOOKING_STATUSES, path);
  optionalString(input, "notes", path, { maxLength: MAX_RESOURCE_NOTES_LENGTH });
}

function validateUpdateResourceBookingInput(
  input: JsonObject,
  path: string,
): void {
  assertAllowedKeys(
    input,
    [
      "projectId",
      "userId",
      "workItemId",
      "budgetServiceId",
      "title",
      "startDate",
      "endDate",
      "totalMinutes",
      "status",
      "notes",
    ],
    path,
  );
  if (Object.keys(input).length === 0) {
    throw new ApiInputError(`${path} должен содержать хотя бы одно изменение.`);
  }
  optionalId(input, "projectId", path);
  optionalId(input, "userId", path);
  optionalId(input, "workItemId", path, true);
  optionalId(input, "budgetServiceId", path, true);
  optionalString(input, "title", path, {
    nullable: true,
    maxLength: MAX_RESOURCE_TITLE_LENGTH,
  });
  validateIsoDateField(input, "startDate", path, false);
  validateIsoDateField(input, "endDate", path, false);
  validateResourceBookingDateRange(input, path);
  optionalInteger(input, "totalMinutes", path, { minimum: 1 });
  optionalEnum(input, "status", RESOURCE_BOOKING_STATUSES, path);
  optionalString(input, "notes", path, {
    nullable: true,
    maxLength: MAX_RESOURCE_NOTES_LENGTH,
  });
}

function validateCreateResourceAbsenceInput(
  input: JsonObject,
  path: string,
): void {
  assertAllowedKeys(
    input,
    [
      "id",
      "workspaceId",
      "userId",
      "kind",
      "startDate",
      "endDate",
      "unavailableMinutesPerDay",
      "notes",
    ],
    path,
  );
  optionalId(input, "id", path);
  requireId(input, "workspaceId", path);
  requireId(input, "userId", path);
  requireEnum(input, "kind", RESOURCE_ABSENCE_KINDS, path);
  validateIsoDateField(input, "startDate", path, true);
  validateIsoDateField(input, "endDate", path, true);
  optionalInteger(input, "unavailableMinutesPerDay", path, { minimum: 1 });
  if (
    typeof input.unavailableMinutesPerDay === "number" &&
    input.unavailableMinutesPerDay > MAX_CAPACITY_MINUTES_PER_DAY
  ) {
    throw new ApiInputError(
      `${path}.unavailableMinutesPerDay не может превышать ${MAX_CAPACITY_MINUTES_PER_DAY}.`,
    );
  }
  optionalString(input, "notes", path, { maxLength: MAX_RESOURCE_NOTES_LENGTH });
}

function validateUpdateResourceAbsenceInput(
  input: JsonObject,
  path: string,
): void {
  assertAllowedKeys(
    input,
    [
      "userId",
      "kind",
      "startDate",
      "endDate",
      "unavailableMinutesPerDay",
      "notes",
    ],
    path,
  );
  if (Object.keys(input).length === 0) {
    throw new ApiInputError(`${path} должен содержать хотя бы одно изменение.`);
  }
  optionalId(input, "userId", path);
  optionalEnum(input, "kind", RESOURCE_ABSENCE_KINDS, path);
  validateIsoDateField(input, "startDate", path, false);
  validateIsoDateField(input, "endDate", path, false);
  optionalInteger(input, "unavailableMinutesPerDay", path, {
    nullable: true,
    minimum: 1,
  });
  if (
    typeof input.unavailableMinutesPerDay === "number" &&
    input.unavailableMinutesPerDay > MAX_CAPACITY_MINUTES_PER_DAY
  ) {
    throw new ApiInputError(
      `${path}.unavailableMinutesPerDay не может превышать ${MAX_CAPACITY_MINUTES_PER_DAY}.`,
    );
  }
  optionalString(input, "notes", path, {
    nullable: true,
    maxLength: MAX_RESOURCE_NOTES_LENGTH,
  });
}

function validateSavedViewQuery(value: unknown, path: string): void {
  const query = requireObject(value, path);
  assertAllowedKeys(query, ["match", "conditions"], path);
  requireEnum(query, "match", ["ALL", "ANY"], path);
  if (
    !Array.isArray(query.conditions) ||
    query.conditions.length > MAX_SAVED_VIEW_CONDITIONS
  ) {
    throw new ApiInputError(`${path}.conditions должен быть массивом не более чем из 20 условий.`);
  }
  query.conditions.forEach((value, index) => {
    const conditionPath = `${path}.conditions[${index}]`;
    const condition = requireObject(value, conditionPath);
    assertAllowedKeys(condition, ["field", "operator", "value"], conditionPath);
    requireEnum(
      condition,
      "field",
      [
        "TYPE",
        "STATUS",
        "ASSIGNEE",
        "PRIORITY",
        "PLANNING_BUCKET",
        "PROJECT",
        "STAGE",
        "LABEL",
        "DUE_DATE",
      ],
      conditionPath,
    );
    requireEnum(
      condition,
      "operator",
      [
        "IS",
        "IS_NOT",
        "IN",
        "NOT_IN",
        "CONTAINS",
        "IS_EMPTY",
        "IS_NOT_EMPTY",
        "BEFORE",
        "AFTER",
        "ON_OR_BEFORE",
        "ON_OR_AFTER",
      ],
      conditionPath,
    );
    const field = condition.field as string;
    const operator = condition.operator as string;
    if (!SAVED_VIEW_ALLOWED_OPERATORS[field]?.has(operator)) {
      throw new ApiInputError(`${conditionPath}.operator неприменим к выбранному полю.`);
    }
    const expectsNoValue =
      condition.operator === "IS_EMPTY" || condition.operator === "IS_NOT_EMPTY";
    const expectsArray = condition.operator === "IN" || condition.operator === "NOT_IN";
    if (expectsNoValue) {
      if (condition.value !== undefined) {
        throw new ApiInputError(`${conditionPath}.value не поддерживается выбранным оператором.`);
      }
    } else if (expectsArray) {
      if (
        !Array.isArray(condition.value) ||
        condition.value.length === 0 ||
        condition.value.length > MAX_SAVED_VIEW_FILTER_VALUES ||
        condition.value.some(
          (entry) =>
            typeof entry !== "string" ||
            entry.length === 0 ||
            entry.length > MAX_SAVED_VIEW_FILTER_VALUE_LENGTH,
        )
      ) {
        throw new ApiInputError(`${conditionPath}.value должен быть непустым массивом строк.`);
      }
    } else if (
      typeof condition.value !== "string" ||
      condition.value.length === 0 ||
      condition.value.length > MAX_SAVED_VIEW_FILTER_VALUE_LENGTH
    ) {
      throw new ApiInputError(`${conditionPath}.value должен быть непустой строкой.`);
    }
    const values = Array.isArray(condition.value)
      ? (condition.value as string[])
      : condition.value === undefined
        ? []
        : [condition.value as string];
    if (new Set(values).size !== values.length) {
      throw new ApiInputError(`${conditionPath}.value содержит повторы.`);
    }
    if (
      values.some(
        (entry) =>
          entry !== entry.trim() ||
          ((entry === "CURRENT_USER" || entry === "UNASSIGNED") &&
            field !== "ASSIGNEE") ||
          (field === "PRIORITY" &&
            !["NO_PRIORITY", "LOW", "MEDIUM", "HIGH", "URGENT"].includes(entry)) ||
          (field === "PLANNING_BUCKET" && !["BACKLOG", "ACTIVE"].includes(entry)) ||
          (field === "DUE_DATE" && !isIsoDateString(entry)),
      )
    ) {
      throw new ApiInputError(`${conditionPath}.value не соответствует выбранному полю.`);
    }
  });
}

function validateSavedViewSort(value: unknown, path: string): void {
  if (!Array.isArray(value) || value.length > MAX_SAVED_VIEW_SORT_FIELDS) {
    throw new ApiInputError(`${path} должен быть массивом не более чем из 3 сортировок.`);
  }
  const fields = new Set<string>();
  value.forEach((entry, index) => {
    const sortPath = `${path}[${index}]`;
    const sort = requireObject(entry, sortPath);
    assertAllowedKeys(sort, ["field", "direction"], sortPath);
    requireEnum(
      sort,
      "field",
      [
        "UPDATED_AT",
        "CREATED_AT",
        "DUE_DATE",
        "PRIORITY",
        "STATUS",
        "TITLE",
        "PROJECT",
        "ASSIGNEE",
      ],
      sortPath,
    );
    requireEnum(sort, "direction", ["ASC", "DESC"], sortPath);
    if (fields.has(sort.field as string)) {
      throw new ApiInputError(`${sortPath}.field повторяется.`);
    }
    fields.add(sort.field as string);
  });
}

function validateCreateSavedViewInput(input: JsonObject, path: string): void {
  assertAllowedKeys(
    input,
    ["id", "workspaceId", "name", "visibility", "location", "query", "sort"],
    path,
  );
  optionalId(input, "id", path);
  requireId(input, "workspaceId", path);
  requireString(input, "name", path, 120);
  requireEnum(input, "visibility", ["PERSONAL", "SHARED"], path);
  validateSavedViewLocation(input.location, `${path}.location`);
  validateSavedViewQuery(input.query, `${path}.query`);
  validateSavedViewSort(input.sort, `${path}.sort`);
  if (
    !isSavedViewConfigurationWithinLimit(
      input.query as unknown as SavedWorkItemViewQuery,
      input.sort as unknown as SavedWorkItemViewSort[],
    )
  ) {
    throw new ApiInputError(`${path} превышает допустимый размер представления.`);
  }
}

function validateUpdateSavedViewInput(input: JsonObject, path: string): void {
  const allowedKeys = ["name", "visibility", "location", "query", "sort"] as const;
  assertAllowedKeys(input, allowedKeys, path);
  if (!allowedKeys.some((key) => key in input)) {
    throw new ApiInputError(`${path} должен содержать хотя бы одно изменяемое поле.`);
  }
  if (input.name !== undefined) requireString(input, "name", path, 120);
  optionalEnum(input, "visibility", ["PERSONAL", "SHARED"], path);
  if (input.location !== undefined) {
    validateSavedViewLocation(input.location, `${path}.location`);
  }
  if (input.query !== undefined) validateSavedViewQuery(input.query, `${path}.query`);
  if (input.sort !== undefined) validateSavedViewSort(input.sort, `${path}.sort`);
  if (
    input.query !== undefined &&
    !isSavedViewConfigurationWithinLimit(
      input.query as unknown as SavedWorkItemViewQuery,
      (input.sort ?? []) as unknown as SavedWorkItemViewSort[],
    )
  ) {
    throw new ApiInputError(`${path} превышает допустимый размер представления.`);
  }
}

function validateMoveWorkItemInput(input: JsonObject, path: string): void {
  assertAllowedKeys(
    input,
    ["projectId", "typeId", "statusId", "parentId", "directStageId"],
    path,
  );
  requireId(input, "projectId", path);
  requireId(input, "typeId", path);
  requireId(input, "statusId", path);
  optionalId(input, "parentId", path);
  optionalId(input, "directStageId", path);
}

function validateCommentMentions(
  object: JsonObject,
  key: string,
  path: string,
): void {
  const value = object[key];
  if (value === undefined) return;
  if (!Array.isArray(value) || value.length > 50) {
    throw new ApiInputError(
      `${path}.${key} должен быть массивом не более чем из 50 упоминаний.`,
    );
  }
  value.forEach((entry, index) => {
    const mentionPath = `${path}.${key}[${index}]`;
    const mention = requireObject(entry, mentionPath);
    assertAllowedKeys(mention, ["userId", "start", "end"], mentionPath);
    requireId(mention, "userId", mentionPath);
    requireInteger(mention, "start", mentionPath, 0);
    requireInteger(mention, "end", mentionPath, 1);
  });
}

function validateLogWorkInput(input: JsonObject, path: string): void {
  assertAllowedKeys(
    input,
    [
      "id",
      "workDate",
      "durationMinutes",
      "description",
      "remainingEstimateMode",
      "remainingEstimateMinutes",
    ],
    path,
  );
  optionalId(input, "id", path);
  requireString(input, "workDate", path);
  requireInteger(input, "durationMinutes", path, 1);
  optionalString(input, "description", path);
  requireEnum(input, "remainingEstimateMode", ["AUTO", "KEEP", "SET"], path);
  optionalInteger(input, "remainingEstimateMinutes", path, { minimum: 0 });
}

function validateUpdateWorklogInput(input: JsonObject, path: string): void {
  assertAllowedKeys(
    input,
    [
      "workDate",
      "durationMinutes",
      "description",
      "remainingEstimateMode",
      "remainingEstimateMinutes",
    ],
    path,
  );
  optionalString(input, "workDate", path);
  optionalInteger(input, "durationMinutes", path, { minimum: 1 });
  optionalString(input, "description", path, { nullable: true });
  optionalEnum(input, "remainingEstimateMode", ["AUTO", "KEEP", "SET"], path);
  optionalInteger(input, "remainingEstimateMinutes", path, { minimum: 0 });
}

function validateUniqueIdArray(
  object: JsonObject,
  key: string,
  path: string,
  minimum: number,
  maximum: number,
): void {
  const value = object[key];
  if (
    !Array.isArray(value) ||
    value.length < minimum ||
    value.length > maximum ||
    value.some(
      (entry) =>
        typeof entry !== "string" ||
        entry.trim().length === 0 ||
        entry.length > MAX_ID_LENGTH,
    ) ||
    new Set(value).size !== value.length
  ) {
    throw new ApiInputError(
      `${path}.${key} must contain ${minimum}-${maximum} unique bounded ids.`,
    );
  }
}

function validateCreateWorkItemChecklistInput(
  input: JsonObject,
  path: string,
): void {
  assertAllowedKeys(input, ["id", "workItemId", "title"], path);
  optionalId(input, "id", path);
  requireId(input, "workItemId", path);
  requireString(input, "title", path, MAX_WORK_ITEM_CHECKLIST_TITLE_LENGTH);
}

function validateUpdateWorkItemChecklistInput(
  input: JsonObject,
  path: string,
): void {
  assertAllowedKeys(input, ["title"], path);
  requireString(input, "title", path, MAX_WORK_ITEM_CHECKLIST_TITLE_LENGTH);
}

function validateCreateWorkItemChecklistItemInput(
  input: JsonObject,
  path: string,
): void {
  assertAllowedKeys(input, ["id", "checklistId", "text"], path);
  optionalId(input, "id", path);
  requireId(input, "checklistId", path);
  requireString(input, "text", path, MAX_WORK_ITEM_CHECKLIST_ITEM_TEXT_LENGTH);
}

function validateUpdateWorkItemChecklistItemInput(
  input: JsonObject,
  path: string,
): void {
  assertAllowedKeys(input, ["text", "completed"], path);
  if (!("text" in input) && !("completed" in input)) {
    throw new ApiInputError(`${path} must include text or completed.`);
  }
  if ("text" in input) {
    requireString(input, "text", path, MAX_WORK_ITEM_CHECKLIST_ITEM_TEXT_LENGTH);
  }
  if ("completed" in input) requireBoolean(input, "completed", path);
}

function validateCreateWorkItemApprovalInput(
  input: JsonObject,
  path: string,
): void {
  assertAllowedKeys(input, ["id", "workItemId", "approverIds"], path);
  optionalId(input, "id", path);
  requireId(input, "workItemId", path);
  validateUniqueIdArray(input, "approverIds", path, 1, MAX_WORK_ITEM_APPROVERS);
}

function validateRespondWorkItemApprovalInput(
  input: JsonObject,
  path: string,
): void {
  assertAllowedKeys(input, ["decision", "comment"], path);
  requireEnum(input, "decision", ["APPROVED", "REJECTED"], path);
  optionalString(input, "comment", path, {
    maxLength: MAX_APPROVAL_RESPONSE_COMMENT_LENGTH,
  });
}

function validateProjectDecisionInput(
  input: JsonObject,
  path: string,
  includeProjectId: boolean,
): void {
  assertAllowedKeys(
    input,
    [
      "id",
      ...(includeProjectId ? ["projectId"] : []),
      "title",
      "description",
      "linkedWorkItemId",
      "approvalRequestId",
    ],
    path,
  );
  optionalId(input, "id", path);
  if (includeProjectId) requireId(input, "projectId", path);
  requireString(input, "title", path, MAX_PROJECT_DECISION_TITLE_LENGTH);
  optionalString(input, "description", path, {
    maxLength: MAX_PROJECT_DECISION_DESCRIPTION_LENGTH,
  });
  optionalId(input, "linkedWorkItemId", path);
  optionalId(input, "approvalRequestId", path);
}

function validateCommand(value: unknown, index: number): { command: DomainCommand; actorId: string } {
  const path = `commands[${index}]`;
  const command = requireObject(value, path);
  const type = requireString(command, "type", path, 64);

  if (type === "SET_CURRENT_USER") {
    throw new ApiInputError("SET_CURRENT_USER является локальной настройкой клиента и не принимается API.");
  }
  if (!COMMAND_TYPES.includes(type as RemoteCommandType)) {
    throw new ApiInputError(`${path}.type содержит неизвестную команду.`);
  }

  let actorId: string;
  switch (type as RemoteCommandType) {
    case "ADD_WORKSPACE_USER": {
      actorId = validateActorCommand(command, path, ["input"]);
      validateUserInput(requireObject(command.input, `${path}.input`), `${path}.input`);
      break;
    }
    case "UPDATE_USER": {
      actorId = validateActorCommand(command, path, ["workspaceId", "userId", "input"]);
      requireId(command, "workspaceId", path);
      requireId(command, "userId", path);
      validateUpdateUserInput(requireObject(command.input, `${path}.input`), `${path}.input`);
      break;
    }
    case "SET_USER_ROLE": {
      actorId = validateActorCommand(command, path, ["workspaceId", "userId", "role"]);
      requireId(command, "workspaceId", path);
      requireId(command, "userId", path);
      requireEnum(command, "role", ["ADMIN", "MANAGER", "MEMBER", "VIEWER"], path);
      break;
    }
    case "SET_USER_STATUS": {
      actorId = validateActorCommand(command, path, ["workspaceId", "userId", "status"]);
      requireId(command, "workspaceId", path);
      requireId(command, "userId", path);
      requireEnum(command, "status", ["ACTIVE", "INACTIVE"], path);
      break;
    }
    case "CREATE_PROJECT": {
      actorId = validateActorCommand(command, path, ["input"]);
      validateCreateProjectInput(requireObject(command.input, `${path}.input`), `${path}.input`);
      break;
    }
    case "UPDATE_PROJECT": {
      actorId = validateActorCommand(command, path, ["projectId", "input"]);
      requireId(command, "projectId", path);
      validateUpdateProjectInput(requireObject(command.input, `${path}.input`), `${path}.input`);
      break;
    }
    case "ARCHIVE_PROJECT": {
      actorId = validateActorCommand(command, path, ["projectId"]);
      requireId(command, "projectId", path);
      break;
    }
    case "CREATE_CLIENT_COMPANY": {
      actorId = validateActorCommand(command, path, ["input"]);
      validateCreateClientCompanyInput(
        requireObject(command.input, `${path}.input`),
        `${path}.input`,
      );
      break;
    }
    case "UPDATE_CLIENT_COMPANY": {
      actorId = validateActorCommand(command, path, [
        "clientCompanyId",
        "input",
      ]);
      requireId(command, "clientCompanyId", path);
      validateUpdateClientCompanyInput(
        requireObject(command.input, `${path}.input`),
        `${path}.input`,
      );
      break;
    }
    case "ARCHIVE_CLIENT_COMPANY": {
      actorId = validateActorCommand(command, path, ["clientCompanyId"]);
      requireId(command, "clientCompanyId", path);
      break;
    }
    case "UPSERT_PROJECT_BUDGET": {
      actorId = validateActorCommand(command, path, ["input"]);
      validateUpsertProjectBudgetInput(
        requireObject(command.input, `${path}.input`),
        `${path}.input`,
      );
      break;
    }
    case "CREATE_BUDGET_SERVICE": {
      actorId = validateActorCommand(command, path, ["input"]);
      validateCreateBudgetServiceInput(
        requireObject(command.input, `${path}.input`),
        `${path}.input`,
      );
      break;
    }
    case "UPDATE_BUDGET_SERVICE": {
      actorId = validateActorCommand(command, path, [
        "budgetServiceId",
        "input",
      ]);
      requireId(command, "budgetServiceId", path);
      validateUpdateBudgetServiceInput(
        requireObject(command.input, `${path}.input`),
        `${path}.input`,
      );
      break;
    }
    case "ARCHIVE_BUDGET_SERVICE": {
      actorId = validateActorCommand(command, path, ["budgetServiceId"]);
      requireId(command, "budgetServiceId", path);
      break;
    }
    case "ASSIGN_WORK_ITEM_BUDGET_SERVICE": {
      actorId = validateActorCommand(command, path, [
        "workItemId",
        "budgetServiceId",
      ]);
      requireId(command, "workItemId", path);
      requireNullableId(command, "budgetServiceId", path);
      break;
    }
    case "ASSIGN_RESOURCE_BOOKING_BUDGET_SERVICE": {
      actorId = validateActorCommand(command, path, [
        "bookingId",
        "budgetServiceId",
      ]);
      requireId(command, "bookingId", path);
      requireNullableId(command, "budgetServiceId", path);
      break;
    }
    case "CREATE_STAGE": {
      actorId = validateActorCommand(command, path, ["input"]);
      validateCreateStageInput(requireObject(command.input, `${path}.input`), `${path}.input`);
      break;
    }
    case "UPDATE_STAGE": {
      actorId = validateActorCommand(command, path, ["stageId", "input"]);
      requireId(command, "stageId", path);
      validateUpdateStageInput(requireObject(command.input, `${path}.input`), `${path}.input`);
      break;
    }
    case "REORDER_STAGES": {
      actorId = validateActorCommand(command, path, ["projectId", "orderedStageIds"]);
      requireId(command, "projectId", path);
      validateStringArray(command, "orderedStageIds", path, true);
      break;
    }
    case "DELETE_STAGE": {
      actorId = validateActorCommand(command, path, ["stageId"]);
      requireId(command, "stageId", path);
      break;
    }
    case "CREATE_WORK_ITEM": {
      actorId = validateActorCommand(command, path, ["input"]);
      validateCreateWorkItemInput(requireObject(command.input, `${path}.input`), `${path}.input`);
      break;
    }
    case "UPDATE_WORK_ITEM": {
      actorId = validateActorCommand(command, path, ["workItemId", "input"]);
      requireId(command, "workItemId", path);
      validateUpdateWorkItemInput(requireObject(command.input, `${path}.input`), `${path}.input`);
      break;
    }
    case "BULK_UPDATE_WORK_ITEMS": {
      actorId = validateActorCommand(command, path, ["workItemIds", "input"]);
      if (
        !Array.isArray(command.workItemIds) ||
        command.workItemIds.length === 0 ||
        command.workItemIds.length > 100 ||
        command.workItemIds.some(
          (entry) => typeof entry !== "string" || entry.trim().length === 0 || entry.length > MAX_ID_LENGTH,
        ) ||
        new Set(command.workItemIds).size !== command.workItemIds.length
      ) {
        throw new ApiInputError(`${path}.workItemIds должен содержать от 1 до 100 уникальных id.`);
      }
      validateBulkUpdateWorkItemsInput(
        requireObject(command.input, `${path}.input`),
        `${path}.input`,
      );
      break;
    }
    case "MOVE_WORK_ITEM": {
      actorId = validateActorCommand(command, path, ["workItemId", "input"]);
      requireId(command, "workItemId", path);
      validateMoveWorkItemInput(
        requireObject(command.input, `${path}.input`),
        `${path}.input`,
      );
      break;
    }
    case "ARCHIVE_WORK_ITEM": {
      actorId = validateActorCommand(command, path, ["workItemId"]);
      requireId(command, "workItemId", path);
      break;
    }
    case "TRANSITION_WORK_ITEM": {
      actorId = validateActorCommand(command, path, ["workItemId", "transitionId"]);
      requireId(command, "workItemId", path);
      requireId(command, "transitionId", path);
      break;
    }
    case "SET_PLANNING_BUCKET": {
      actorId = validateActorCommand(command, path, ["workItemId", "planningBucket"]);
      requireId(command, "workItemId", path);
      requireEnum(command, "planningBucket", ["BACKLOG", "ACTIVE"], path);
      break;
    }
    case "ADD_COMMENT": {
      actorId = validateActorCommand(command, path, [
        "workItemId",
        "body",
        "commentId",
        "parentCommentId",
        "mentions",
      ]);
      requireId(command, "workItemId", path);
      requireString(command, "body", path);
      optionalId(command, "commentId", path);
      optionalId(command, "parentCommentId", path);
      validateCommentMentions(command, "mentions", path);
      break;
    }
    case "LOG_WORK": {
      actorId = validateActorCommand(command, path, ["workItemId", "input"]);
      requireId(command, "workItemId", path);
      validateLogWorkInput(requireObject(command.input, `${path}.input`), `${path}.input`);
      break;
    }
    case "UPDATE_WORKLOG": {
      actorId = validateActorCommand(command, path, ["worklogId", "input"]);
      requireId(command, "worklogId", path);
      validateUpdateWorklogInput(requireObject(command.input, `${path}.input`), `${path}.input`);
      break;
    }
    case "DELETE_WORKLOG": {
      actorId = validateActorCommand(command, path, ["worklogId"]);
      requireId(command, "worklogId", path);
      break;
    }
    case "START_TIMER": {
      actorId = validateActorCommand(command, path, ["workItemId"]);
      requireId(command, "workItemId", path);
      break;
    }
    case "STOP_TIMER": {
      actorId = validateActorCommand(command, path, ["description"]);
      optionalString(command, "description", path);
      break;
    }
    case "DISCARD_TIMER": {
      actorId = validateActorCommand(command, path, []);
      break;
    }
    case "SCHEDULE_WORK_ITEM": {
      actorId = validateActorCommand(command, path, ["workItemId", "assigneeId", "startDate", "dueDate"]);
      requireId(command, "workItemId", path);
      requireId(command, "assigneeId", path);
      requireString(command, "startDate", path);
      requireString(command, "dueDate", path);
      break;
    }
    case "WATCH_WORK_ITEM":
    case "UNWATCH_WORK_ITEM": {
      actorId = validateActorCommand(command, path, ["workItemId"]);
      requireId(command, "workItemId", path);
      break;
    }
    case "SET_NOTIFICATION_READ": {
      actorId = validateActorCommand(command, path, ["notificationId", "read"]);
      requireId(command, "notificationId", path);
      requireBoolean(command, "read", path);
      break;
    }
    case "MARK_ALL_NOTIFICATIONS_READ": {
      actorId = validateActorCommand(command, path, []);
      break;
    }
    case "CREATE_SAVED_VIEW": {
      actorId = validateActorCommand(command, path, ["input"]);
      validateCreateSavedViewInput(
        requireObject(command.input, `${path}.input`),
        `${path}.input`,
      );
      break;
    }
    case "UPDATE_SAVED_VIEW": {
      actorId = validateActorCommand(command, path, ["viewId", "input"]);
      requireId(command, "viewId", path);
      validateUpdateSavedViewInput(
        requireObject(command.input, `${path}.input`),
        `${path}.input`,
      );
      break;
    }
    case "DELETE_SAVED_VIEW": {
      actorId = validateActorCommand(command, path, ["viewId"]);
      requireId(command, "viewId", path);
      break;
    }
    case "SET_SAVED_VIEW_FAVORITE": {
      actorId = validateActorCommand(command, path, ["viewId", "favorite"]);
      requireId(command, "viewId", path);
      requireBoolean(command, "favorite", path);
      break;
    }
    case "CREATE_RESOURCE_BOOKING": {
      actorId = validateActorCommand(command, path, ["input"]);
      validateCreateResourceBookingInput(
        requireObject(command.input, `${path}.input`),
        `${path}.input`,
      );
      break;
    }
    case "UPDATE_RESOURCE_BOOKING": {
      actorId = validateActorCommand(command, path, ["bookingId", "input"]);
      requireId(command, "bookingId", path);
      validateUpdateResourceBookingInput(
        requireObject(command.input, `${path}.input`),
        `${path}.input`,
      );
      break;
    }
    case "DELETE_RESOURCE_BOOKING": {
      actorId = validateActorCommand(command, path, ["bookingId"]);
      requireId(command, "bookingId", path);
      break;
    }
    case "CREATE_RESOURCE_ABSENCE": {
      actorId = validateActorCommand(command, path, ["input"]);
      validateCreateResourceAbsenceInput(
        requireObject(command.input, `${path}.input`),
        `${path}.input`,
      );
      break;
    }
    case "UPDATE_RESOURCE_ABSENCE": {
      actorId = validateActorCommand(command, path, ["absenceId", "input"]);
      requireId(command, "absenceId", path);
      validateUpdateResourceAbsenceInput(
        requireObject(command.input, `${path}.input`),
        `${path}.input`,
      );
      break;
    }
    case "DELETE_RESOURCE_ABSENCE": {
      actorId = validateActorCommand(command, path, ["absenceId"]);
      requireId(command, "absenceId", path);
      break;
    }
    case "CREATE_WORK_ITEM_CHECKLIST": {
      actorId = validateActorCommand(command, path, ["input"]);
      validateCreateWorkItemChecklistInput(
        requireObject(command.input, `${path}.input`),
        `${path}.input`,
      );
      break;
    }
    case "UPDATE_WORK_ITEM_CHECKLIST": {
      actorId = validateActorCommand(command, path, ["checklistId", "input"]);
      requireId(command, "checklistId", path);
      validateUpdateWorkItemChecklistInput(
        requireObject(command.input, `${path}.input`),
        `${path}.input`,
      );
      break;
    }
    case "DELETE_WORK_ITEM_CHECKLIST": {
      actorId = validateActorCommand(command, path, ["checklistId"]);
      requireId(command, "checklistId", path);
      break;
    }
    case "CREATE_WORK_ITEM_CHECKLIST_ITEM": {
      actorId = validateActorCommand(command, path, ["input"]);
      validateCreateWorkItemChecklistItemInput(
        requireObject(command.input, `${path}.input`),
        `${path}.input`,
      );
      break;
    }
    case "UPDATE_WORK_ITEM_CHECKLIST_ITEM": {
      actorId = validateActorCommand(command, path, ["checklistItemId", "input"]);
      requireId(command, "checklistItemId", path);
      validateUpdateWorkItemChecklistItemInput(
        requireObject(command.input, `${path}.input`),
        `${path}.input`,
      );
      break;
    }
    case "DELETE_WORK_ITEM_CHECKLIST_ITEM": {
      actorId = validateActorCommand(command, path, ["checklistItemId"]);
      requireId(command, "checklistItemId", path);
      break;
    }
    case "REORDER_WORK_ITEM_CHECKLIST_ITEMS": {
      actorId = validateActorCommand(command, path, ["checklistId", "orderedItemIds"]);
      requireId(command, "checklistId", path);
      validateUniqueIdArray(
        command,
        "orderedItemIds",
        path,
        1,
        MAX_WORK_ITEM_CHECKLIST_ITEMS_PER_CHECKLIST,
      );
      break;
    }
    case "CREATE_WORK_ITEM_APPROVAL": {
      actorId = validateActorCommand(command, path, ["input"]);
      validateCreateWorkItemApprovalInput(
        requireObject(command.input, `${path}.input`),
        `${path}.input`,
      );
      break;
    }
    case "RESPOND_WORK_ITEM_APPROVAL": {
      actorId = validateActorCommand(command, path, ["approvalRequestId", "input"]);
      requireId(command, "approvalRequestId", path);
      validateRespondWorkItemApprovalInput(
        requireObject(command.input, `${path}.input`),
        `${path}.input`,
      );
      break;
    }
    case "CANCEL_WORK_ITEM_APPROVAL": {
      actorId = validateActorCommand(command, path, ["approvalRequestId"]);
      requireId(command, "approvalRequestId", path);
      break;
    }
    case "CREATE_PROJECT_DECISION": {
      actorId = validateActorCommand(command, path, ["input"]);
      validateProjectDecisionInput(
        requireObject(command.input, `${path}.input`),
        `${path}.input`,
        true,
      );
      break;
    }
    case "SUPERSEDE_PROJECT_DECISION": {
      actorId = validateActorCommand(command, path, ["decisionId", "input"]);
      requireId(command, "decisionId", path);
      validateProjectDecisionInput(
        requireObject(command.input, `${path}.input`),
        `${path}.input`,
        false,
      );
      break;
    }
  }

  return { command: command as DomainCommand, actorId };
}

export function validateCommandRequest(body: unknown): ValidatedCommandRequest {
  const request = requireObject(body, "body");
  assertAllowedKeys(request, ["requestId", "expectedRevision", "commands"], "body");
  const requestId = requireString(request, "requestId", "body", MAX_REQUEST_ID_LENGTH);
  const expectedRevision = requireInteger(request, "expectedRevision", "body", 0);
  if (!Array.isArray(request.commands)) {
    throw new ApiInputError("body.commands должен быть массивом.");
  }
  if (request.commands.length === 0 || request.commands.length > MAX_COMMANDS_PER_REQUEST) {
    throw new ApiInputError(
      `body.commands должен содержать от 1 до ${MAX_COMMANDS_PER_REQUEST} команд.`,
    );
  }

  const validated = request.commands.map(validateCommand);
  const actorId = validated[0].actorId;
  if (validated.some((entry) => entry.actorId !== actorId)) {
    throw new ApiInputError("Все команды одного запроса должны иметь одинаковый actorId.");
  }

  return {
    requestId,
    expectedRevision,
    commands: validated.map((entry) => entry.command),
    actorId,
  };
}

export function validateReplacementBody(body: unknown): DomainState {
  const request = requireObject(body, "body");
  assertAllowedKeys(request, ["state"], "body");
  const state = requireObject(request.state, "body.state");
  const requiredArrays = [
    "workspaces",
    "users",
    "workspaceMembers",
    "teams",
    "teamMembers",
    "projects",
    "clientCompanies",
    "projectBudgets",
    "budgetServices",
    "stages",
    "workItemTypes",
    "workItemTypeSchemes",
    "workflows",
    "workflowStatuses",
    "workflowTransitions",
    "workflowSchemes",
    "boardColumns",
    "workItems",
    "comments",
    "worklogs",
    "activeTimers",
    "activityEvents",
    "savedWorkItemViews",
    "savedViewFavorites",
    "resourceBookings",
    "resourceAbsences",
    "workItemAttachments",
    "workItemChecklists",
    "workItemChecklistItems",
    "workItemApprovalRequests",
    "workItemApprovalResponses",
    "projectDecisions",
  ] as const;

  const schemaVersion = requireInteger(state, "schemaVersion", "body.state", 1);
  if (schemaVersion !== DOMAIN_SCHEMA_VERSION) {
    throw new ApiInputError(
      `body.state.schemaVersion должен быть равен ${DOMAIN_SCHEMA_VERSION}.`,
    );
  }
  requireString(state, "seededAt", "body.state");
  requireId(state, "currentUserId", "body.state");
  for (const key of requiredArrays) {
    if (!Array.isArray(state[key])) {
      throw new ApiInputError(`body.state.${key} должен быть массивом.`);
    }
  }
  if (state.notifications !== undefined && !Array.isArray(state.notifications)) {
    throw new ApiInputError("body.state.notifications должен быть массивом.");
  }
  assertSafeJsonObject(state, "body.state");
  return JSON.parse(JSON.stringify(state)) as DomainState;
}

function assertSafeJsonObject(value: unknown, path: string): void {
  if (Array.isArray(value)) {
    value.forEach((entry, index) => assertSafeJsonObject(entry, `${path}[${index}]`));
    return;
  }
  if (!isObject(value)) {
    return;
  }
  for (const [key, entry] of Object.entries(value)) {
    if (key === "__proto__" || key === "prototype" || key === "constructor") {
      throw new ApiInputError(`${path}.${key} не поддерживается.`);
    }
    assertSafeJsonObject(entry, `${path}.${key}`);
  }
}
