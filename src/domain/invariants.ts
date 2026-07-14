import { DomainError } from "./errors";
import { assertStoredCommentMentionsValid } from "./comments";
import {
  getEffectiveStageId,
  getProjectOrThrow,
  getStageOrThrow,
  getWorkItemChildren,
  getWorkItemOrThrow,
  getWorkItemTypeOrThrow,
} from "./selectors";
import { getWorkflowForType } from "./workflow";
import { isSavedViewConfigurationWithinLimit } from "./saved-view-limits";
import {
  getInclusiveIsoDateSpanDays,
  hasWorkingDayInDateRange,
} from "./resource-calendar";
import type {
  DomainState,
  EntityId,
  Project,
  ProjectStage,
  ResourceAbsence,
  ResourceBooking,
  ProjectDecision,
  ClientCompany,
  ProjectBudget,
  BudgetService,
  SavedViewFilterField,
  SavedViewFilterOperator,
  SavedWorkItemView,
  User,
  WorkItem,
  WorkItemApprovalRequest,
  WorkItemApprovalResponse,
  WorkItemAttachment,
  WorkItemChecklist,
  WorkItemChecklistItem,
} from "./types";
import {
  DOMAIN_SCHEMA_VERSION,
  MAX_SAVED_VIEW_CONDITIONS,
  MAX_SAVED_VIEW_FILTER_VALUES,
  MAX_SAVED_VIEW_FILTER_VALUE_LENGTH,
  MAX_SAVED_VIEW_SORT_FIELDS,
  MAX_RESOURCE_ABSENCES_PER_WORKSPACE,
  MAX_RESOURCE_BOOKINGS_PER_WORKSPACE,
  MAX_CAPACITY_MINUTES_PER_DAY,
  MAX_RESOURCE_NOTES_LENGTH,
  MAX_RESOURCE_BOOKING_SPAN_DAYS,
  MAX_RESOURCE_TITLE_LENGTH,
  MAX_APPROVAL_RESPONSE_COMMENT_LENGTH,
  MAX_PROJECT_DECISION_DESCRIPTION_LENGTH,
  MAX_PROJECT_DECISION_TITLE_LENGTH,
  MAX_WORK_ITEM_APPROVERS,
  MAX_WORK_ITEM_ATTACHMENT_FILE_NAME_LENGTH,
  MAX_WORK_ITEM_ATTACHMENT_SIZE_BYTES,
  MAX_WORK_ITEM_ATTACHMENTS,
  MAX_WORK_ITEM_ATTACHMENTS_SIZE_BYTES,
  MAX_WORK_ITEM_CHECKLIST_ITEM_TEXT_LENGTH,
  MAX_WORK_ITEM_CHECKLIST_ITEMS_PER_CHECKLIST,
  MAX_WORK_ITEM_CHECKLISTS,
  MAX_WORK_ITEM_CHECKLIST_ITEMS_PER_WORK_ITEM,
  MAX_WORK_ITEM_CHECKLIST_TITLE_LENGTH,
  MAX_CLIENT_COMPANY_NAME_LENGTH,
  MAX_BUDGET_SERVICE_NAME_LENGTH,
  MAX_MONEY_MINOR_UNITS,
  MAX_RATE_MINOR_PER_HOUR,
  MAX_CLIENT_COMPANIES_PER_WORKSPACE,
  MAX_PROJECT_BUDGETS_PER_WORKSPACE,
  MAX_BUDGET_SERVICES_PER_PROJECT_BUDGET,
  CURRENCY_CODES,
  BILLING_MODELS,
  NOTIFICATION_KINDS,
  PROJECT_DECISION_STATUSES,
  RESOURCE_ABSENCE_KINDS,
  RESOURCE_BOOKING_STATUSES,
  SAVED_VIEW_FILTER_FIELDS,
  SAVED_VIEW_FILTER_MATCHES,
  SAVED_VIEW_FILTER_OPERATORS,
  SAVED_VIEW_SORT_FIELDS,
  SAVED_VIEW_VISIBILITIES,
  SORT_DIRECTIONS,
  USER_STATUSES,
  WORK_ITEM_APPROVAL_DECISIONS,
  WORK_ITEM_APPROVAL_STATUSES,
  WORKSPACE_ROLES,
} from "./types";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ATTACHMENT_CONTENT_TYPE_PATTERN =
  /^[!#$%&'*+.^_`|~0-9A-Za-z-]+\/[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;
const LOCAL_ATTACHMENT_STORAGE_KEY_PATTERN = /^[a-z0-9][a-z0-9_-]{0,127}$/i;
const SERVER_ATTACHMENT_STORAGE_KEY_PATTERN =
  /^blobs\/[a-f0-9]{2}\/att-[a-f0-9]{32}\.blob$/;

const CYRILLIC_TO_LATIN: Record<string, string> = {
  А: "A", Б: "B", В: "V", Г: "G", Д: "D", Е: "E", Ё: "E",
  Ж: "ZH", З: "Z", И: "I", Й: "Y", К: "K", Л: "L", М: "M",
  Н: "N", О: "O", П: "P", Р: "R", С: "S", Т: "T", У: "U",
  Ф: "F", Х: "H", Ц: "C", Ч: "CH", Ш: "SH", Щ: "SCH", Ъ: "",
  Ы: "Y", Ь: "", Э: "E", Ю: "YU", Я: "YA",
};

export function normalizeProjectKey(value: string): string {
  return value
    .trim()
    .toUpperCase()
    .split("")
    .map((character) => CYRILLIC_TO_LATIN[character] ?? character)
    .join("")
    .replace(/[^A-Z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 12);
}

export function assertNonEmpty(value: string, fieldName: string): string {
  const normalized = value.trim();
  if (!normalized) {
    throw new DomainError(
      "INVALID_INPUT",
      `Поле «${fieldName}» не может быть пустым.`,
      { fieldName },
    );
  }
  return normalized;
}

export function assertDateRange(
  startDate: string | undefined,
  endDate: string | undefined,
  label: string,
): void {
  if (startDate !== undefined) assertIsoDate(startDate, `${label}: дата начала`);
  if (endDate !== undefined) assertIsoDate(endDate, `${label}: дата окончания`);
  if (startDate && endDate && startDate > endDate) {
    throw new DomainError(
      "INVALID_DATE_RANGE",
      `${label}: дата начала не может быть позже даты окончания.`,
      { startDate, endDate },
    );
  }
}

export function assertIsoDate(value: string, fieldName: string): void {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  const normalized = match
    ? new Date(
        Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])),
      )
        .toISOString()
        .slice(0, 10)
    : undefined;
  if (normalized !== value) {
    throw new DomainError(
      "INVALID_INPUT",
      `Поле «${fieldName}» должно содержать дату в формате YYYY-MM-DD.`,
      { fieldName, value },
    );
  }
}

export function assertNonNegativeInteger(
  value: number | undefined,
  fieldName: string,
): void {
  if (value !== undefined && (!Number.isSafeInteger(value) || value < 0)) {
    throw new DomainError(
      "INVALID_INPUT",
      `Поле «${fieldName}» должно быть целым неотрицательным числом минут.`,
      { fieldName, value },
    );
  }
}

export function assertPositiveInteger(value: number, fieldName: string): void {
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new DomainError(
      "INVALID_INPUT",
      `Поле «${fieldName}» должно быть положительным целым числом минут.`,
      { fieldName, value },
    );
  }
}

export function assertFinancialMinorUnits(
  value: number | undefined,
  fieldName: string,
  maximum = MAX_MONEY_MINOR_UNITS,
): void {
  if (
    value !== undefined &&
    (!Number.isSafeInteger(value) || value < 0 || value > maximum)
  ) {
    throw new DomainError(
      "INVALID_INPUT",
      `Поле «${fieldName}» должно быть целым неотрицательным числом не больше ${maximum}.`,
      { fieldName, value, maximum },
    );
  }
}

export function normalizeUserEmail(value: string): string {
  return value.trim().toLocaleLowerCase("en-US");
}

export function assertUserValid(state: DomainState, user: User): void {
  const displayName = assertNonEmpty(user.displayName, "Имя пользователя");
  if (displayName !== user.displayName) {
    throw new DomainError(
      "INVALID_INPUT",
      "Имя пользователя не должно начинаться или заканчиваться пробелами.",
      { userId: user.id },
    );
  }

  const normalizedEmail = normalizeUserEmail(user.email);
  if (user.email !== normalizedEmail || !EMAIL_PATTERN.test(normalizedEmail)) {
    throw new DomainError(
      "INVALID_INPUT",
      "Укажите корректный email пользователя.",
      { userId: user.id, email: user.email },
    );
  }
  const duplicateEmail = state.users.find(
    (candidate) =>
      candidate.id !== user.id &&
      normalizeUserEmail(candidate.email) === normalizedEmail,
  );
  if (duplicateEmail) {
    throw new DomainError(
      "DUPLICATE_KEY",
      `Пользователь с email «${normalizedEmail}» уже существует.`,
      { userId: duplicateEmail.id, email: normalizedEmail },
    );
  }

  if (!USER_STATUSES.includes(user.status)) {
    throw new DomainError(
      "INVALID_INPUT",
      "Статус пользователя не поддерживается.",
      { userId: user.id, status: user.status },
    );
  }
  if (user.jobTitle !== undefined && !user.jobTitle.trim()) {
    throw new DomainError(
      "INVALID_INPUT",
      "Должность пользователя не может состоять только из пробелов.",
      { userId: user.id },
    );
  }
  if (user.capacityMinutesPerDay !== undefined) {
    assertPositiveInteger(
      user.capacityMinutesPerDay,
      "Дневная доступность пользователя",
    );
    if (user.capacityMinutesPerDay > MAX_CAPACITY_MINUTES_PER_DAY) {
      throw new DomainError(
        "INVALID_INPUT",
        `Дневная доступность не может превышать ${MAX_CAPACITY_MINUTES_PER_DAY} минут.`,
        { userId: user.id, capacityMinutesPerDay: user.capacityMinutesPerDay },
      );
    }
  }
}

