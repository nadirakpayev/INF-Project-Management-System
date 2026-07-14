import type {
  BillingModel,
  BudgetService,
  ClientCompany,
  CurrencyCode,
  DomainState,
  EntityId,
  IsoDate,
  IsoDateTime,
  Project,
  ProjectBudget,
  ResourceBooking,
  WorkItem,
  Worklog,
} from "../../domain/types";

/**
 * Financial calculations only need this bounded, read-only slice of state.
 * Keeping it explicit makes the model easy to exercise without a repository.
 */
export type FinancialDomainState = Pick<
  DomainState,
  | "projects"
  | "clientCompanies"
  | "projectBudgets"
  | "budgetServices"
  | "worklogs"
  | "workItems"
  | "resourceBookings"
  | "workflowStatuses"
>;

export interface FinancialCurrencyGroup {
  currencyCode: CurrencyCode;
  budgetMinor: number;
  actualRevenueMinor: number;
  actualCostMinor: number;
  actualMarginMinor: number;
  actualMarginPercent: number | null;
  forecastRevenueMinor: number;
  forecastCostMinor: number;
  forecastMarginMinor: number;
  forecastMarginPercent: number | null;
  tentativeUpsideRevenueMinor: number;
  tentativeUpsideCostMinor: number;
  tentativeUpsideMarginMinor: number;
}

export interface ServiceFinancialRow {
  serviceId: EntityId;
  name: string;
  billingModel: BillingModel;
  archivedAt?: IsoDateTime;
  currencyCode: CurrencyCode;
  budgetMinor: number;
  assignedWorkItemCount: number;
  completedWorkItemCount: number;
  remainingEstimateMinutes: number;
  deliveryProgress: number;
  actualMinutes: number;
  confirmedFutureMinutes: number;
  tentativeFutureMinutes: number;
  unpricedActualMinutes: number;
  actualRevenueMinor: number;
  actualCostMinor: number;
  actualMarginMinor: number;
  actualMarginPercent: number | null;
  forecastRevenueMinor: number;
  forecastCostMinor: number;
  forecastMarginMinor: number;
  forecastMarginPercent: number | null;
  tentativeUpsideRevenueMinor: number;
  tentativeUpsideCostMinor: number;
  tentativeUpsideMarginMinor: number;
}

export interface UnclassifiedFinancials {
  actualMinutes: number;
  unpricedActualMinutes: number;
  confirmedFutureMinutes: number;
  tentativeFutureMinutes: number;
  /** Historical snapshot amounts that remain auditable by their own currency. */
  actualAmounts: Array<{
    currencyCode: CurrencyCode;
    actualRevenueMinor: number;
    actualCostMinor: number;
  }>;
}

export interface ProjectFinancialSummary {
  projectId: EntityId;
  project: Project;
  budget?: ProjectBudget;
  clientCompany?: ClientCompany;
  currencyCode?: CurrencyCode;
  serviceRows: ServiceFinancialRow[];
  amountGroups: FinancialCurrencyGroup[];
  primaryAmounts?: FinancialCurrencyGroup;
  unclassified: UnclassifiedFinancials;
  actualMinutes: number;
  actualBillableMinutes: number;
  confirmedFutureMinutes: number;
  tentativeFutureMinutes: number;
  actualUtilizationPercent: number | null;
}

export interface BuildProjectFinancialSummaryInput {
  state: FinancialDomainState;
  projectId: EntityId;
  /** Actuals include worklogs dated on or before this date. */
  asOf: IsoDate;
}

export interface PortfolioCurrencyGroup extends FinancialCurrencyGroup {
  projectIds: EntityId[];
  projectCount: number;
}

export interface UnbudgetedPortfolioBucket {
  projectIds: EntityId[];
  projectCount: number;
  actualMinutes: number;
  confirmedFutureMinutes: number;
  tentativeFutureMinutes: number;
  amountGroups: Array<{
    currencyCode: CurrencyCode;
    actualRevenueMinor: number;
    actualCostMinor: number;
  }>;
}

export interface FinancialPortfolio {
  asOf: IsoDate;
  currencyGroups: PortfolioCurrencyGroup[];
  unbudgeted: UnbudgetedPortfolioBucket;
  /** Reusable rows for portfolio drill-downs; callers must not recalculate them. */
  projectSummaries: ProjectFinancialSummary[];
}

export interface BuildFinancialPortfolioInput {
  state: FinancialDomainState;
  asOf: IsoDate;
  /** Omit to include every non-archived project. */
  projectIds?: EntityId[];
}

interface MutableCurrencyGroup {
  currencyCode: CurrencyCode;
  budgetMinor: number;
  actualRevenueMinor: number;
  actualCostMinor: number;
  forecastRevenueMinor: number;
  forecastCostMinor: number;
  tentativeUpsideRevenueMinor: number;
  tentativeUpsideCostMinor: number;
}

