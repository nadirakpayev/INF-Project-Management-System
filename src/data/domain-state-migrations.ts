import { DOMAIN_SCHEMA_VERSION, type DomainState } from "../domain/types";
import { isSupportedResourceBookingDateRange } from "../domain/resource-calendar";

export interface DomainStateMigrationResult {
  state: DomainState;
  migrated: boolean;
  fromVersion: number;
}

type MutableState = Record<string, unknown>;

function isRecord(value: unknown): value is MutableState {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function cloneRecord(value: MutableState): MutableState {
  return JSON.parse(JSON.stringify(value)) as MutableState;
}

function readSchemaVersion(state: MutableState): number {
  const version = state.schemaVersion;
  if (!Number.isSafeInteger(version) || (version as number) < 1) {
    throw new Error("Версия локальных данных не поддерживается.");
  }
  return version as number;
}

function migrateV1ToV2(state: MutableState): MutableState {
  return {
    ...state,
    schemaVersion: 2,
    worklogs: Array.isArray(state.worklogs) ? state.worklogs : [],
    activeTimers: Array.isArray(state.activeTimers) ? state.activeTimers : [],
  };
}

function migrateV2ToV3(state: MutableState): MutableState {
  return {
    ...state,
    schemaVersion: 3,
    savedWorkItemViews: Array.isArray(state.savedWorkItemViews)
      ? state.savedWorkItemViews
      : [],
    savedViewFavorites: Array.isArray(state.savedViewFavorites)
      ? state.savedViewFavorites
      : [],
  };
}

function migrateV3ToV4(state: MutableState): MutableState {
  const workItems = Array.isArray(state.workItems)
    ? state.workItems.filter(isRecord)
    : [];
  const projects = Array.isArray(state.projects)
    ? state.projects.filter(isRecord)
    : [];
  const users = Array.isArray(state.users) ? state.users.filter(isRecord) : [];
  const workspaceMembers = Array.isArray(state.workspaceMembers)
    ? state.workspaceMembers.filter(isRecord)
    : [];
  const workflowStatuses = Array.isArray(state.workflowStatuses)
    ? state.workflowStatuses.filter(isRecord)
    : [];

  const projectById = new Map(
    projects
      .filter((project) => typeof project.id === "string")
      .map((project) => [project.id as string, project]),
  );
  const userById = new Map(
    users
      .filter((user) => typeof user.id === "string")
      .map((user) => [user.id as string, user]),
  );
  const statusById = new Map(
    workflowStatuses
      .filter((status) => typeof status.id === "string")
      .map((status) => [status.id as string, status]),
  );

  const resourceBookings = workItems.flatMap((workItem) => {
    if (
      typeof workItem.id !== "string" ||
      typeof workItem.projectId !== "string" ||
      typeof workItem.assigneeId !== "string" ||
      typeof workItem.startDate !== "string" ||
      typeof workItem.dueDate !== "string" ||
      typeof workItem.statusId !== "string" ||
      workItem.planningBucket !== "ACTIVE" ||
      workItem.archivedAt !== undefined ||
      !isSupportedResourceBookingDateRange(
        workItem.startDate,
        workItem.dueDate,
      )
    ) {
      return [];
    }
    const project = projectById.get(workItem.projectId);
    const user = userById.get(workItem.assigneeId);
    const status = statusById.get(workItem.statusId);
    if (
      !project ||
      typeof project.workspaceId !== "string" ||
      project.archivedAt !== undefined ||
      project.status === "ARCHIVED" ||
      project.status === "COMPLETED" ||
      !user ||
      user.status !== "ACTIVE" ||
      status?.category === "DONE" ||
      !workspaceMembers.some(
        (member) =>
          member.workspaceId === project.workspaceId &&
          member.userId === workItem.assigneeId &&
          member.role !== "VIEWER",
      )
    ) {
      return [];
    }
    const estimate =
      workItem.remainingEstimateMinutes !== undefined
        ? workItem.remainingEstimateMinutes
        : workItem.originalEstimateMinutes;
    if (!Number.isSafeInteger(estimate) || (estimate as number) <= 0) {
      return [];
    }
    const timestamp =
      typeof workItem.updatedAt === "string"
        ? workItem.updatedAt
        : typeof state.seededAt === "string"
          ? state.seededAt
          : "1970-01-01T00:00:00.000Z";
    return [
      {
        id: `resource-booking-migrated-${workItem.id}`,
        createdAt: timestamp,
        updatedAt: timestamp,
        workspaceId: project.workspaceId,
        projectId: workItem.projectId,
        userId: workItem.assigneeId,
        workItemId: workItem.id,
        startDate: workItem.startDate,
        endDate: workItem.dueDate,
        totalMinutes: estimate,
        status: "CONFIRMED",
      },
    ];
  });

  return {
    ...state,
    schemaVersion: 4,
    resourceBookings,
    resourceAbsences: [],
  };
}

function migrateV4ToV5(state: MutableState): MutableState {
  return {
    ...state,
    schemaVersion: 5,
    workItemAttachments: [],
    workItemChecklists: [],
    workItemChecklistItems: [],
    workItemApprovalRequests: [],
    workItemApprovalResponses: [],
    projectDecisions: [],
  };
}

function migrateV5ToV6(state: MutableState): MutableState {
  const workItems = Array.isArray(state.workItems)
    ? state.workItems.filter(isRecord)
    : [];
  const projectIdByWorkItemId = new Map(
    workItems
      .filter(
        (workItem) =>
          typeof workItem.id === "string" &&
          typeof workItem.projectId === "string",
      )
      .map((workItem) => [workItem.id as string, workItem.projectId as string]),
  );
  const worklogs = Array.isArray(state.worklogs)
    ? state.worklogs.map((value) => {
        if (!isRecord(value) || typeof value.workItemId !== "string") {
          return value;
        }
        const projectId = projectIdByWorkItemId.get(value.workItemId);
        return projectId === undefined ? value : { ...value, projectId };
      })
    : [];

  return {
    ...state,
    schemaVersion: 6,
    worklogs,
    clientCompanies: [],
    projectBudgets: [],
    budgetServices: [],
  };
}

/**
 * Applies every domain migration in order. The input is cloned, so callers may
 * safely retain an untouched snapshot for recovery or audit purposes.
 */
export function migrateDomainState(candidate: unknown): DomainStateMigrationResult {
  if (!isRecord(candidate)) {
    throw new Error("Локальное состояние имеет неверный формат.");
  }

  let working = cloneRecord(candidate);
  const fromVersion = readSchemaVersion(working);
  if (fromVersion > DOMAIN_SCHEMA_VERSION) {
    throw new Error("Версия локальных данных не поддерживается.");
  }

  while (readSchemaVersion(working) < DOMAIN_SCHEMA_VERSION) {
    switch (readSchemaVersion(working)) {
      case 1:
        working = migrateV1ToV2(working);
        break;
      case 2:
        working = migrateV2ToV3(working);
        break;
      case 3:
        working = migrateV3ToV4(working);
        break;
      case 4:
        working = migrateV4ToV5(working);
        break;
      case 5:
        working = migrateV5ToV6(working);
        break;
      default:
        throw new Error("Версия локальных данных не поддерживается.");
    }
  }

  return {
    state: working as unknown as DomainState,
    migrated: fromVersion !== DOMAIN_SCHEMA_VERSION,
    fromVersion,
  };
}