function assertResourceEntityTimestamps(
  entity: { id: EntityId; createdAt: string; updatedAt: string },
  label: string,
): void {
  const createdAt = Date.parse(entity.createdAt);
  const updatedAt = Date.parse(entity.updatedAt);
  if (
    Number.isNaN(createdAt) ||
    Number.isNaN(updatedAt) ||
    updatedAt < createdAt
  ) {
    throw new DomainError(
      "CORRUPTED_STATE",
      `${label} содержит некорректные временные метки.`,
      { entityId: entity.id },
    );
  }
}

function assertResourceMember(
  state: DomainState,
  workspaceId: EntityId,
  userId: EntityId,
  entityId: EntityId,
): void {
  if (
    !state.users.some((user) => user.id === userId) ||
    !state.workspaceMembers.some(
      (member) =>
        member.workspaceId === workspaceId && member.userId === userId,
    )
  ) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Ресурс ссылается на пользователя вне рабочей области.",
      { entityId, workspaceId, userId },
    );
  }
}

function assertOptionalResourceText(
  value: string | undefined,
  maximumLength: number,
  fieldName: string,
  entityId: EntityId,
): void {
  if (
    value !== undefined &&
    (value !== value.trim() || !value || value.length > maximumLength)
  ) {
    throw new DomainError(
      "CORRUPTED_STATE",
      `Поле «${fieldName}» ресурса имеет некорректный формат.`,
      { entityId },
    );
  }
}

export function assertResourceBookingValid(
  state: DomainState,
  booking: ResourceBooking,
): void {
  assertResourceEntityTimestamps(booking, "Бронирование ресурса");
  assertDateRange(booking.startDate, booking.endDate, "Бронирование ресурса");
  const spanDays = getInclusiveIsoDateSpanDays(
    booking.startDate,
    booking.endDate,
  );
  if (spanDays !== undefined && spanDays > MAX_RESOURCE_BOOKING_SPAN_DAYS) {
    throw new DomainError(
      "INVALID_DATE_RANGE",
      `Бронирование ресурса не может превышать ${MAX_RESOURCE_BOOKING_SPAN_DAYS} календарных дней.`,
      { bookingId: booking.id, spanDays },
    );
  }
  if (!hasWorkingDayInDateRange(booking.startDate, booking.endDate)) {
    throw new DomainError(
      "INVALID_DATE_RANGE",
      "Бронирование ресурса должно включать хотя бы один рабочий день.",
      { bookingId: booking.id },
    );
  }
  assertPositiveInteger(booking.totalMinutes, "Объём бронирования");
  if (!RESOURCE_BOOKING_STATUSES.includes(booking.status)) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Статус бронирования ресурса не поддерживается.",
      { bookingId: booking.id, status: booking.status },
    );
  }
  const project = state.projects.find(
    (candidate) => candidate.id === booking.projectId,
  );
  if (!project || project.workspaceId !== booking.workspaceId) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Проект бронирования не принадлежит указанной рабочей области.",
      { bookingId: booking.id, projectId: booking.projectId },
    );
  }
  if (booking.budgetServiceId) {
    const service = state.budgetServices.find(
      (candidate) => candidate.id === booking.budgetServiceId,
    );
    const budget = service
      ? state.projectBudgets.find(
          (candidate) => candidate.id === service.projectBudgetId,
        )
      : undefined;
    if (!service || !budget || budget.projectId !== booking.projectId) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Услуга бронирования должна принадлежать бюджету его проекта.",
        { bookingId: booking.id, budgetServiceId: booking.budgetServiceId },
      );
    }
  }
  assertResourceMember(
    state,
    booking.workspaceId,
    booking.userId,
    booking.id,
  );
  assertOptionalResourceText(
    booking.title,
    MAX_RESOURCE_TITLE_LENGTH,
    "Название",
    booking.id,
  );
  assertOptionalResourceText(
    booking.notes,
    MAX_RESOURCE_NOTES_LENGTH,
    "Примечание",
    booking.id,
  );
  if (booking.workItemId) {
    const workItem = state.workItems.find(
      (candidate) => candidate.id === booking.workItemId,
    );
    if (!workItem || workItem.projectId !== booking.projectId) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Связанная задача не принадлежит проекту бронирования.",
        { bookingId: booking.id, workItemId: booking.workItemId },
      );
    }
  } else if (!booking.title) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Для бронирования без задачи требуется название.",
      { bookingId: booking.id },
    );
  }
}

export function assertResourceAbsenceValid(
  state: DomainState,
  absence: ResourceAbsence,
): void {
  assertResourceEntityTimestamps(absence, "Отсутствие ресурса");
  assertDateRange(absence.startDate, absence.endDate, "Отсутствие ресурса");
  if (!RESOURCE_ABSENCE_KINDS.includes(absence.kind)) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Тип отсутствия ресурса не поддерживается.",
      { absenceId: absence.id, kind: absence.kind },
    );
  }
  if (!state.workspaces.some((workspace) => workspace.id === absence.workspaceId)) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Рабочая область отсутствия ресурса не найдена.",
      { absenceId: absence.id, workspaceId: absence.workspaceId },
    );
  }
  assertResourceMember(
    state,
    absence.workspaceId,
    absence.userId,
    absence.id,
  );
  if (absence.unavailableMinutesPerDay !== undefined) {
    assertPositiveInteger(
      absence.unavailableMinutesPerDay,
      "Недоступность в день",
    );
    if (absence.unavailableMinutesPerDay > MAX_CAPACITY_MINUTES_PER_DAY) {
      throw new DomainError(
        "CORRUPTED_STATE",
        `Недоступность в день не может превышать ${MAX_CAPACITY_MINUTES_PER_DAY} минут.`,
        { absenceId: absence.id },
      );
    }
  }
  assertOptionalResourceText(
    absence.notes,
    MAX_RESOURCE_NOTES_LENGTH,
    "Примечание",
    absence.id,
  );
}

function assertFinancialEntityTimestamps(
  entity: { id: EntityId; createdAt: string; updatedAt: string; archivedAt?: string },
  label: string,
): void {
  if (
    Number.isNaN(Date.parse(entity.createdAt)) ||
    Number.isNaN(Date.parse(entity.updatedAt)) ||
    (entity.archivedAt !== undefined &&
      Number.isNaN(Date.parse(entity.archivedAt)))
  ) {
    throw new DomainError(
      "CORRUPTED_STATE",
      `${label} содержит некорректную дату.`,
      { entityId: entity.id },
    );
  }
}

function assertBoundedFinancialName(
  value: string,
  maximum: number,
  label: string,
  entityId: EntityId,
): void {
  if (value !== value.trim() || !value || value.length > maximum) {
    throw new DomainError(
      "CORRUPTED_STATE",
      `${label} имеет некорректное название.`,
      { entityId },
    );
  }
}

export function assertClientCompanyValid(
  state: DomainState,
  company: ClientCompany,
): void {
  assertFinancialEntityTimestamps(company, "Компания клиента");
  assertBoundedFinancialName(
    company.name,
    MAX_CLIENT_COMPANY_NAME_LENGTH,
    "Компания клиента",
    company.id,
  );
  if (!state.workspaces.some((workspace) => workspace.id === company.workspaceId)) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Компания клиента ссылается на отсутствующую рабочую область.",
      { companyId: company.id, workspaceId: company.workspaceId },
    );
  }
}

export function assertProjectBudgetValid(
  state: DomainState,
  budget: ProjectBudget,
): void {
  assertFinancialEntityTimestamps(budget, "Бюджет проекта");
  const project = state.projects.find((candidate) => candidate.id === budget.projectId);
  if (!project) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Бюджет ссылается на отсутствующий проект.",
      { projectBudgetId: budget.id, projectId: budget.projectId },
    );
  }
  if (!CURRENCY_CODES.includes(budget.currencyCode)) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Валюта бюджета проекта не поддерживается.",
      { projectBudgetId: budget.id, currencyCode: budget.currencyCode },
    );
  }
  assertFinancialMinorUnits(budget.budgetMinor, "Бюджет проекта");
  if (budget.clientCompanyId) {
    const company = state.clientCompanies.find(
      (candidate) => candidate.id === budget.clientCompanyId,
    );
    if (!company || company.workspaceId !== project.workspaceId) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Клиент бюджета должен принадлежать рабочей области проекта.",
        { projectBudgetId: budget.id, clientCompanyId: budget.clientCompanyId },
      );
    }
  }
}