interface FinancialIndexes {
  projectById: Map<EntityId, Project>;
  budgetByProjectId: Map<EntityId, ProjectBudget>;
  clientCompanyById: Map<EntityId, ClientCompany>;
  servicesByBudgetId: Map<EntityId, BudgetService[]>;
  worklogsByProjectId: Map<EntityId, Worklog[]>;
  workItemsByProjectId: Map<EntityId, WorkItem[]>;
  bookingsByProjectId: Map<EntityId, ResourceBooking[]>;
  doneStatusIds: Set<EntityId>;
}

const MONEY_FORMATTERS = new Map<CurrencyCode, Intl.NumberFormat>();
const HOURS_FORMATTER = new Intl.NumberFormat("ru-RU", {
  maximumFractionDigits: 1,
  minimumFractionDigits: 0,
});
const PERCENT_FORMATTER = new Intl.NumberFormat("ru-RU", {
  maximumFractionDigits: 1,
  minimumFractionDigits: 0,
});
const DAY_MS = 86_400_000;

function addToIndex<K, V>(index: Map<K, V[]>, key: K, value: V): void {
  const values = index.get(key);
  if (values) values.push(value);
  else index.set(key, [value]);
}

function createFinancialIndexes(state: FinancialDomainState): FinancialIndexes {
  const projectById = new Map<EntityId, Project>();
  for (const project of state.projects) projectById.set(project.id, project);

  const budgetByProjectId = new Map<EntityId, ProjectBudget>();
  for (const budget of state.projectBudgets) {
    // Domain invariants allow one budget per project. Keep Array.find semantics
    // for defensive reads of legacy state by retaining the first record.
    if (!budgetByProjectId.has(budget.projectId)) {
      budgetByProjectId.set(budget.projectId, budget);
    }
  }

  const clientCompanyById = new Map<EntityId, ClientCompany>();
  for (const company of state.clientCompanies) {
    clientCompanyById.set(company.id, company);
  }

  const servicesByBudgetId = new Map<EntityId, BudgetService[]>();
  for (const service of state.budgetServices) {
    addToIndex(servicesByBudgetId, service.projectBudgetId, service);
  }

  const worklogsByProjectId = new Map<EntityId, Worklog[]>();
  for (const worklog of state.worklogs) {
    addToIndex(worklogsByProjectId, worklog.projectId, worklog);
  }

  const workItemsByProjectId = new Map<EntityId, WorkItem[]>();
  for (const workItem of state.workItems) {
    addToIndex(workItemsByProjectId, workItem.projectId, workItem);
  }

  const bookingsByProjectId = new Map<EntityId, ResourceBooking[]>();
  for (const booking of state.resourceBookings) {
    addToIndex(bookingsByProjectId, booking.projectId, booking);
  }

  return {
    projectById,
    budgetByProjectId,
    clientCompanyById,
    servicesByBudgetId,
    worklogsByProjectId,
    workItemsByProjectId,
    bookingsByProjectId,
    doneStatusIds: new Set(
      state.workflowStatuses
        .filter((status) => status.category === "DONE")
        .map((status) => status.id),
    ),
  };
}

function nonNegativeInteger(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) return 0;
  const normalized = Math.max(0, Math.round(value));
  if (!Number.isSafeInteger(normalized)) {
    throw new RangeError("Финансовый расчёт вышел за безопасный диапазон целых чисел.");
  }
  return normalized;
}

function addSafeIntegers(left: number, right: number): number {
  const result = left + right;
  if (
    !Number.isSafeInteger(left) ||
    !Number.isSafeInteger(right) ||
    !Number.isSafeInteger(result)
  ) {
    throw new RangeError("Финансовый расчёт вышел за безопасный диапазон целых чисел.");
  }
  return result;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Integer minor units are rounded once at the worklog/booking boundary. */
export function minorFromMinutesAtHourlyRate(
  minutes: number,
  rateMinorPerHour: number | undefined,
): number {
  if (rateMinorPerHour === undefined) return 0;
  const safeMinutes = nonNegativeInteger(minutes);
  const safeRate = nonNegativeInteger(rateMinorPerHour);
  const rounded =
    (BigInt(safeMinutes) * BigInt(safeRate) + 30n) / 60n;
  if (rounded > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new RangeError("Денежная сумма вышла за безопасный диапазон целых чисел.");
  }
  return Number(rounded);
}

export function calculateMarginMinor(
  revenueMinor: number,
  costMinor: number,
): number {
  const revenue = Math.round(revenueMinor);
  const cost = Math.round(costMinor);
  if (!Number.isSafeInteger(revenue) || !Number.isSafeInteger(cost)) {
    throw new RangeError("Денежная сумма вышла за безопасный диапазон целых чисел.");
  }
  const result = revenue - cost;
  if (!Number.isSafeInteger(result)) {
    throw new RangeError("Маржа вышла за безопасный диапазон целых чисел.");
  }
  return result;
}

/** A zero-revenue margin percentage is undefined and represented as null. */
export function calculateMarginPercent(
  revenueMinor: number,
  costMinor: number,
): number | null {
  if (revenueMinor === 0) return null;
  return ((revenueMinor - costMinor) / Math.abs(revenueMinor)) * 100;
}

/** Billable time means time assigned to a Fixed or T&M active service. */
export function calculateUtilizationPercent(
  billableMinutes: number,
  totalMinutes: number,
): number | null {
  if (totalMinutes <= 0) return null;
  return clamp((billableMinutes / totalMinutes) * 100, 0, 100);
}

export function formatMoneyMinor(
  valueMinor: number,
  currencyCode: CurrencyCode,
): string {
  let formatter = MONEY_FORMATTERS.get(currencyCode);
  if (!formatter) {
    formatter = new Intl.NumberFormat("ru-RU", {
      style: "currency",
      currency: currencyCode,
      currencyDisplay: "symbol",
      minimumFractionDigits: 0,
      maximumFractionDigits: 2,
    });
    MONEY_FORMATTERS.set(currencyCode, formatter);
  }
  return formatter.format(valueMinor / 100);
}

export function formatHours(minutes: number): string {
  return `${HOURS_FORMATTER.format(nonNegativeInteger(minutes) / 60)} ч`;
}

export function formatPercent(value: number | null): string {
  return value === null ? "—" : `${PERCENT_FORMATTER.format(value)} %`;
}

function isoDateDay(value: IsoDate): number | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return undefined;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const instant = Date.UTC(year, month - 1, day);
  const parsed = new Date(instant);
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return undefined;
  }
  return Math.floor(instant / DAY_MS);
}

/**
 * A booking is split evenly over every calendar day in its inclusive range.
 * Actuals are closed through `asOf`, therefore the forecast window starts on
 * the following calendar day. The returned value belongs to dates `> asOf`;
 * this deliberately avoids counting both actuals and a full plan for today.
 */
export function getFutureBookingMinutes(
  booking: Pick<
    ResourceBooking,
    "startDate" | "endDate" | "totalMinutes"
  >,
  asOf: IsoDate,
): number {
  const startDay = isoDateDay(booking.startDate);
  const endDay = isoDateDay(booking.endDate);
  const asOfDay = isoDateDay(asOf);
  const totalMinutes = nonNegativeInteger(booking.totalMinutes);
  if (
    startDay === undefined ||
    endDay === undefined ||
    asOfDay === undefined ||
    endDay < startDay ||
    totalMinutes === 0 ||
    asOfDay >= endDay
  ) {
    return 0;
  }

  const dayCount = endDay - startDay + 1;
  const includedOffset = Math.max(0, asOfDay + 1 - startDay);
  const includedDays = dayCount - includedOffset;
  const baseMinutes = Math.floor(totalMinutes / dayCount);
  const remainder = totalMinutes % dayCount;
  const includedRemainder = Math.max(0, remainder - includedOffset);
  return baseMinutes * includedDays + includedRemainder;
}

function isCompletedWorkItem(
  doneStatusIds: ReadonlySet<EntityId>,
  workItem: WorkItem,
): boolean {
  if (workItem.completedAt) return true;
  return doneStatusIds.has(workItem.statusId);
}

/**
 * Fixed-price earned value follows delivery progress:
 * actual minutes / (actual minutes + remaining estimates). When there is no
 * denominator, a non-empty set of entirely completed assigned tasks means 100%.
 */
export function calculateFixedDeliveryProgress(
  actualMinutes: number,
  assignedWorkItems: readonly WorkItem[],
  isCompleted: (workItem: WorkItem) => boolean,
): number {
  const safeActualMinutes = nonNegativeInteger(actualMinutes);
  const remainingEstimateMinutes = assignedWorkItems.reduce(
    (sum, workItem) =>
      addSafeIntegers(
        sum,
        nonNegativeInteger(workItem.remainingEstimateMinutes),
      ),
    0,
  );
  const denominator = addSafeIntegers(
    safeActualMinutes,
    remainingEstimateMinutes,
  );
  if (denominator > 0) {
    return clamp(safeActualMinutes / denominator, 0, 1);
  }
  return assignedWorkItems.length > 0 && assignedWorkItems.every(isCompleted)
    ? 1
    : 0;
}