export function assertBudgetServiceValid(
  state: DomainState,
  service: BudgetService,
): void {
  assertFinancialEntityTimestamps(service, "Услуга бюджета");
  assertBoundedFinancialName(
    service.name,
    MAX_BUDGET_SERVICE_NAME_LENGTH,
    "Услуга бюджета",
    service.id,
  );
  if (
    !state.projectBudgets.some(
      (budget) => budget.id === service.projectBudgetId,
    )
  ) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Услуга ссылается на отсутствующий бюджет проекта.",
      { budgetServiceId: service.id, projectBudgetId: service.projectBudgetId },
    );
  }
  if (!BILLING_MODELS.includes(service.billingModel)) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Модель биллинга услуги не поддерживается.",
      { budgetServiceId: service.id, billingModel: service.billingModel },
    );
  }
  assertFinancialMinorUnits(service.budgetMinor, "Бюджет услуги");
  assertFinancialMinorUnits(
    service.billableRateMinorPerHour,
    "Ставка продажи услуги",
    MAX_RATE_MINOR_PER_HOUR,
  );
  assertFinancialMinorUnits(
    service.costRateMinorPerHour,
    "Себестоимость часа услуги",
    MAX_RATE_MINOR_PER_HOUR,
  );

  if (
    (service.billingModel === "FIXED" &&
      (service.budgetMinor === undefined ||
        service.billableRateMinorPerHour !== undefined)) ||
    (service.billingModel === "TIME_AND_MATERIALS" &&
      service.billableRateMinorPerHour === undefined) ||
    (service.billingModel === "NON_BILLABLE" &&
      (service.budgetMinor !== undefined ||
        service.billableRateMinorPerHour !== undefined))
  ) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Финансовые поля услуги не соответствуют модели биллинга.",
      { budgetServiceId: service.id, billingModel: service.billingModel },
    );
  }
}

export function assertProjectValid(
  state: DomainState,
  project: Project,
  previousProject?: Project,
): void {
  assertNonEmpty(project.name, "Название проекта");
  const normalizedKey = normalizeProjectKey(project.key);
  if (normalizedKey.length < 2) {
    throw new DomainError(
      "INVALID_INPUT",
      "Ключ проекта должен содержать не менее двух латинских символов или цифр.",
      { key: project.key },
    );
  }
  if (project.key !== normalizedKey) {
    throw new DomainError(
      "INVALID_INPUT",
      `Ключ проекта должен быть записан как «${normalizedKey}».`,
      { key: project.key, normalizedKey },
    );
  }
  const duplicate = state.projects.find(
    (candidate) =>
      candidate.id !== project.id &&
      candidate.workspaceId === project.workspaceId &&
      candidate.key === project.key,
  );
  if (duplicate) {
    throw new DomainError(
      "DUPLICATE_KEY",
      `Проект с ключом «${project.key}» уже существует.`,
      { projectId: duplicate.id, key: project.key },
    );
  }
  assertDateRange(project.startDate, project.targetDate, "Проект");

  const maximumWorkItemSequence = state.workItems
    .filter((item) => item.projectId === project.id)
    .reduce((maximum, item) => Math.max(maximum, item.sequence), 0);
  if (
    project.nextWorkItemSequence !== undefined &&
    (!Number.isSafeInteger(project.nextWorkItemSequence) ||
      project.nextWorkItemSequence <= maximumWorkItemSequence)
  ) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Счётчик номеров задач проекта должен быть больше всех выданных номеров.",
      {
        projectId: project.id,
        nextWorkItemSequence: project.nextWorkItemSequence,
        maximumWorkItemSequence,
      },
    );
  }

  if (
    previousProject &&
    previousProject.key !== project.key &&
    (state.workItems.some((item) => item.projectId === project.id) ||
      (previousProject.nextWorkItemSequence ?? 1) > 1)
  ) {
    throw new DomainError(
      "INVALID_INPUT",
      "Ключ проекта нельзя изменить после создания рабочих элементов.",
      { projectId: project.id },
    );
  }

  if (!state.workspaces.some((workspace) => workspace.id === project.workspaceId)) {
    throw new DomainError("NOT_FOUND", "Рабочая область проекта не найдена.");
  }
  const team = state.teams.find((candidate) => candidate.id === project.teamId);
  if (!team || team.workspaceId !== project.workspaceId) {
    throw new DomainError("NOT_FOUND", "Команда проекта не найдена.");
  }
  if (
    !state.users.some((user) => user.id === project.ownerId) ||
    !state.workspaceMembers.some(
      (member) =>
        member.userId === project.ownerId &&
        member.workspaceId === project.workspaceId,
    )
  ) {
    throw new DomainError("NOT_FOUND", "Владелец проекта не найден.");
  }
  if (
    !state.workItemTypeSchemes.some(
      (scheme) => scheme.id === project.typeSchemeId,
    ) ||
    !state.workflowSchemes.some(
      (scheme) => scheme.id === project.workflowSchemeId,
    )
  ) {
    throw new DomainError(
      "INVALID_INPUT",
      "Для проекта не найдена схема типов или workflow.",
    );
  }
}

export function assertStageValid(
  state: DomainState,
  stage: ProjectStage,
): void {
  const project = getProjectOrThrow(state, stage.projectId);
  assertNonEmpty(stage.title, "Название этапа");
  assertDateRange(stage.startDate, stage.endDate, "Этап");
  if (stage.sequence < 1 || !Number.isInteger(stage.sequence)) {
    throw new DomainError(
      "INVALID_INPUT",
      "Порядок этапа должен быть положительным целым числом.",
    );
  }
  if (project.startDate && stage.startDate < project.startDate) {
    throw new DomainError(
      "INVALID_DATE_RANGE",
      "Этап не может начинаться раньше проекта.",
    );
  }
  if (project.targetDate && stage.endDate > project.targetDate) {
    throw new DomainError(
      "INVALID_DATE_RANGE",
      "Этап не может завершаться позже проекта.",
    );
  }
  const duplicate = state.stages.find(
    (candidate) =>
      candidate.id !== stage.id &&
      candidate.projectId === stage.projectId &&
      candidate.sequence === stage.sequence,
  );
  if (duplicate) {
    throw new DomainError(
      "INVALID_INPUT",
      "В проекте уже есть этап с таким порядковым номером.",
    );
  }
}

function assertNoParentCycle(
  state: DomainState,
  itemId: EntityId,
  parentId: EntityId,
): void {
  let current: EntityId | undefined = parentId;
  const visited = new Set<EntityId>([itemId]);
  while (current) {
    if (visited.has(current)) {
      throw new DomainError(
        "PARENT_CYCLE",
        "Рабочий элемент нельзя сделать потомком самого себя.",
        { itemId, parentId },
      );
    }
    visited.add(current);
    current = getWorkItemOrThrow(state, current).parentId;
  }
}

export function assertWorkItemPlacementValid(
  state: DomainState,
  item: WorkItem,
): void {
  const project = getProjectOrThrow(state, item.projectId);
  const type = getWorkItemTypeOrThrow(state, item.typeId);
  assertNonEmpty(item.title, "Название рабочего элемента");
  assertDateRange(item.startDate, item.dueDate, "Рабочий элемент");
  assertNonNegativeInteger(item.originalEstimateMinutes, "Первоначальная оценка");
  assertNonNegativeInteger(item.remainingEstimateMinutes, "Оставшаяся оценка");
  const persistedItem = item as unknown as Record<string, unknown>;
  if ("timeSpent" in persistedItem || "timeSpentMinutes" in persistedItem) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Затраченное время должно вычисляться из worklogs и не храниться в задаче.",
      { workItemId: item.id },
    );
  }

  if (!Number.isInteger(item.sequence) || item.sequence < 1) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Номер рабочего элемента должен быть положительным целым числом.",
      { workItemId: item.id, sequence: item.sequence },
    );
  }
  if (
    item.previousKeys &&
    (new Set(item.previousKeys).size !== item.previousKeys.length ||
      item.previousKeys.some((key) => !key.trim() || key === `${project.key}-${item.sequence}`))
  ) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "История ключей задачи содержит пустые, повторные или текущий ключ.",
      { workItemId: item.id },
    );
  }
  if (
    state.workItems.some(
      (candidate) =>
        candidate.id !== item.id &&
        candidate.projectId === item.projectId &&
        candidate.sequence === item.sequence,
    )
  ) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "В проекте обнаружены повторяющиеся номера рабочих элементов.",
      { projectId: item.projectId, sequence: item.sequence },
    );
  }
  const participantIds = new Set(
    state.workspaceMembers
      .filter((member) => member.workspaceId === project.workspaceId)
      .map((member) => member.userId),
  );
  if (
    item.watcherIds !== undefined &&
    (!Array.isArray(item.watcherIds) ||
      new Set(item.watcherIds).size !== item.watcherIds.length ||
      item.watcherIds.some(
        (userId) =>
          typeof userId !== "string" ||
          !userId.trim() ||
          !participantIds.has(userId),
      ))
  ) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Наблюдатели задачи содержат недоступные или повторяющиеся ссылки.",
      { workItemId: item.id },
    );
  }
  if (!participantIds.has(item.reporterId)) {
    throw new DomainError(
      "INVALID_INPUT",
      "Автор рабочего элемента не состоит в рабочей области проекта.",
      { reporterId: item.reporterId },
    );
  }
  if (item.assigneeId && !participantIds.has(item.assigneeId)) {
    throw new DomainError(
      "INVALID_INPUT",
      "Исполнитель не состоит в рабочей области проекта.",
      { assigneeId: item.assigneeId },
    );
  }
  if (item.budgetServiceId) {
    const service = state.budgetServices.find(
      (candidate) => candidate.id === item.budgetServiceId,
    );
    const budget = service
      ? state.projectBudgets.find(
          (candidate) => candidate.id === service.projectBudgetId,
        )
      : undefined;
    if (!service || !budget || budget.projectId !== item.projectId) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Услуга задачи должна принадлежать бюджету её проекта.",
        { workItemId: item.id, budgetServiceId: item.budgetServiceId },
      );
    }
  }

  const typeScheme = state.workItemTypeSchemes.find(
    (scheme) => scheme.id === project.typeSchemeId,
  );
  if (!typeScheme?.workItemTypeIds.includes(type.id)) {
    throw new DomainError(
      "INVALID_INPUT",
      "Выбранный тип недоступен в этом проекте.",
      { projectId: project.id, typeId: type.id },
    );
  }

  const workflow = getWorkflowForType(state, project.id, type.id);
  const status = state.workflowStatuses.find(
    (candidate) => candidate.id === item.statusId,
  );
  if (!status || status.workflowId !== workflow.id) {
    throw new DomainError(
      "INVALID_INPUT",
      "Статус не принадлежит workflow выбранного типа.",
    );
  }

  if (item.parentId) {
    if (item.directStageId) {
      throw new DomainError(
        "STAGE_READ_ONLY",
        "Дочерний элемент наследует этап от родителя.",
      );
    }
    const parent = getWorkItemOrThrow(state, item.parentId);
    const parentType = getWorkItemTypeOrThrow(state, parent.typeId);
    if (parent.projectId !== item.projectId) {
      throw new DomainError(
        "INVALID_PARENT",
        "Родитель должен принадлежать тому же проекту.",
      );
    }
    if (parent.archivedAt) {
      throw new DomainError(
        "INVALID_PARENT",
        "Архивированный элемент нельзя выбрать родителем.",
      );
    }
    if (
      !type.allowedParentTypeIds.includes(parent.typeId) ||
      parentType.hierarchyLevel >= type.hierarchyLevel
    ) {
      throw new DomainError(
        "INVALID_PARENT",
        `Для типа «${type.name}» недопустим родитель типа «${parentType.name}».`,
      );
    }
    assertNoParentCycle(state, item.id, parent.id);
    getEffectiveStageId(state, parent);
  } else {
    if (!type.canBeStandalone) {
      throw new DomainError(
        "INVALID_PARENT",
        `Тип «${type.name}» не может существовать без родителя.`,
      );
    }
    if (type.hierarchyLevel === 1 && !item.directStageId) {
      throw new DomainError(
        "STAGE_REQUIRED",
        "Эпик должен быть привязан к этапу.",
      );
    }
    if (item.directStageId) {
      const stage = getStageOrThrow(state, item.directStageId);
      if (stage.projectId !== item.projectId) {
        throw new DomainError(
          "INVALID_STAGE",
          "Этап должен принадлежать тому же проекту.",
        );
      }
    }
  }

  for (const child of getWorkItemChildren(state, item.id)) {
    const childType = getWorkItemTypeOrThrow(state, child.typeId);
    if (
      !childType.allowedParentTypeIds.includes(type.id) ||
      type.hierarchyLevel >= childType.hierarchyLevel
    ) {
      throw new DomainError(
        "INVALID_PARENT",
        "Смена типа нарушит иерархию существующих дочерних элементов.",
        { workItemId: item.id, childId: child.id },
      );
    }
  }
}

const SAVED_VIEW_ALLOWED_OPERATORS: Record<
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

function assertSavedWorkItemViewValid(
  state: DomainState,
  view: SavedWorkItemView,
): void {
  if (!state.workspaces.some((workspace) => workspace.id === view.workspaceId)) {
    throw new DomainError("CORRUPTED_STATE", "Рабочая область сохранённого вида не найдена.", {
      viewId: view.id,
    });
  }
  if (
    !state.users.some((user) => user.id === view.ownerId) ||
    !state.workspaceMembers.some(
      (member) =>
        member.workspaceId === view.workspaceId && member.userId === view.ownerId,
    )
  ) {
    throw new DomainError("CORRUPTED_STATE", "Владелец сохранённого вида недоступен.", {
      viewId: view.id,
      ownerId: view.ownerId,
    });
  }
  if (!view.name.trim() || view.name.length > 120) {
    throw new DomainError("CORRUPTED_STATE", "Название сохранённого вида некорректно.", {
      viewId: view.id,
    });
  }
  if (!SAVED_VIEW_VISIBILITIES.includes(view.visibility)) {
    throw new DomainError("CORRUPTED_STATE", "Видимость сохранённого вида некорректна.", {
      viewId: view.id,
    });
  }
  if (
    typeof view.location !== "object" ||
    view.location === null ||
    Array.isArray(view.location)
  ) {
    throw new DomainError("CORRUPTED_STATE", "Область сохранённого вида некорректна.", {
      viewId: view.id,
    });
  }
  if (view.location.type === "PROJECT") {
    const projectId = view.location.projectId;
    const project = state.projects.find(
      (candidate) => candidate.id === projectId,
    );
    if (!project || project.workspaceId !== view.workspaceId) {
      throw new DomainError("CORRUPTED_STATE", "Проект сохранённого вида недоступен.", {
        viewId: view.id,
        projectId,
      });
    }
  } else if (view.location.type !== "WORKSPACE") {
    throw new DomainError("CORRUPTED_STATE", "Область сохранённого вида некорректна.", {
      viewId: view.id,
    });
  }
  if (
    typeof view.query !== "object" ||
    view.query === null ||
    Array.isArray(view.query) ||
    !SAVED_VIEW_FILTER_MATCHES.includes(view.query.match) ||
    !Array.isArray(view.query.conditions) ||
    view.query.conditions.length > MAX_SAVED_VIEW_CONDITIONS
  ) {
    throw new DomainError("CORRUPTED_STATE", "Фильтры сохранённого вида некорректны.", {
      viewId: view.id,
    });
  }
  for (const condition of view.query.conditions) {
    if (
      typeof condition !== "object" ||
      condition === null ||
      Array.isArray(condition) ||
      !SAVED_VIEW_FILTER_FIELDS.includes(condition.field) ||
      !SAVED_VIEW_FILTER_OPERATORS.includes(condition.operator)
    ) {
      throw new DomainError("CORRUPTED_STATE", "Условие сохранённого вида некорректно.", {
        viewId: view.id,
      });
    }
    if (!SAVED_VIEW_ALLOWED_OPERATORS[condition.field].has(condition.operator)) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Оператор неприменим к полю сохранённого вида.",
        { viewId: view.id, field: condition.field, operator: condition.operator },
      );
    }
    const valueIsValid =
      condition.value === undefined ||
      (typeof condition.value === "string" &&
        condition.value.length > 0 &&
        condition.value.length <= MAX_SAVED_VIEW_FILTER_VALUE_LENGTH) ||
      (Array.isArray(condition.value) &&
        condition.value.length > 0 &&
        condition.value.length <= MAX_SAVED_VIEW_FILTER_VALUES &&
        condition.value.every(
          (value) =>
            typeof value === "string" &&
            value.length > 0 &&
            value.length <= MAX_SAVED_VIEW_FILTER_VALUE_LENGTH,
        ));
    if (!valueIsValid) {
      throw new DomainError("CORRUPTED_STATE", "Значение фильтра сохранённого вида некорректно.", {
        viewId: view.id,
      });
    }
    const expectsNoValue =
      condition.operator === "IS_EMPTY" || condition.operator === "IS_NOT_EMPTY";
    if (expectsNoValue !== (condition.value === undefined)) {
      throw new DomainError("CORRUPTED_STATE", "Оператор фильтра получил некорректное значение.", {
        viewId: view.id,
        operator: condition.operator,
      });
    }
    if (
      (condition.operator === "IN" || condition.operator === "NOT_IN") !==
      Array.isArray(condition.value)
    ) {
      throw new DomainError("CORRUPTED_STATE", "Оператор списка требует массив значений.", {
        viewId: view.id,
        operator: condition.operator,
      });
    }
    const values = Array.isArray(condition.value)
      ? condition.value
      : condition.value === undefined
        ? []
        : [condition.value];
    if (
      values.some(
        (value) =>
          value !== value.trim() ||
          ((value === "CURRENT_USER" || value === "UNASSIGNED") &&
            condition.field !== "ASSIGNEE") ||
          (condition.field === "PRIORITY" &&
            !["NO_PRIORITY", "LOW", "MEDIUM", "HIGH", "URGENT"].includes(value)) ||
          (condition.field === "PLANNING_BUCKET" &&
            !["BACKLOG", "ACTIVE"].includes(value)) ||
          (condition.field === "DUE_DATE" &&
            !/^(\d{4})-(\d{2})-(\d{2})$/.test(value))
      ) ||
      new Set(values).size !== values.length
    ) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Значение фильтра не соответствует выбранному полю.",
        { viewId: view.id, field: condition.field },
      );
    }
    if (condition.field === "DUE_DATE" && values[0]) {
      assertIsoDate(values[0], "Срок сохранённого вида");
    }
  }
  if (
    !Array.isArray(view.sort) ||
    view.sort.length > MAX_SAVED_VIEW_SORT_FIELDS
  ) {
    throw new DomainError("CORRUPTED_STATE", "Сортировка сохранённого вида некорректна.", {
      viewId: view.id,
    });
  }
  if (!isSavedViewConfigurationWithinLimit(view.query, view.sort)) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Конфигурация сохранённого вида превышает допустимый размер.",
      { viewId: view.id },
    );
  }
  const sortFields = new Set<string>();
  for (const sort of view.sort) {
    if (
      typeof sort !== "object" ||
      sort === null ||
      Array.isArray(sort) ||
      !SAVED_VIEW_SORT_FIELDS.includes(sort.field) ||
      !SORT_DIRECTIONS.includes(sort.direction) ||
      sortFields.has(sort.field)
    ) {
      throw new DomainError("CORRUPTED_STATE", "Сортировка сохранённого вида некорректна.", {
        viewId: view.id,
      });
    }
    sortFields.add(sort.field);
  }
}