function emptyMutableCurrencyGroup(
  currencyCode: CurrencyCode,
): MutableCurrencyGroup {
  return {
    currencyCode,
    budgetMinor: 0,
    actualRevenueMinor: 0,
    actualCostMinor: 0,
    forecastRevenueMinor: 0,
    forecastCostMinor: 0,
    tentativeUpsideRevenueMinor: 0,
    tentativeUpsideCostMinor: 0,
  };
}

function finalizeCurrencyGroup(
  group: MutableCurrencyGroup,
): FinancialCurrencyGroup {
  const actualMarginMinor = calculateMarginMinor(
    group.actualRevenueMinor,
    group.actualCostMinor,
  );
  const forecastMarginMinor = calculateMarginMinor(
    group.forecastRevenueMinor,
    group.forecastCostMinor,
  );
  return {
    ...group,
    actualMarginMinor,
    actualMarginPercent: calculateMarginPercent(
      group.actualRevenueMinor,
      group.actualCostMinor,
    ),
    forecastMarginMinor,
    forecastMarginPercent: calculateMarginPercent(
      group.forecastRevenueMinor,
      group.forecastCostMinor,
    ),
    tentativeUpsideMarginMinor: calculateMarginMinor(
      group.tentativeUpsideRevenueMinor,
      group.tentativeUpsideCostMinor,
    ),
  };
}

function isWorklogUnpriced(worklog: Worklog): boolean {
  if (
    worklog.currencyCodeSnapshot === undefined ||
    worklog.billingModelSnapshot === undefined ||
    worklog.costRateMinorPerHourSnapshot === undefined
  ) {
    return true;
  }
  return (
    worklog.billingModelSnapshot === "TIME_AND_MATERIALS" &&
    worklog.billableRateMinorPerHourSnapshot === undefined
  );
}

function getSnapshotActualAmounts(worklog: Worklog): {
  revenueMinor: number;
  costMinor: number;
} {
  return {
    revenueMinor:
      worklog.billingModelSnapshot === "TIME_AND_MATERIALS"
        ? minorFromMinutesAtHourlyRate(
            worklog.durationMinutes,
            worklog.billableRateMinorPerHourSnapshot,
          )
        : 0,
    costMinor: minorFromMinutesAtHourlyRate(
      worklog.durationMinutes,
      worklog.costRateMinorPerHourSnapshot,
    ),
  };
}