function assertCollaborationEntityTimestamps(
  entity: { id: EntityId; createdAt: string; updatedAt: string },
  label: string,
): void {
  const createdAt = Date.parse(entity.createdAt);
  const updatedAt = Date.parse(entity.updatedAt);
  if (
    Number.isNaN(createdAt) ||
    Number.isNaN(updatedAt) ||
    updatedAt < createdAt
  ) {
    throw new DomainError(
      "CORRUPTED_STATE",
      `${label} содержит некорректные временные метки.`,
      { entityId: entity.id },
    );
  }
}

function assertWorkspaceParticipant(
  state: DomainState,
  userId: EntityId,
  workspaceId: EntityId,
  details: Record<string, unknown>,
): void {
  if (
    !state.users.some((user) => user.id === userId) ||
    !state.workspaceMembers.some(
      (member) =>
        member.workspaceId === workspaceId && member.userId === userId,
    )
  ) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Связанный пользователь не состоит в рабочей области проекта.",
      { ...details, userId, workspaceId },
    );
  }
}

export function assertWorkItemAttachmentValid(
  state: DomainState,
  attachment: WorkItemAttachment,
): void {
  const workItem = getWorkItemOrThrow(state, attachment.workItemId);
  const project = getProjectOrThrow(state, workItem.projectId);
  assertCollaborationEntityTimestamps(attachment, "Вложение");
  assertWorkspaceParticipant(
    state,
    attachment.uploaderId,
    project.workspaceId,
    { attachmentId: attachment.id },
  );
  if (
    attachment.fileName !== attachment.fileName.trim() ||
    !attachment.fileName ||
    attachment.fileName === "." ||
    attachment.fileName === ".." ||
    attachment.fileName.length > MAX_WORK_ITEM_ATTACHMENT_FILE_NAME_LENGTH ||
    [...attachment.fileName].some(
      (character) =>
        character.charCodeAt(0) < 32 || character === "/" || character === "\\",
    )
  ) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Имя файла вложения некорректно.",
      { attachmentId: attachment.id },
    );
  }
  if (
    attachment.contentType.length > 127 ||
    !ATTACHMENT_CONTENT_TYPE_PATTERN.test(attachment.contentType)
  ) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Тип содержимого вложения некорректен.",
      { attachmentId: attachment.id },
    );
  }
  if (
    !Number.isSafeInteger(attachment.sizeBytes) ||
    attachment.sizeBytes <= 0 ||
    attachment.sizeBytes > MAX_WORK_ITEM_ATTACHMENT_SIZE_BYTES
  ) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Размер вложения некорректен.",
      { attachmentId: attachment.id, sizeBytes: attachment.sizeBytes },
    );
  }
  if (!/^[a-f0-9]{64}$/.test(attachment.sha256)) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Контрольная сумма вложения некорректна.",
      { attachmentId: attachment.id },
    );
  }
  if (
    !LOCAL_ATTACHMENT_STORAGE_KEY_PATTERN.test(attachment.storageKey) &&
    !SERVER_ATTACHMENT_STORAGE_KEY_PATTERN.test(attachment.storageKey)
  ) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Ключ хранения вложения некорректен.",
      { attachmentId: attachment.id },
    );
  }
}

export function assertWorkItemChecklistValid(
  state: DomainState,
  checklist: WorkItemChecklist,
): void {
  getWorkItemOrThrow(state, checklist.workItemId);
  assertCollaborationEntityTimestamps(checklist, "Чек-лист");
  if (
    checklist.title !== checklist.title.trim() ||
    !checklist.title ||
    checklist.title.length > MAX_WORK_ITEM_CHECKLIST_TITLE_LENGTH
  ) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Название чек-листа некорректно.",
      { checklistId: checklist.id },
    );
  }
}

export function assertWorkItemChecklistItemValid(
  state: DomainState,
  item: WorkItemChecklistItem,
): void {
  const checklist = state.workItemChecklists.find(
    (candidate) => candidate.id === item.checklistId,
  );
  if (!checklist) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Элемент ссылается на отсутствующий чек-лист.",
      { checklistItemId: item.id, checklistId: item.checklistId },
    );
  }
  assertCollaborationEntityTimestamps(item, "Элемент чек-листа");
  if (
    item.text !== item.text.trim() ||
    !item.text ||
    item.text.length > MAX_WORK_ITEM_CHECKLIST_ITEM_TEXT_LENGTH
  ) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Текст элемента чек-листа некорректен.",
      { checklistItemId: item.id },
    );
  }
  if (!Number.isSafeInteger(item.position) || item.position < 0) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Позиция элемента чек-листа некорректна.",
      { checklistItemId: item.id, position: item.position },
    );
  }
  if ((item.completedAt === undefined) !== (item.completedById === undefined)) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Для выполненного элемента чек-листа нужны автор и время выполнения.",
      { checklistItemId: item.id },
    );
  }
  if (item.completedAt && Number.isNaN(Date.parse(item.completedAt))) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Время выполнения элемента чек-листа некорректно.",
      { checklistItemId: item.id },
    );
  }
  if (item.completedById) {
    const workItem = getWorkItemOrThrow(state, checklist.workItemId);
    const project = getProjectOrThrow(state, workItem.projectId);
    assertWorkspaceParticipant(
      state,
      item.completedById,
      project.workspaceId,
      { checklistItemId: item.id },
    );
  }
}

export function assertWorkItemApprovalRequestValid(
  state: DomainState,
  request: WorkItemApprovalRequest,
): void {
  const workItem = getWorkItemOrThrow(state, request.workItemId);
  const project = getProjectOrThrow(state, workItem.projectId);
  assertCollaborationEntityTimestamps(request, "Запрос согласования");
  assertWorkspaceParticipant(
    state,
    request.requesterId,
    project.workspaceId,
    { approvalRequestId: request.id },
  );
  if (
    !Array.isArray(request.approverIds) ||
    request.approverIds.length < 1 ||
    request.approverIds.length > MAX_WORK_ITEM_APPROVERS ||
    new Set(request.approverIds).size !== request.approverIds.length ||
    request.approverIds.includes(request.requesterId)
  ) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Список согласующих некорректен.",
      { approvalRequestId: request.id },
    );
  }
  for (const approverId of request.approverIds) {
    assertWorkspaceParticipant(state, approverId, project.workspaceId, {
      approvalRequestId: request.id,
    });
  }
  if (!WORK_ITEM_APPROVAL_STATUSES.includes(request.status)) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Статус согласования не поддерживается.",
      { approvalRequestId: request.id, status: request.status },
    );
  }
  const responses = state.workItemApprovalResponses.filter(
    (response) => response.approvalRequestId === request.id,
  );
  const approvedCount = responses.filter(
    (response) => response.decision === "APPROVED",
  ).length;
  const hasRejection = responses.some(
    (response) => response.decision === "REJECTED",
  );
  if (request.status === "PENDING") {
    if (request.resolvedAt || hasRejection || approvedCount >= request.approverIds.length) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Ожидающее согласование содержит терминальный результат.",
        { approvalRequestId: request.id },
      );
    }
  } else {
    if (!request.resolvedAt || Number.isNaN(Date.parse(request.resolvedAt))) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Завершённое согласование не содержит корректного времени завершения.",
        { approvalRequestId: request.id },
      );
    }
    if (
      (request.status === "APPROVED" &&
        (hasRejection || approvedCount !== request.approverIds.length)) ||
      (request.status === "REJECTED" && !hasRejection) ||
      (request.status === "CANCELED" && hasRejection)
    ) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Ответы согласующих не соответствуют статусу запроса.",
        { approvalRequestId: request.id, status: request.status },
      );
    }
  }
}

export function assertWorkItemApprovalResponseValid(
  state: DomainState,
  response: WorkItemApprovalResponse,
): void {
  const request = state.workItemApprovalRequests.find(
    (candidate) => candidate.id === response.approvalRequestId,
  );
  if (!request || !request.approverIds.includes(response.approverId)) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Ответ принадлежит отсутствующему запросу или недоступному согласующему.",
      { approvalResponseId: response.id },
    );
  }
  assertCollaborationEntityTimestamps(response, "Ответ на согласование");
  if (!WORK_ITEM_APPROVAL_DECISIONS.includes(response.decision)) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Решение согласующего не поддерживается.",
      { approvalResponseId: response.id, decision: response.decision },
    );
  }
  if (
    response.comment !== undefined &&
    (response.comment !== response.comment.trim() ||
      !response.comment ||
      response.comment.length > MAX_APPROVAL_RESPONSE_COMMENT_LENGTH)
  ) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Комментарий согласующего некорректен.",
      { approvalResponseId: response.id },
    );
  }
}

export function assertProjectDecisionValid(
  state: DomainState,
  decision: ProjectDecision,
): void {
  const project = getProjectOrThrow(state, decision.projectId);
  assertCollaborationEntityTimestamps(decision, "Решение проекта");
  assertWorkspaceParticipant(
    state,
    decision.decidedById,
    project.workspaceId,
    { decisionId: decision.id },
  );
  if (
    decision.title !== decision.title.trim() ||
    !decision.title ||
    decision.title.length > MAX_PROJECT_DECISION_TITLE_LENGTH ||
    (decision.description !== undefined &&
      (decision.description !== decision.description.trim() ||
        !decision.description ||
        decision.description.length > MAX_PROJECT_DECISION_DESCRIPTION_LENGTH))
  ) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Содержание решения проекта некорректно.",
      { decisionId: decision.id },
    );
  }
  if (
    !PROJECT_DECISION_STATUSES.includes(decision.status) ||
    Number.isNaN(Date.parse(decision.decidedAt))
  ) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Статус или время решения проекта некорректны.",
      { decisionId: decision.id },
    );
  }
  const linkedWorkItem = decision.linkedWorkItemId
    ? getWorkItemOrThrow(state, decision.linkedWorkItemId)
    : undefined;
  const linkedProject = linkedWorkItem
    ? getProjectOrThrow(state, linkedWorkItem.projectId)
    : undefined;
  if (linkedProject && linkedProject.workspaceId !== project.workspaceId) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Связанная задача принадлежит другой рабочей области.",
      { decisionId: decision.id, linkedWorkItemId: decision.linkedWorkItemId },
    );
  }
  if (decision.approvalRequestId) {
    const approval = state.workItemApprovalRequests.find(
      (candidate) => candidate.id === decision.approvalRequestId,
    );
    const approvalWorkItem = approval
      ? getWorkItemOrThrow(state, approval.workItemId)
      : undefined;
    const approvalProject = approvalWorkItem
      ? getProjectOrThrow(state, approvalWorkItem.projectId)
      : undefined;
    if (
      !approval ||
      approval.status === "PENDING" ||
      approvalProject?.workspaceId !== project.workspaceId ||
      (linkedWorkItem && approval.workItemId !== linkedWorkItem.id)
    ) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Решение ссылается на недоступное или незавершённое согласование.",
        { decisionId: decision.id, approvalRequestId: decision.approvalRequestId },
      );
    }
  }
  if (decision.supersedesDecisionId) {
    const previous = state.projectDecisions.find(
      (candidate) => candidate.id === decision.supersedesDecisionId,
    );
    if (
      !previous ||
      previous.id === decision.id ||
      previous.projectId !== decision.projectId ||
      previous.status !== "SUPERSEDED"
    ) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Связь замены решения проекта некорректна.",
        { decisionId: decision.id, supersedesDecisionId: decision.supersedesDecisionId },
      );
    }
  }
}