function buildServiceRow(
  budget: ProjectBudget,
  service: BudgetService,
  asOf: IsoDate,
  assignedWorkItems: readonly WorkItem[],
  serviceWorklogs: readonly Worklog[],
  serviceBookings: readonly ResourceBooking[],
  doneStatusIds: ReadonlySet<EntityId>,
): ServiceFinancialRow {
  const actualMinutes = serviceWorklogs.reduce(
    (sum, worklog) =>
      addSafeIntegers(sum, nonNegativeInteger(worklog.durationMinutes)),
    0,
  );
  const hasFixedHistory = serviceWorklogs.some(
    (worklog) => worklog.billingModelSnapshot === "FIXED",
  );
  const fixedActualMinutes = serviceWorklogs.reduce(
    (sum, worklog) =>
      worklog.billingModelSnapshot === "FIXED"
        ? addSafeIntegers(sum, nonNegativeInteger(worklog.durationMinutes))
        : sum,
    0,
  );
  const remainingEstimateMinutes = assignedWorkItems.reduce(
    (sum, workItem) =>
      addSafeIntegers(
        sum,
        nonNegativeInteger(workItem.remainingEstimateMinutes),
      ),
    0,
  );
  const hasFixedComponent = service.billingModel === "FIXED" || hasFixedHistory;
  const deliveryProgress = hasFixedComponent
    ? calculateFixedDeliveryProgress(
        fixedActualMinutes,
        assignedWorkItems,
        (workItem) => isCompletedWorkItem(doneStatusIds, workItem),
      )
    : 0;
  const actualCostMinor = serviceWorklogs.reduce((sum, worklog) => {
    if (worklog.currencyCodeSnapshot !== budget.currencyCode) return sum;
    return addSafeIntegers(
      sum,
      getSnapshotActualAmounts(worklog).costMinor,
    );
  }, 0);
  const timeAndMaterialsRevenueMinor = serviceWorklogs.reduce(
    (sum, worklog) => {
      if (worklog.currencyCodeSnapshot !== budget.currencyCode) return sum;
      return addSafeIntegers(
        sum,
        getSnapshotActualAmounts(worklog).revenueMinor,
      );
    },
    0,
  );
  const serviceBudgetMinor = nonNegativeInteger(service.budgetMinor);
  const fixedEarnedRevenueMinor = hasFixedComponent
    ? Math.round(serviceBudgetMinor * deliveryProgress)
    : 0;
  const actualRevenueMinor = addSafeIntegers(
    timeAndMaterialsRevenueMinor,
    fixedEarnedRevenueMinor,
  );
  const bookings = service.archivedAt ? [] : serviceBookings;
  const confirmedFutureMinutes = bookings.reduce(
    (sum, booking) =>
      booking.status === "CONFIRMED"
        ? addSafeIntegers(sum, getFutureBookingMinutes(booking, asOf))
        : sum,
    0,
  );
  const tentativeFutureMinutes = bookings.reduce(
    (sum, booking) =>
      booking.status === "TENTATIVE"
        ? addSafeIntegers(sum, getFutureBookingMinutes(booking, asOf))
        : sum,
    0,
  );
  const confirmedFutureRevenueMinor =
    service.billingModel === "TIME_AND_MATERIALS"
      ? minorFromMinutesAtHourlyRate(
          confirmedFutureMinutes,
          service.billableRateMinorPerHour,
        )
      : 0;
  const confirmedFutureCostMinor = minorFromMinutesAtHourlyRate(
    confirmedFutureMinutes,
    service.costRateMinorPerHour,
  );
  const forecastRevenueMinor = service.archivedAt
    ? actualRevenueMinor
    : service.billingModel === "FIXED"
      ? addSafeIntegers(timeAndMaterialsRevenueMinor, serviceBudgetMinor)
      : service.billingModel === "TIME_AND_MATERIALS"
        ? addSafeIntegers(actualRevenueMinor, confirmedFutureRevenueMinor)
        : actualRevenueMinor;
  const forecastCostMinor = addSafeIntegers(
    actualCostMinor,
    confirmedFutureCostMinor,
  );
  const tentativeUpsideRevenueMinor =
    service.billingModel === "TIME_AND_MATERIALS"
      ? minorFromMinutesAtHourlyRate(
          tentativeFutureMinutes,
          service.billableRateMinorPerHour,
        )
      : 0;
  const tentativeUpsideCostMinor = minorFromMinutesAtHourlyRate(
    tentativeFutureMinutes,
    service.costRateMinorPerHour,
  );

  return {
    serviceId: service.id,
    name: service.name,
    billingModel: service.billingModel,
    archivedAt: service.archivedAt,
    currencyCode: budget.currencyCode,
    budgetMinor: serviceBudgetMinor,
    assignedWorkItemCount: assignedWorkItems.length,
    completedWorkItemCount: assignedWorkItems.filter((workItem) =>
      isCompletedWorkItem(doneStatusIds, workItem),
    ).length,
    remainingEstimateMinutes,
    deliveryProgress,
    actualMinutes,
    confirmedFutureMinutes,
    tentativeFutureMinutes,
    unpricedActualMinutes: serviceWorklogs.reduce(
      (sum, worklog) =>
        isWorklogUnpriced(worklog)
          ? addSafeIntegers(
              sum,
              nonNegativeInteger(worklog.durationMinutes),
            )
          : sum,
      0,
    ),
    actualRevenueMinor,
    actualCostMinor,
    actualMarginMinor: calculateMarginMinor(actualRevenueMinor, actualCostMinor),
    actualMarginPercent: calculateMarginPercent(
      actualRevenueMinor,
      actualCostMinor,
    ),
    forecastRevenueMinor,
    forecastCostMinor,
    forecastMarginMinor: calculateMarginMinor(
      forecastRevenueMinor,
      forecastCostMinor,
    ),
    forecastMarginPercent: calculateMarginPercent(
      forecastRevenueMinor,
      forecastCostMinor,
    ),
    tentativeUpsideRevenueMinor,
    tentativeUpsideCostMinor,
    tentativeUpsideMarginMinor: calculateMarginMinor(
      tentativeUpsideRevenueMinor,
      tentativeUpsideCostMinor,
    ),
  };
}

function addRowToCurrencyGroup(
  group: MutableCurrencyGroup,
  row: ServiceFinancialRow,
): void {
  group.actualRevenueMinor = addSafeIntegers(
    group.actualRevenueMinor,
    row.actualRevenueMinor,
  );
  group.actualCostMinor = addSafeIntegers(
    group.actualCostMinor,
    row.actualCostMinor,
  );
  group.forecastRevenueMinor = addSafeIntegers(
    group.forecastRevenueMinor,
    row.forecastRevenueMinor,
  );
  group.forecastCostMinor = addSafeIntegers(
    group.forecastCostMinor,
    row.forecastCostMinor,
  );
  group.tentativeUpsideRevenueMinor = addSafeIntegers(
    group.tentativeUpsideRevenueMinor,
    row.tentativeUpsideRevenueMinor,
  );
  group.tentativeUpsideCostMinor = addSafeIntegers(
    group.tentativeUpsideCostMinor,
    row.tentativeUpsideCostMinor,
  );
}

function addResidualActual(
  groups: Map<CurrencyCode, MutableCurrencyGroup>,
  worklog: Worklog,
): void {
  const currencyCode = worklog.currencyCodeSnapshot;
  if (!currencyCode) return;
  const amounts = getSnapshotActualAmounts(worklog);
  const group =
    groups.get(currencyCode) ?? emptyMutableCurrencyGroup(currencyCode);
  group.actualRevenueMinor = addSafeIntegers(
    group.actualRevenueMinor,
    amounts.revenueMinor,
  );
  group.actualCostMinor = addSafeIntegers(
    group.actualCostMinor,
    amounts.costMinor,
  );
  group.forecastRevenueMinor = addSafeIntegers(
    group.forecastRevenueMinor,
    amounts.revenueMinor,
  );
  group.forecastCostMinor = addSafeIntegers(
    group.forecastCostMinor,
    amounts.costMinor,
  );
  groups.set(currencyCode, group);
}

function buildProjectFinancialSummaryFromIndexes(
  indexes: FinancialIndexes,
  projectId: EntityId,
  asOf: IsoDate,
): ProjectFinancialSummary {
  const project = indexes.projectById.get(projectId);
  if (!project) {
    throw new Error(`Проект ${projectId} не найден.`);
  }
  const budget = indexes.budgetByProjectId.get(projectId);
  const clientCompany = budget?.clientCompanyId
    ? indexes.clientCompanyById.get(budget.clientCompanyId)
    : undefined;
  const budgetServices = budget
    ? (indexes.servicesByBudgetId.get(budget.id) ?? [])
    : [];
  const activeServices = budgetServices.filter((service) => !service.archivedAt);
  const activeServiceById = new Map(
    activeServices.map((service) => [service.id, service]),
  );
  const reportedServiceById = new Map(
    budgetServices.map((service) => [service.id, service]),
  );
  const actualWorklogs = (indexes.worklogsByProjectId.get(projectId) ?? []).filter(
    (worklog) => worklog.workDate <= asOf,
  );
  const projectBookings = indexes.bookingsByProjectId.get(projectId) ?? [];
  const workItemsByServiceId = new Map<EntityId, WorkItem[]>();
  for (const workItem of indexes.workItemsByProjectId.get(projectId) ?? []) {
    if (workItem.budgetServiceId && !workItem.archivedAt) {
      addToIndex(workItemsByServiceId, workItem.budgetServiceId, workItem);
    }
  }
  const worklogsByServiceId = new Map<EntityId, Worklog[]>();
  for (const worklog of actualWorklogs) {
    if (worklog.budgetServiceId) {
      addToIndex(worklogsByServiceId, worklog.budgetServiceId, worklog);
    }
  }
  const bookingsByServiceId = new Map<EntityId, ResourceBooking[]>();
  for (const booking of projectBookings) {
    if (booking.budgetServiceId) {
      addToIndex(bookingsByServiceId, booking.budgetServiceId, booking);
    }
  }
  const serviceRows = budget
    ? budgetServices
        .map((service) =>
          buildServiceRow(
            budget,
            service,
            asOf,
            workItemsByServiceId.get(service.id) ?? [],
            worklogsByServiceId.get(service.id) ?? [],
            bookingsByServiceId.get(service.id) ?? [],
            indexes.doneStatusIds,
          ),
        )
        .sort((left, right) => {
          if (Boolean(left.archivedAt) !== Boolean(right.archivedAt)) {
            return left.archivedAt ? 1 : -1;
          }
          return left.name.localeCompare(right.name, "ru", {
            sensitivity: "base",
          });
        })
    : [];
  const groups = new Map<CurrencyCode, MutableCurrencyGroup>();
  if (budget) {
    const primary = emptyMutableCurrencyGroup(budget.currencyCode);
    primary.budgetMinor = nonNegativeInteger(budget.budgetMinor);
    for (const row of serviceRows) addRowToCurrencyGroup(primary, row);
    groups.set(budget.currencyCode, primary);
  }

  let unclassifiedActualMinutes = 0;
  let unclassifiedUnpricedMinutes = 0;
  const unclassifiedActualAmounts = new Map<
    CurrencyCode,
    { revenueMinor: number; costMinor: number }
  >();

  for (const worklog of actualWorklogs) {
    const reportedService = worklog.budgetServiceId
      ? reportedServiceById.get(worklog.budgetServiceId)
      : undefined;
    const hasPrimaryCurrency =
      reportedService !== undefined &&
      budget !== undefined &&
      worklog.currencyCodeSnapshot === budget.currencyCode;
    if (!hasPrimaryCurrency) addResidualActual(groups, worklog);
    if (reportedService) continue;

    unclassifiedActualMinutes = addSafeIntegers(
      unclassifiedActualMinutes,
      nonNegativeInteger(worklog.durationMinutes),
    );
    if (isWorklogUnpriced(worklog)) {
      unclassifiedUnpricedMinutes = addSafeIntegers(
        unclassifiedUnpricedMinutes,
        nonNegativeInteger(worklog.durationMinutes),
      );
    }
    if (worklog.currencyCodeSnapshot) {
      const amounts = getSnapshotActualAmounts(worklog);
      const current = unclassifiedActualAmounts.get(
        worklog.currencyCodeSnapshot,
      ) ?? { revenueMinor: 0, costMinor: 0 };
      current.revenueMinor = addSafeIntegers(
        current.revenueMinor,
        amounts.revenueMinor,
      );
      current.costMinor = addSafeIntegers(
        current.costMinor,
        amounts.costMinor,
      );
      unclassifiedActualAmounts.set(worklog.currencyCodeSnapshot, current);
    }
  }

  let unclassifiedConfirmedFutureMinutes = 0;
  let unclassifiedTentativeFutureMinutes = 0;
  for (const booking of projectBookings) {
    const futureMinutes = getFutureBookingMinutes(booking, asOf);
    if (
      futureMinutes === 0 ||
      (booking.budgetServiceId &&
        activeServiceById.has(booking.budgetServiceId))
    ) {
      continue;
    }
    if (booking.status === "CONFIRMED") {
      unclassifiedConfirmedFutureMinutes = addSafeIntegers(
        unclassifiedConfirmedFutureMinutes,
        futureMinutes,
      );
    } else {
      unclassifiedTentativeFutureMinutes = addSafeIntegers(
        unclassifiedTentativeFutureMinutes,
        futureMinutes,
      );
    }
  }

  const amountGroups = [...groups.values()]
    .map(finalizeCurrencyGroup)
    .sort((left, right) =>
      left.currencyCode.localeCompare(right.currencyCode),
    );
  const actualMinutes = actualWorklogs.reduce(
    (sum, worklog) =>
      addSafeIntegers(sum, nonNegativeInteger(worklog.durationMinutes)),
    0,
  );
  const actualBillableMinutes = actualWorklogs.reduce((sum, worklog) => {
    return worklog.billingModelSnapshot !== undefined &&
      worklog.billingModelSnapshot !== "NON_BILLABLE"
      ? addSafeIntegers(sum, nonNegativeInteger(worklog.durationMinutes))
      : sum;
  }, 0);
  const confirmedFutureMinutes = addSafeIntegers(
    serviceRows.reduce(
      (sum, row) => addSafeIntegers(sum, row.confirmedFutureMinutes),
      0,
    ),
    unclassifiedConfirmedFutureMinutes,
  );
  const tentativeFutureMinutes = addSafeIntegers(
    serviceRows.reduce(
      (sum, row) => addSafeIntegers(sum, row.tentativeFutureMinutes),
      0,
    ),
    unclassifiedTentativeFutureMinutes,
  );

  return {
    projectId,
    project,
    budget,
    clientCompany,
    currencyCode: budget?.currencyCode,
    serviceRows,
    amountGroups,
    primaryAmounts: budget
      ? amountGroups.find(
          (group) => group.currencyCode === budget.currencyCode,
        )
      : undefined,
    unclassified: {
      actualMinutes: unclassifiedActualMinutes,
      unpricedActualMinutes: unclassifiedUnpricedMinutes,
      confirmedFutureMinutes: unclassifiedConfirmedFutureMinutes,
      tentativeFutureMinutes: unclassifiedTentativeFutureMinutes,
      actualAmounts: [...unclassifiedActualAmounts.entries()]
        .map(([currencyCode, amounts]) => ({
          currencyCode,
          actualRevenueMinor: amounts.revenueMinor,
          actualCostMinor: amounts.costMinor,
        }))
        .sort((left, right) =>
          left.currencyCode.localeCompare(right.currencyCode),
        ),
    },
    actualMinutes,
    actualBillableMinutes,
    confirmedFutureMinutes,
    tentativeFutureMinutes,
    actualUtilizationPercent: calculateUtilizationPercent(
      actualBillableMinutes,
      actualMinutes,
    ),
  };
}