export function assertDomainStateIntegrity(state: DomainState): void {
  if (state.schemaVersion !== DOMAIN_SCHEMA_VERSION) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Версия локальных данных не поддерживается.",
    );
  }
  const currentUser = state.users.find((user) => user.id === state.currentUserId);
  if (
    !currentUser ||
    currentUser.status !== "ACTIVE" ||
    !state.workspaceMembers.some((member) => member.userId === currentUser.id)
  ) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Текущий пользователь отсутствует, неактивен или не состоит в рабочей области.",
    );
  }
  if (state.workspaces.length === 0 || state.teams.length === 0) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "В локальных данных отсутствует рабочая область или команда.",
    );
  }
  if (state.projects.length === 0) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "В локальных данных отсутствуют проекты.",
    );
  }
  if (state.notifications !== undefined && !Array.isArray(state.notifications)) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Коллекция уведомлений имеет некорректный формат.",
    );
  }
  if (!Array.isArray(state.savedWorkItemViews) || !Array.isArray(state.savedViewFavorites)) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Коллекции сохранённых видов имеют некорректный формат.",
    );
  }
  if (!Array.isArray(state.resourceBookings) || !Array.isArray(state.resourceAbsences)) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Коллекции планирования ресурсов имеют некорректный формат.",
    );
  }
  if (
    !Array.isArray(state.clientCompanies) ||
    !Array.isArray(state.projectBudgets) ||
    !Array.isArray(state.budgetServices)
  ) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Финансовые коллекции имеют некорректный формат.",
    );
  }
  if (
    !Array.isArray(state.workItemAttachments) ||
    !Array.isArray(state.workItemChecklists) ||
    !Array.isArray(state.workItemChecklistItems) ||
    !Array.isArray(state.workItemApprovalRequests) ||
    !Array.isArray(state.workItemApprovalResponses) ||
    !Array.isArray(state.projectDecisions)
  ) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "Коллекции совместной работы имеют некорректный формат.",
    );
  }
  const notifications = state.notifications ?? [];

  const collections: Array<{ name: string; ids: EntityId[] }> = [
    { name: "workspaces", ids: state.workspaces.map((item) => item.id) },
    { name: "users", ids: state.users.map((item) => item.id) },
    {
      name: "workspaceMembers",
      ids: state.workspaceMembers.map((item) => item.id),
    },
    { name: "teams", ids: state.teams.map((item) => item.id) },
    { name: "teamMembers", ids: state.teamMembers.map((item) => item.id) },
    { name: "projects", ids: state.projects.map((item) => item.id) },
    {
      name: "clientCompanies",
      ids: state.clientCompanies.map((item) => item.id),
    },
    {
      name: "projectBudgets",
      ids: state.projectBudgets.map((item) => item.id),
    },
    {
      name: "budgetServices",
      ids: state.budgetServices.map((item) => item.id),
    },
    { name: "stages", ids: state.stages.map((item) => item.id) },
    { name: "workItemTypes", ids: state.workItemTypes.map((item) => item.id) },
    {
      name: "workItemTypeSchemes",
      ids: state.workItemTypeSchemes.map((item) => item.id),
    },
    { name: "workflows", ids: state.workflows.map((item) => item.id) },
    {
      name: "workflowStatuses",
      ids: state.workflowStatuses.map((item) => item.id),
    },
    {
      name: "workflowTransitions",
      ids: state.workflowTransitions.map((item) => item.id),
    },
    {
      name: "workflowSchemes",
      ids: state.workflowSchemes.map((item) => item.id),
    },
    { name: "boardColumns", ids: state.boardColumns.map((item) => item.id) },
    { name: "workItems", ids: state.workItems.map((item) => item.id) },
    { name: "comments", ids: state.comments.map((item) => item.id) },
    { name: "worklogs", ids: state.worklogs.map((item) => item.id) },
    {
      name: "activityEvents",
      ids: state.activityEvents.map((item) => item.id),
    },
    { name: "notifications", ids: notifications.map((item) => item.id) },
    {
      name: "savedWorkItemViews",
      ids: state.savedWorkItemViews.map((item) => item.id),
    },
    {
      name: "savedViewFavorites",
      ids: state.savedViewFavorites.map((item) => item.id),
    },
    {
      name: "resourceBookings",
      ids: state.resourceBookings.map((item) => item.id),
    },
    {
      name: "resourceAbsences",
      ids: state.resourceAbsences.map((item) => item.id),
    },
    {
      name: "workItemAttachments",
      ids: state.workItemAttachments.map((item) => item.id),
    },
    {
      name: "workItemChecklists",
      ids: state.workItemChecklists.map((item) => item.id),
    },
    {
      name: "workItemChecklistItems",
      ids: state.workItemChecklistItems.map((item) => item.id),
    },
    {
      name: "workItemApprovalRequests",
      ids: state.workItemApprovalRequests.map((item) => item.id),
    },
    {
      name: "workItemApprovalResponses",
      ids: state.workItemApprovalResponses.map((item) => item.id),
    },
    {
      name: "projectDecisions",
      ids: state.projectDecisions.map((item) => item.id),
    },
  ];
  for (const collection of collections) {
    if (new Set(collection.ids).size !== collection.ids.length) {
      throw new DomainError(
        "CORRUPTED_STATE",
        `В коллекции ${collection.name} найдены повторяющиеся идентификаторы.`,
      );
    }
  }

  for (const user of state.users) {
    assertUserValid(state, user);
    if (!state.workspaceMembers.some((member) => member.userId === user.id)) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Пользователь не состоит ни в одной рабочей области.",
        { userId: user.id },
      );
    }
  }

  const workspaceMembershipKeys = new Set<string>();
  for (const member of state.workspaceMembers) {
    if (
      !state.workspaces.some((workspace) => workspace.id === member.workspaceId) ||
      !state.users.some((user) => user.id === member.userId)
    ) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Участник ссылается на отсутствующего пользователя или рабочую область.",
        { membershipId: member.id },
      );
    }
    if (!WORKSPACE_ROLES.includes(member.role)) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Роль участника рабочей области не поддерживается.",
        { membershipId: member.id, role: member.role },
      );
    }
    const membershipKey = `${member.workspaceId}:${member.userId}`;
    if (workspaceMembershipKeys.has(membershipKey)) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Пользователь не может дважды состоять в одной рабочей области.",
        { workspaceId: member.workspaceId, userId: member.userId },
      );
    }
    workspaceMembershipKeys.add(membershipKey);
  }

  for (const workspace of state.workspaces) {
    const hasActiveAdmin = state.workspaceMembers.some((member) => {
      if (member.workspaceId !== workspace.id || member.role !== "ADMIN") {
        return false;
      }
      return state.users.some(
        (user) => user.id === member.userId && user.status === "ACTIVE",
      );
    });
    if (!hasActiveAdmin) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "В рабочей области должен оставаться хотя бы один активный администратор.",
        { workspaceId: workspace.id },
      );
    }
    const bookingCount = state.resourceBookings.filter(
      (booking) => booking.workspaceId === workspace.id,
    ).length;
    const absenceCount = state.resourceAbsences.filter(
      (absence) => absence.workspaceId === workspace.id,
    ).length;
    const clientCompanyCount = state.clientCompanies.filter(
      (company) => company.workspaceId === workspace.id,
    ).length;
    const projectBudgetCount = state.projectBudgets.filter((budget) =>
      state.projects.some(
        (project) =>
          project.id === budget.projectId &&
          project.workspaceId === workspace.id,
      ),
    ).length;
    if (bookingCount > MAX_RESOURCE_BOOKINGS_PER_WORKSPACE) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Превышен лимит бронирований ресурсов рабочей области.",
        { workspaceId: workspace.id, bookingCount },
      );
    }
    if (absenceCount > MAX_RESOURCE_ABSENCES_PER_WORKSPACE) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Превышен лимит отсутствий ресурсов рабочей области.",
        { workspaceId: workspace.id, absenceCount },
      );
    }
    if (clientCompanyCount > MAX_CLIENT_COMPANIES_PER_WORKSPACE) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Превышен лимит компаний клиентов рабочей области.",
        { workspaceId: workspace.id, clientCompanyCount },
      );
    }
    if (projectBudgetCount > MAX_PROJECT_BUDGETS_PER_WORKSPACE) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Превышен лимит бюджетов проектов рабочей области.",
        { workspaceId: workspace.id, projectBudgetCount },
      );
    }
  }

  for (const view of state.savedWorkItemViews) {
    assertSavedWorkItemViewValid(state, view);
  }
  const favoriteKeys = new Set<string>();
  for (const favorite of state.savedViewFavorites) {
    const view = state.savedWorkItemViews.find(
      (candidate) => candidate.id === favorite.viewId,
    );
    const user = state.users.find((candidate) => candidate.id === favorite.userId);
    if (
      !view ||
      !user ||
      favorite.workspaceId !== view.workspaceId ||
      !state.workspaceMembers.some(
        (member) =>
          member.workspaceId === favorite.workspaceId &&
          member.userId === favorite.userId,
      ) ||
      (view.visibility === "PERSONAL" && view.ownerId !== favorite.userId)
    ) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Избранный сохранённый вид недоступен пользователю.",
        { favoriteId: favorite.id },
      );
    }
    const favoriteKey = `${favorite.viewId}:${favorite.userId}`;
    if (favoriteKeys.has(favoriteKey)) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Сохранённый вид не может быть добавлен в избранное дважды.",
        { viewId: favorite.viewId, userId: favorite.userId },
      );
    }
    favoriteKeys.add(favoriteKey);
  }

  for (const team of state.teams) {
    if (!state.workspaces.some((workspace) => workspace.id === team.workspaceId)) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Команда ссылается на отсутствующую рабочую область.",
        { teamId: team.id, workspaceId: team.workspaceId },
      );
    }
  }

  const teamMembershipKeys = new Set<string>();
  for (const member of state.teamMembers) {
    const team = state.teams.find((candidate) => candidate.id === member.teamId);
    if (
      !team ||
      !state.users.some((user) => user.id === member.userId) ||
      !state.workspaceMembers.some(
        (workspaceMember) =>
          workspaceMember.workspaceId === team.workspaceId &&
          workspaceMember.userId === member.userId,
      )
    ) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Участник команды должен состоять в рабочей области этой команды.",
        { teamMembershipId: member.id },
      );
    }
    const membershipKey = `${member.teamId}:${member.userId}`;
    if (teamMembershipKeys.has(membershipKey)) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Пользователь не может дважды состоять в одной команде.",
        { teamId: member.teamId, userId: member.userId },
      );
    }
    teamMembershipKeys.add(membershipKey);
  }

  for (const project of state.projects) {
    assertProjectValid(state, project);
  }
  for (const company of state.clientCompanies) {
    assertClientCompanyValid(state, company);
  }
  const budgetProjectIds = new Set<EntityId>();
  for (const budget of state.projectBudgets) {
    assertProjectBudgetValid(state, budget);
    if (budgetProjectIds.has(budget.projectId)) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "У проекта может быть только один бюджет.",
        { projectId: budget.projectId },
      );
    }
    budgetProjectIds.add(budget.projectId);
  }
  const activeServiceNameKeys = new Set<string>();
  for (const service of state.budgetServices) {
    assertBudgetServiceValid(state, service);
    if (!service.archivedAt) {
      const nameKey = `${service.projectBudgetId}:${service.name.toLocaleLowerCase("ru")}`;
      if (activeServiceNameKeys.has(nameKey)) {
        throw new DomainError(
          "CORRUPTED_STATE",
          "В бюджете проекта названия активных услуг должны быть уникальными.",
          { projectBudgetId: service.projectBudgetId, name: service.name },
        );
      }
      activeServiceNameKeys.add(nameKey);
    }
  }
  for (const budget of state.projectBudgets) {
    const budgetServices = state.budgetServices.filter(
      (service) => service.projectBudgetId === budget.id,
    );
    if (budgetServices.length > MAX_BUDGET_SERVICES_PER_PROJECT_BUDGET) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Превышен лимит услуг бюджета проекта.",
        { projectBudgetId: budget.id, serviceCount: budgetServices.length },
      );
    }
    const allocatedMinor = budgetServices
      .filter((service) => !service.archivedAt)
      .reduce((total, service) => total + (service.budgetMinor ?? 0), 0);
    if (!Number.isSafeInteger(allocatedMinor) || allocatedMinor > budget.budgetMinor) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Сумма бюджетов активных услуг превышает бюджет проекта.",
        { projectBudgetId: budget.id, allocatedMinor, budgetMinor: budget.budgetMinor },
      );
    }
  }
  for (const stage of state.stages) {
    assertStageValid(state, stage);
  }
  for (const item of state.workItems) {
    assertWorkItemPlacementValid(state, item);
  }
  for (const booking of state.resourceBookings) {
    assertResourceBookingValid(state, booking);
  }
  for (const absence of state.resourceAbsences) {
    assertResourceAbsenceValid(state, absence);
  }
  const attachmentStorageKeys = new Set<string>();
  for (const attachment of state.workItemAttachments) {
    assertWorkItemAttachmentValid(state, attachment);
    if (attachmentStorageKeys.has(attachment.storageKey)) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Ключ хранения вложения должен быть уникальным.",
        { storageKey: attachment.storageKey },
      );
    }
    attachmentStorageKeys.add(attachment.storageKey);
  }
  for (const workItem of state.workItems) {
    const attachments = state.workItemAttachments.filter(
      (attachment) => attachment.workItemId === workItem.id,
    );
    const totalAttachmentBytes = attachments.reduce(
      (total, attachment) => total + attachment.sizeBytes,
      0,
    );
    if (
      attachments.length > MAX_WORK_ITEM_ATTACHMENTS ||
      totalAttachmentBytes > MAX_WORK_ITEM_ATTACHMENTS_SIZE_BYTES
    ) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Для задачи превышён лимит количества или размера вложений.",
        {
          workItemId: workItem.id,
          attachmentCount: attachments.length,
          totalAttachmentBytes,
        },
      );
    }
  }

  for (const checklist of state.workItemChecklists) {
    assertWorkItemChecklistValid(state, checklist);
  }
  for (const checklistItem of state.workItemChecklistItems) {
    assertWorkItemChecklistItemValid(state, checklistItem);
  }
  for (const workItem of state.workItems) {
    const checklists = state.workItemChecklists.filter(
      (checklist) => checklist.workItemId === workItem.id,
    );
    const checklistIds = new Set(checklists.map((checklist) => checklist.id));
    const itemCount = state.workItemChecklistItems.filter((item) =>
      checklistIds.has(item.checklistId),
    ).length;
    if (
      checklists.length > MAX_WORK_ITEM_CHECKLISTS ||
      itemCount > MAX_WORK_ITEM_CHECKLIST_ITEMS_PER_WORK_ITEM
    ) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Для задачи превышён лимит чек-листов или их элементов.",
        { workItemId: workItem.id, checklistCount: checklists.length, itemCount },
      );
    }
  }
  for (const checklist of state.workItemChecklists) {
    const items = state.workItemChecklistItems
      .filter((item) => item.checklistId === checklist.id)
      .sort((left, right) => left.position - right.position);
    if (
      items.length > MAX_WORK_ITEM_CHECKLIST_ITEMS_PER_CHECKLIST ||
      items.some((item, index) => item.position !== index)
    ) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Позиции или количество элементов чек-листа некорректны.",
        { checklistId: checklist.id },
      );
    }
  }

  const pendingApprovalWorkItemIds = new Set<EntityId>();
  for (const request of state.workItemApprovalRequests) {
    if (request.status === "PENDING") {
      if (pendingApprovalWorkItemIds.has(request.workItemId)) {
        throw new DomainError(
          "CORRUPTED_STATE",
          "У задачи может быть только один ожидающий запрос согласования.",
          { workItemId: request.workItemId },
        );
      }
      pendingApprovalWorkItemIds.add(request.workItemId);
    }
  }
  const approvalResponseKeys = new Set<string>();
  for (const response of state.workItemApprovalResponses) {
    assertWorkItemApprovalResponseValid(state, response);
    const responseKey = `${response.approvalRequestId}:${response.approverId}`;
    if (approvalResponseKeys.has(responseKey)) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Согласующий может ответить на запрос только один раз.",
        {
          approvalRequestId: response.approvalRequestId,
          approverId: response.approverId,
        },
      );
    }
    approvalResponseKeys.add(responseKey);
  }
  for (const request of state.workItemApprovalRequests) {
    assertWorkItemApprovalRequestValid(state, request);
  }

  const supersededDecisionIds = new Set<EntityId>();
  for (const decision of state.projectDecisions) {
    assertProjectDecisionValid(state, decision);
    if (decision.supersedesDecisionId) {
      if (supersededDecisionIds.has(decision.supersedesDecisionId)) {
        throw new DomainError(
          "CORRUPTED_STATE",
          "Решение проекта нельзя заменить больше одного раза.",
          { supersedesDecisionId: decision.supersedesDecisionId },
        );
      }
      supersededDecisionIds.add(decision.supersedesDecisionId);
    }
  }
  for (const decision of state.projectDecisions) {
    if (
      (decision.status === "SUPERSEDED") !==
      supersededDecisionIds.has(decision.id)
    ) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Статус решения не соответствует журналу замен.",
        { decisionId: decision.id },
      );
    }
    const visited = new Set<EntityId>([decision.id]);
    let cursor = decision.supersedesDecisionId;
    while (cursor) {
      if (visited.has(cursor)) {
        throw new DomainError(
          "CORRUPTED_STATE",
          "Журнал решений содержит цикл замен.",
          { decisionId: decision.id },
        );
      }
      visited.add(cursor);
      cursor = state.projectDecisions.find(
        (candidate) => candidate.id === cursor,
      )?.supersedesDecisionId;
    }
  }
  for (const comment of state.comments) {
    getWorkItemOrThrow(state, comment.workItemId);
    if (!state.users.some((user) => user.id === comment.authorId)) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Автор комментария отсутствует в локальных данных.",
      );
    }
    if (!comment.body.trim()) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Комментарий не может быть пустым.",
        { commentId: comment.id },
      );
    }
    if (comment.parentCommentId) {
      const parent = state.comments.find(
        (candidate) => candidate.id === comment.parentCommentId,
      );
      if (
        !parent ||
        parent.workItemId !== comment.workItemId ||
        parent.parentCommentId
      ) {
        throw new DomainError(
          "CORRUPTED_STATE",
          "Ветка комментариев содержит недопустимую родительскую ссылку.",
          { commentId: comment.id, parentCommentId: comment.parentCommentId },
        );
      }
    }
    assertStoredCommentMentionsValid(state, comment);
  }
  const notificationCountByUser = new Map<EntityId, number>();
  for (const notification of notifications) {
    const workItem = getWorkItemOrThrow(state, notification.workItemId);
    const project = getProjectOrThrow(state, workItem.projectId);
    const recipient = state.users.find(
      (user) => user.id === notification.userId,
    );
    const actor = state.users.find((user) => user.id === notification.actorId);
    const recipientMembership = state.workspaceMembers.some(
      (member) =>
        member.workspaceId === project.workspaceId &&
        member.userId === notification.userId,
    );
    const actorMembership = state.workspaceMembers.some(
      (member) =>
        member.workspaceId === project.workspaceId &&
        member.userId === notification.actorId,
    );
    if (!recipient || !actor || !recipientMembership || !actorMembership) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Уведомление ссылается на недоступного участника задачи.",
        { notificationId: notification.id },
      );
    }
    if (!NOTIFICATION_KINDS.includes(notification.kind)) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Тип уведомления не поддерживается.",
        { notificationId: notification.id, kind: notification.kind },
      );
    }
    if (
      Number.isNaN(Date.parse(notification.createdAt)) ||
      Number.isNaN(Date.parse(notification.updatedAt)) ||
      Number.isNaN(Date.parse(notification.occurredAt)) ||
      (notification.readAt !== undefined &&
        Number.isNaN(Date.parse(notification.readAt)))
    ) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Уведомление содержит некорректную дату.",
        { notificationId: notification.id },
      );
    }
    if (notification.sourceCommentId) {
      const sourceComment = state.comments.find(
        (comment) => comment.id === notification.sourceCommentId,
      );
      if (!sourceComment || sourceComment.workItemId !== notification.workItemId) {
        throw new DomainError(
          "CORRUPTED_STATE",
          "Источник уведомления не принадлежит указанной задаче.",
          {
            notificationId: notification.id,
            sourceCommentId: notification.sourceCommentId,
          },
        );
      }
    }
    const nextCount = (notificationCountByUser.get(notification.userId) ?? 0) + 1;
    if (nextCount > 200) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Для пользователя сохранено больше 200 уведомлений.",
        { userId: notification.userId },
      );
    }
    notificationCountByUser.set(notification.userId, nextCount);
  }
  for (const worklog of state.worklogs) {
    getWorkItemOrThrow(state, worklog.workItemId);
    const project = getProjectOrThrow(state, worklog.projectId);
    assertPositiveInteger(worklog.durationMinutes, "Затраченное время");
    assertIsoDate(worklog.workDate, "Дата работы");
    if (
      !state.users.some((user) => user.id === worklog.authorId) ||
      !state.workspaceMembers.some(
        (member) =>
          member.userId === worklog.authorId &&
          member.workspaceId === project.workspaceId,
      )
    ) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Автор записи времени отсутствует в рабочей области проекта.",
        { worklogId: worklog.id, authorId: worklog.authorId },
      );
    }

    const snapshotValues = [
      worklog.billingModelSnapshot,
      worklog.currencyCodeSnapshot,
      worklog.billableRateMinorPerHourSnapshot,
      worklog.costRateMinorPerHourSnapshot,
    ];
    if (!worklog.budgetServiceId) {
      if (snapshotValues.some((value) => value !== undefined)) {
        throw new DomainError(
          "CORRUPTED_STATE",
          "Финансовый snapshot worklog требует ссылку на услугу.",
          { worklogId: worklog.id },
        );
      }
      continue;
    }

    const service = state.budgetServices.find(
      (candidate) => candidate.id === worklog.budgetServiceId,
    );
    const budget = service
      ? state.projectBudgets.find(
          (candidate) => candidate.id === service.projectBudgetId,
        )
      : undefined;
    if (!service || !budget || budget.projectId !== worklog.projectId) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Финансовый snapshot worklog ссылается на услугу другого проекта.",
        { worklogId: worklog.id, budgetServiceId: worklog.budgetServiceId },
      );
    }
    if (
      worklog.billingModelSnapshot === undefined ||
      !BILLING_MODELS.includes(worklog.billingModelSnapshot) ||
      worklog.currencyCodeSnapshot === undefined ||
      !CURRENCY_CODES.includes(worklog.currencyCodeSnapshot) ||
      worklog.costRateMinorPerHourSnapshot === undefined
    ) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Финансовый snapshot worklog неполон.",
        { worklogId: worklog.id },
      );
    }
    if (worklog.billingModelSnapshot !== service.billingModel) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Модель биллинга услуги не может отличаться от сохранённого worklog snapshot.",
        {
          worklogId: worklog.id,
          budgetServiceId: service.id,
          serviceBillingModel: service.billingModel,
          snapshotBillingModel: worklog.billingModelSnapshot,
        },
      );
    }
    assertFinancialMinorUnits(
      worklog.costRateMinorPerHourSnapshot,
      "Snapshot себестоимости",
      MAX_RATE_MINOR_PER_HOUR,
    );
    assertFinancialMinorUnits(
      worklog.billableRateMinorPerHourSnapshot,
      "Snapshot ставки продажи",
      MAX_RATE_MINOR_PER_HOUR,
    );
    if (
      (worklog.billingModelSnapshot === "TIME_AND_MATERIALS") !==
      (worklog.billableRateMinorPerHourSnapshot !== undefined)
    ) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Snapshot ставки продажи не соответствует модели биллинга.",
        { worklogId: worklog.id },
      );
    }
  }

  const activeTimerUserIds = state.activeTimers.map((timer) => timer.userId);
  if (new Set(activeTimerUserIds).size !== activeTimerUserIds.length) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "У пользователя может быть только один активный таймер.",
    );
  }
  for (const timer of state.activeTimers) {
    const workItem = getWorkItemOrThrow(state, timer.workItemId);
    const project = getProjectOrThrow(state, workItem.projectId);
    if (
      !state.users.some(
        (user) => user.id === timer.userId && user.status === "ACTIVE",
      ) ||
      !state.workspaceMembers.some(
        (member) =>
          member.userId === timer.userId &&
          member.workspaceId === project.workspaceId,
      )
    ) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Активный таймер принадлежит недоступному пользователю.",
        { userId: timer.userId, workItemId: timer.workItemId },
      );
    }
    if (Number.isNaN(Date.parse(timer.startedAt))) {
      throw new DomainError(
        "CORRUPTED_STATE",
        "Активный таймер содержит некорректное время запуска.",
        { userId: timer.userId, startedAt: timer.startedAt },
      );
    }
  }
}