export function buildProjectFinancialSummary({
  state,
  projectId,
  asOf,
}: BuildProjectFinancialSummaryInput): ProjectFinancialSummary {
  return buildProjectFinancialSummaryFromIndexes(
    createFinancialIndexes(state),
    projectId,
    asOf,
  );
}

function addSummaryGroupToPortfolio(
  target: MutableCurrencyGroup,
  source: FinancialCurrencyGroup,
): void {
  target.budgetMinor = addSafeIntegers(target.budgetMinor, source.budgetMinor);
  target.actualRevenueMinor = addSafeIntegers(
    target.actualRevenueMinor,
    source.actualRevenueMinor,
  );
  target.actualCostMinor = addSafeIntegers(
    target.actualCostMinor,
    source.actualCostMinor,
  );
  target.forecastRevenueMinor = addSafeIntegers(
    target.forecastRevenueMinor,
    source.forecastRevenueMinor,
  );
  target.forecastCostMinor = addSafeIntegers(
    target.forecastCostMinor,
    source.forecastCostMinor,
  );
  target.tentativeUpsideRevenueMinor = addSafeIntegers(
    target.tentativeUpsideRevenueMinor,
    source.tentativeUpsideRevenueMinor,
  );
  target.tentativeUpsideCostMinor = addSafeIntegers(
    target.tentativeUpsideCostMinor,
    source.tentativeUpsideCostMinor,
  );
}

export function buildFinancialPortfolio({
  state,
  asOf,
  projectIds,
}: BuildFinancialPortfolioInput): FinancialPortfolio {
  const selectedIds = projectIds ? new Set(projectIds) : undefined;
  const indexes = createFinancialIndexes(state);
  const projects = state.projects.filter(
    (project) =>
      !project.archivedAt && (!selectedIds || selectedIds.has(project.id)),
  );
  const portfolioGroups = new Map<
    CurrencyCode,
    { amounts: MutableCurrencyGroup; projectIds: Set<EntityId> }
  >();
  const unbudgetedProjectIds: EntityId[] = [];
  const unbudgetedAmounts = new Map<
    CurrencyCode,
    { revenueMinor: number; costMinor: number }
  >();
  let unbudgetedActualMinutes = 0;
  let unbudgetedConfirmedFutureMinutes = 0;
  let unbudgetedTentativeFutureMinutes = 0;
  const projectSummaries: ProjectFinancialSummary[] = [];

  for (const project of projects) {
    const summary = buildProjectFinancialSummaryFromIndexes(
      indexes,
      project.id,
      asOf,
    );
    projectSummaries.push(summary);
    if (!summary.budget) {
      unbudgetedProjectIds.push(project.id);
      unbudgetedActualMinutes = addSafeIntegers(
        unbudgetedActualMinutes,
        summary.actualMinutes,
      );
      unbudgetedConfirmedFutureMinutes = addSafeIntegers(
        unbudgetedConfirmedFutureMinutes,
        summary.confirmedFutureMinutes,
      );
      unbudgetedTentativeFutureMinutes = addSafeIntegers(
        unbudgetedTentativeFutureMinutes,
        summary.tentativeFutureMinutes,
      );
      for (const group of summary.amountGroups) {
        const current = unbudgetedAmounts.get(group.currencyCode) ?? {
          revenueMinor: 0,
          costMinor: 0,
        };
        current.revenueMinor = addSafeIntegers(
          current.revenueMinor,
          group.actualRevenueMinor,
        );
        current.costMinor = addSafeIntegers(
          current.costMinor,
          group.actualCostMinor,
        );
        unbudgetedAmounts.set(group.currencyCode, current);
      }
      continue;
    }

    for (const group of summary.amountGroups) {
      const portfolioGroup = portfolioGroups.get(group.currencyCode) ?? {
        amounts: emptyMutableCurrencyGroup(group.currencyCode),
        projectIds: new Set<EntityId>(),
      };
      addSummaryGroupToPortfolio(portfolioGroup.amounts, group);
      portfolioGroup.projectIds.add(project.id);
      portfolioGroups.set(group.currencyCode, portfolioGroup);
    }
  }

  return {
    asOf,
    projectSummaries,
    currencyGroups: [...portfolioGroups.values()]
      .map(({ amounts, projectIds: groupProjectIds }) => {
        const finalized = finalizeCurrencyGroup(amounts);
        const sortedProjectIds = [...groupProjectIds].sort();
        return {
          ...finalized,
          projectIds: sortedProjectIds,
          projectCount: sortedProjectIds.length,
        };
      })
      .sort((left, right) =>
        left.currencyCode.localeCompare(right.currencyCode),
      ),
    unbudgeted: {
      projectIds: unbudgetedProjectIds.sort(),
      projectCount: unbudgetedProjectIds.length,
      actualMinutes: unbudgetedActualMinutes,
      confirmedFutureMinutes: unbudgetedConfirmedFutureMinutes,
      tentativeFutureMinutes: unbudgetedTentativeFutureMinutes,
      amountGroups: [...unbudgetedAmounts.entries()]
        .map(([currencyCode, amounts]) => ({
          currencyCode,
          actualRevenueMinor: amounts.revenueMinor,
          actualCostMinor: amounts.costMinor,
        }))
        .sort((left, right) =>
          left.currencyCode.localeCompare(right.currencyCode),
        ),
    },
  };
}
