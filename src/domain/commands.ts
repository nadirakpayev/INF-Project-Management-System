import { DomainError } from "./errors";
import { normalizeNewComment } from "./comments";
import {
  assertDomainStateIntegrity,
  assertNonEmpty,
  assertNonNegativeInteger,
  assertPositiveInteger,
  assertProjectValid,
  assertFinancialMinorUnits,
  assertProjectDecisionValid,
  assertResourceAbsenceValid,
  assertResourceBookingValid,
  assertStageValid,
  assertUserValid,
  assertWorkItemApprovalRequestValid,
  assertWorkItemApprovalResponseValid,
  assertWorkItemAttachmentValid,
  assertWorkItemChecklistItemValid,
  assertWorkItemChecklistValid,
  assertWorkItemPlacementValid,
  normalizeUserEmail,
  normalizeProjectKey,
} from "./invariants";
import { assertPermission } from "./permissions";
import {
  getEffectiveStageId,
  getActiveTimerForUser,
  getProjectOrThrow,
  getResourceAbsenceOrThrow,
  getResourceBookingOrThrow,
  getStageOrThrow,
  getWorkItemChildren,
  getWorkItemDescendants,
  getWorkItemOrThrow,
  getWorkItemTimeSpentMinutes,
  getWorklogOrThrow,
  getWorkflowStatusOrThrow,
} from "./selectors";
import {
  assertTransitionAvailable,
  getInitialStatusForType,
  getWorkflowForType,
} from "./workflow";
import {
  USER_STATUSES,
  WORKSPACE_ROLES,
  MAX_RESOURCE_ABSENCES_PER_WORKSPACE,
  MAX_RESOURCE_BOOKINGS_PER_WORKSPACE,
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
  type ActivityEntityType,
  type ActivityEvent,
  type ActivityEventType,
  type Comment,
  type CommentMention,
  type BillingModel,
  type BudgetService,
  type ClientCompany,
  type CurrencyCode,
  type DomainState,
  type EntityId,
  type Notification,
  type NotificationKind,
  type PlanningBucket,
  type Project,
  type ProjectBudget,
  type ProjectDecision,
  type ProjectHealth,
  type ProjectStage,
  type ProjectStatus,
  type ResourceAbsence,
  type ResourceAbsenceKind,
  type ResourceBookingStatus,
  type ResourceBooking,
  type SavedViewVisibility,
  type SavedWorkItemView,
  type SavedWorkItemViewLocation,
  type SavedWorkItemViewQuery,
  type SavedWorkItemViewSort,
  type TeamMember,
  type User,
  type UserStatus,
  type WorkItem,
  type WorkItemApprovalDecision,
  type WorkItemApprovalRequest,
  type WorkItemApprovalResponse,
  type WorkItemAttachment,
  type WorkItemChecklist,
  type WorkItemChecklistItem,
  type WorkItemPriority,
  type Worklog,
  type WorkspaceMember,
  type WorkspaceRole,
} from "./types";

export interface CommandExecutionContext {
  now?: () => string;
  createId?: (prefix: string) => string;
}

export interface CreateProjectInput {
  id?: EntityId;
  workspaceId: EntityId;
  teamId: EntityId;
  key: string;
  name: string;
  ownerId: EntityId;
  status?: Exclude<ProjectStatus, "ARCHIVED">;
  health?: ProjectHealth;
  typeSchemeId?: EntityId;
  workflowSchemeId?: EntityId;
  summary?: string;
  description?: string;
  startDate?: string;
  targetDate?: string;
  color?: string;
}

export interface UpdateProjectInput {
  key?: string;
  name?: string;
  ownerId?: EntityId;
  status?: Exclude<ProjectStatus, "ARCHIVED">;
  health?: ProjectHealth;
  summary?: string | null;
  description?: string | null;
  startDate?: string | null;
  targetDate?: string | null;
  color?: string | null;
}

export interface CreateStageInput {
  id?: EntityId;
  projectId: EntityId;
  title: string;
  startDate: string;
  endDate: string;
  description?: string;
  sequence?: number;
}

export interface UpdateStageInput {
  title?: string;
  startDate?: string;
  endDate?: string;
  description?: string | null;
}

export interface CreateWorkItemInput {
  id?: EntityId;
  projectId: EntityId;
  title: string;
  typeId?: EntityId;
  statusId?: EntityId;
  reporterId?: EntityId;
  priority?: WorkItemPriority;
  planningBucket?: PlanningBucket;
  description?: string;
  assigneeId?: EntityId;
  startDate?: string;
  dueDate?: string;
  originalEstimateMinutes?: number;
  remainingEstimateMinutes?: number;
  labels?: string[];
  parentId?: EntityId;
  directStageId?: EntityId;
}

export interface UpdateWorkItemInput {
  title?: string;
  typeId?: EntityId;
  description?: string | null;
  assigneeId?: EntityId | null;
  priority?: WorkItemPriority;
  startDate?: string | null;
  dueDate?: string | null;
  originalEstimateMinutes?: number | null;
  remainingEstimateMinutes?: number | null;
  labels?: string[];
  parentId?: EntityId | null;
  directStageId?: EntityId | null;
}

export interface BulkUpdateWorkItemsInput {
  statusId?: EntityId;
  assigneeId?: EntityId | null;
  priority?: WorkItemPriority;
  planningBucket?: PlanningBucket;
  stageId?: EntityId | null;
}

export interface CreateSavedViewInput {
  id?: EntityId;
  workspaceId: EntityId;
  name: string;
  visibility: SavedViewVisibility;
  location: SavedWorkItemViewLocation;
  query: SavedWorkItemViewQuery;
  sort: SavedWorkItemViewSort[];
}

export interface UpdateSavedViewInput {
  name?: string;
  visibility?: SavedViewVisibility;
  location?: SavedWorkItemViewLocation;
  query?: SavedWorkItemViewQuery;
  sort?: SavedWorkItemViewSort[];
}

export interface MoveWorkItemInput {
  projectId: EntityId;
  typeId: EntityId;
  statusId: EntityId;
  parentId?: EntityId;
  directStageId?: EntityId;
}

export type RemainingEstimateMode = "AUTO" | "KEEP" | "SET";

export interface LogWorkInput {
  id?: EntityId;
  workDate: string;
  durationMinutes: number;
  description?: string;
  remainingEstimateMode: RemainingEstimateMode;
  remainingEstimateMinutes?: number;
}

export interface UpdateWorklogInput {
  workDate?: string;
  durationMinutes?: number;
  description?: string | null;
  remainingEstimateMode?: RemainingEstimateMode;
  remainingEstimateMinutes?: number;
}

export interface AddWorkspaceUserInput {
  id?: EntityId;
  workspaceMemberId?: EntityId;
  teamMemberId?: EntityId;
  workspaceId: EntityId;
  teamId?: EntityId;
  displayName: string;
  email: string;
  role: WorkspaceRole;
  jobTitle?: string;
  avatarColor?: string;
  capacityMinutesPerDay?: number;
}

export interface UpdateUserInput {
  displayName?: string;
  email?: string;
  jobTitle?: string | null;
  avatarColor?: string | null;
  capacityMinutesPerDay?: number | null;
}

export interface CreateClientCompanyInput {
  id?: EntityId;
  workspaceId: EntityId;
  name: string;
}

export interface UpdateClientCompanyInput {
  name: string;
}

export interface UpsertProjectBudgetInput {
  id?: EntityId;
  projectId: EntityId;
  clientCompanyId?: EntityId | null;
  currencyCode: CurrencyCode;
  budgetMinor: number;
}

export interface CreateBudgetServiceInput {
  id?: EntityId;
  projectBudgetId: EntityId;
  name: string;
  billingModel: BillingModel;
  budgetMinor?: number;
  billableRateMinorPerHour?: number;
  costRateMinorPerHour: number;
}

export interface UpdateBudgetServiceInput {
  name?: string;
  billingModel?: BillingModel;
  budgetMinor?: number | null;
  billableRateMinorPerHour?: number | null;
  costRateMinorPerHour?: number;
}

export interface CreateResourceBookingInput {
  id?: EntityId;
  workspaceId: EntityId;
  projectId: EntityId;
  userId: EntityId;
  workItemId?: EntityId;
  budgetServiceId?: EntityId;
  title?: string;
  startDate: string;
  endDate: string;
  totalMinutes: number;
  status?: ResourceBookingStatus;
  notes?: string;
}

export interface UpdateResourceBookingInput {
  projectId?: EntityId;
  userId?: EntityId;
  workItemId?: EntityId | null;
  budgetServiceId?: EntityId | null;
  title?: string | null;
  startDate?: string;
  endDate?: string;
  totalMinutes?: number;
  status?: ResourceBookingStatus;
  notes?: string | null;
}

export interface CreateResourceAbsenceInput {
  id?: EntityId;
  workspaceId: EntityId;
  userId: EntityId;
  kind: ResourceAbsenceKind;
  startDate: string;
  endDate: string;
  unavailableMinutesPerDay?: number;
  notes?: string;
}

export interface UpdateResourceAbsenceInput {
  userId?: EntityId;
  kind?: ResourceAbsenceKind;
  startDate?: string;
  endDate?: string;
  unavailableMinutesPerDay?: number | null;
  notes?: string | null;
}

export interface AddWorkItemAttachmentMetadataInput {
  id?: EntityId;
  workItemId: EntityId;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  sha256: string;
  storageKey: string;
}

export interface CreateWorkItemChecklistInput {
  id?: EntityId;
  workItemId: EntityId;
  title: string;
}

export interface UpdateWorkItemChecklistInput {
  title: string;
}

export interface CreateWorkItemChecklistItemInput {
  id?: EntityId;
  checklistId: EntityId;
  text: string;
}

export interface UpdateWorkItemChecklistItemInput {
  text?: string;
  completed?: boolean;
}

export interface CreateWorkItemApprovalInput {
  id?: EntityId;
  workItemId: EntityId;
  approverIds: EntityId[];
}

export interface RespondWorkItemApprovalInput {
  decision: WorkItemApprovalDecision;
  comment?: string;
}

export interface CreateProjectDecisionInput {
  id?: EntityId;
  projectId: EntityId;
  title: string;
  description?: string;
  linkedWorkItemId?: EntityId;
  approvalRequestId?: EntityId;
}

export interface SupersedeProjectDecisionInput {
  id?: EntityId;
  title: string;
  description?: string;
  linkedWorkItemId?: EntityId;
  approvalRequestId?: EntityId;
}

export type DomainCommand =
  | { type: "SET_CURRENT_USER"; userId: EntityId }
  | { type: "ADD_WORKSPACE_USER"; actorId: EntityId; input: AddWorkspaceUserInput }
  | {
      type: "UPDATE_USER";
      actorId: EntityId;
      workspaceId: EntityId;
      userId: EntityId;
      input: UpdateUserInput;
    }
  | {
      type: "SET_USER_ROLE";
      actorId: EntityId;
      workspaceId: EntityId;
      userId: EntityId;
      role: WorkspaceRole;
    }
  | {
      type: "SET_USER_STATUS";
      actorId: EntityId;
      workspaceId: EntityId;
      userId: EntityId;
      status: UserStatus;
    }
  | { type: "CREATE_PROJECT"; actorId: EntityId; input: CreateProjectInput }
  | {
      type: "UPDATE_PROJECT";
      actorId: EntityId;
      projectId: EntityId;
      input: UpdateProjectInput;
    }
  | { type: "ARCHIVE_PROJECT"; actorId: EntityId; projectId: EntityId }
  | {
      type: "CREATE_CLIENT_COMPANY";
      actorId: EntityId;
      input: CreateClientCompanyInput;
    }
  | {
      type: "UPDATE_CLIENT_COMPANY";
      actorId: EntityId;
      clientCompanyId: EntityId;
      input: UpdateClientCompanyInput;
    }
  | {
      type: "ARCHIVE_CLIENT_COMPANY";
      actorId: EntityId;
      clientCompanyId: EntityId;
    }
  | {
      type: "UPSERT_PROJECT_BUDGET";
      actorId: EntityId;
      input: UpsertProjectBudgetInput;
    }
  | {
      type: "CREATE_BUDGET_SERVICE";
      actorId: EntityId;
      input: CreateBudgetServiceInput;
    }
  | {
      type: "UPDATE_BUDGET_SERVICE";
      actorId: EntityId;
      budgetServiceId: EntityId;
      input: UpdateBudgetServiceInput;
    }
  | {
      type: "ARCHIVE_BUDGET_SERVICE";
      actorId: EntityId;
      budgetServiceId: EntityId;
    }
  | {
      type: "ASSIGN_WORK_ITEM_BUDGET_SERVICE";
      actorId: EntityId;
      workItemId: EntityId;
      budgetServiceId: EntityId | null;
    }
  | {
      type: "ASSIGN_RESOURCE_BOOKING_BUDGET_SERVICE";
      actorId: EntityId;
      bookingId: EntityId;
      budgetServiceId: EntityId | null;
    }
  | { type: "CREATE_STAGE"; actorId: EntityId; input: CreateStageInput }
  | {
      type: "UPDATE_STAGE";
      actorId: EntityId;
      stageId: EntityId;
      input: UpdateStageInput;
    }
  | {
      type: "REORDER_STAGES";
      actorId: EntityId;
      projectId: EntityId;
      orderedStageIds: EntityId[];
    }
  | { type: "DELETE_STAGE"; actorId: EntityId; stageId: EntityId }
  | { type: "CREATE_WORK_ITEM"; actorId: EntityId; input: CreateWorkItemInput }
  | {
      type: "UPDATE_WORK_ITEM";
      actorId: EntityId;
      workItemId: EntityId;
      input: UpdateWorkItemInput;
    }
  | {
      type: "BULK_UPDATE_WORK_ITEMS";
      actorId: EntityId;
      workItemIds: EntityId[];
      input: BulkUpdateWorkItemsInput;
    }
  | { type: "ARCHIVE_WORK_ITEM"; actorId: EntityId; workItemId: EntityId }
  | {
      type: "MOVE_WORK_ITEM";
      actorId: EntityId;
      workItemId: EntityId;
      input: MoveWorkItemInput;
    }
  | {
      type: "TRANSITION_WORK_ITEM";
      actorId: EntityId;
      workItemId: EntityId;
      transitionId: EntityId;
    }
  | {
      type: "SET_PLANNING_BUCKET";
      actorId: EntityId;
      workItemId: EntityId;
      planningBucket: PlanningBucket;
    }
  | {
      type: "ADD_COMMENT";
      actorId: EntityId;
      workItemId: EntityId;
      body: string;
      commentId?: EntityId;
      parentCommentId?: EntityId;
      mentions?: CommentMention[];
    }
  | {
      type: "LOG_WORK";
      actorId: EntityId;
      workItemId: EntityId;
      input: LogWorkInput;
    }
  | {
      type: "UPDATE_WORKLOG";
      actorId: EntityId;
      worklogId: EntityId;
      input: UpdateWorklogInput;
    }
  | {
      type: "DELETE_WORKLOG";
      actorId: EntityId;
      worklogId: EntityId;
    }
  | { type: "START_TIMER"; actorId: EntityId; workItemId: EntityId }
  | { type: "STOP_TIMER"; actorId: EntityId; description?: string }
  | { type: "DISCARD_TIMER"; actorId: EntityId }
  | {
      type: "SCHEDULE_WORK_ITEM";
      actorId: EntityId;
      workItemId: EntityId;
      assigneeId: EntityId;
      startDate: string;
      dueDate: string;
    }
  | { type: "WATCH_WORK_ITEM"; actorId: EntityId; workItemId: EntityId }
  | { type: "UNWATCH_WORK_ITEM"; actorId: EntityId; workItemId: EntityId }
  | {
      type: "SET_NOTIFICATION_READ";
      actorId: EntityId;
      notificationId: EntityId;
      read: boolean;
    }
  | { type: "MARK_ALL_NOTIFICATIONS_READ"; actorId: EntityId }
  | {
      type: "CREATE_SAVED_VIEW";
      actorId: EntityId;
      input: CreateSavedViewInput;
    }
  | {
      type: "UPDATE_SAVED_VIEW";
      actorId: EntityId;
      viewId: EntityId;
      input: UpdateSavedViewInput;
    }
  | { type: "DELETE_SAVED_VIEW"; actorId: EntityId; viewId: EntityId }
  | {
      type: "SET_SAVED_VIEW_FAVORITE";
      actorId: EntityId;
      viewId: EntityId;
      favorite: boolean;
    }
  | {
      type: "CREATE_RESOURCE_BOOKING";
      actorId: EntityId;
      input: CreateResourceBookingInput;
    }
  | {
      type: "UPDATE_RESOURCE_BOOKING";
      actorId: EntityId;
      bookingId: EntityId;
      input: UpdateResourceBookingInput;
    }
  | {
      type: "DELETE_RESOURCE_BOOKING";
      actorId: EntityId;
      bookingId: EntityId;
    }
  | {
      type: "CREATE_RESOURCE_ABSENCE";
      actorId: EntityId;
      input: CreateResourceAbsenceInput;
    }
  | {
      type: "UPDATE_RESOURCE_ABSENCE";
      actorId: EntityId;
      absenceId: EntityId;
      input: UpdateResourceAbsenceInput;
    }
  | {
      type: "DELETE_RESOURCE_ABSENCE";
      actorId: EntityId;
      absenceId: EntityId;
    }
  | {
      /** Internal only: attachment bytes must be committed by the blob adapter first. */
      type: "INTERNAL_ADD_WORK_ITEM_ATTACHMENT_METADATA";
      actorId: EntityId;
      input: AddWorkItemAttachmentMetadataInput;
    }
  | {
      /** Internal only: remote generic command endpoints must not expose this command. */
      type: "INTERNAL_DELETE_WORK_ITEM_ATTACHMENT_METADATA";
      actorId: EntityId;
      attachmentId: EntityId;
    }
  | {
      type: "CREATE_WORK_ITEM_CHECKLIST";
      actorId: EntityId;
      input: CreateWorkItemChecklistInput;
    }
  | {
      type: "UPDATE_WORK_ITEM_CHECKLIST";
      actorId: EntityId;
      checklistId: EntityId;
      input: UpdateWorkItemChecklistInput;
    }
  | {
      type: "DELETE_WORK_ITEM_CHECKLIST";
      actorId: EntityId;
      checklistId: EntityId;
    }
  | {
      type: "CREATE_WORK_ITEM_CHECKLIST_ITEM";
      actorId: EntityId;
      input: CreateWorkItemChecklistItemInput;
    }
  | {
      type: "UPDATE_WORK_ITEM_CHECKLIST_ITEM";
      actorId: EntityId;
      checklistItemId: EntityId;
      input: UpdateWorkItemChecklistItemInput;
    }
  | {
      type: "DELETE_WORK_ITEM_CHECKLIST_ITEM";
      actorId: EntityId;
      checklistItemId: EntityId;
    }
  | {
      type: "REORDER_WORK_ITEM_CHECKLIST_ITEMS";
      actorId: EntityId;
      checklistId: EntityId;
      orderedItemIds: EntityId[];
    }
  | {
      type: "CREATE_WORK_ITEM_APPROVAL";
      actorId: EntityId;
      input: CreateWorkItemApprovalInput;
    }
  | {
      type: "RESPOND_WORK_ITEM_APPROVAL";
      actorId: EntityId;
      approvalRequestId: EntityId;
      input: RespondWorkItemApprovalInput;
    }
  | {
      type: "CANCEL_WORK_ITEM_APPROVAL";
      actorId: EntityId;
      approvalRequestId: EntityId;
    }
  | {
      type: "CREATE_PROJECT_DECISION";
      actorId: EntityId;
      input: CreateProjectDecisionInput;
    }
  | {
      type: "SUPERSEDE_PROJECT_DECISION";
      actorId: EntityId;
      decisionId: EntityId;
      input: SupersedeProjectDecisionInput;
    };

interface ResolvedContext {
  now: () => string;
  createId: (prefix: string) => string;
}

export const MAX_NOTIFICATIONS_PER_USER = 200;

function resolveContext(context?: CommandExecutionContext): ResolvedContext {
  return {
    now: context?.now ?? (() => new Date().toISOString()),
    createId:
      context?.createId ??
      ((prefix) => {
        const uuid = globalThis.crypto?.randomUUID?.();
        return uuid
          ? `${prefix}-${uuid}`
          : `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      }),
  };
}

function compactOptionalText(value: string | null | undefined): string | undefined {
  if (value === null || value === undefined) {
    return undefined;
  }
  const normalized = value.trim();
  return normalized || undefined;
}

function normalizeLabels(labels: string[]): string[] {
  return [...new Set(labels.map((label) => label.trim()).filter(Boolean))].sort(
    (left, right) => left.localeCompare(right, "ru"),
  );
}

function assertProjectMutable(project: Project): void {
  if (project.archivedAt || project.status === "ARCHIVED") {
    throw new DomainError(
      "INVALID_INPUT",
      "Архивный проект доступен только для просмотра.",
      { projectId: project.id },
    );
  }
}

function assertProjectAcceptsResourceChanges(project: Project): void {
  assertProjectMutable(project);
  if (project.status === "COMPLETED") {
    throw new DomainError(
      "INVALID_INPUT",
      "Завершённый проект доступен только для просмотра плана ресурсов.",
      { projectId: project.id },
    );
  }
}

function addActivity(
  state: DomainState,
  context: ResolvedContext,
  event: {
    entityType: ActivityEntityType;
    entityId: EntityId;
    actorId: EntityId;
    eventType: ActivityEventType;
    before?: Record<string, unknown>;
    after?: Record<string, unknown>;
    metadata?: Record<string, unknown>;
  },
): DomainState {
  const occurredAt = context.now();
  const activity: ActivityEvent = {
    id: context.createId("activity"),
    createdAt: occurredAt,
    updatedAt: occurredAt,
    occurredAt,
    ...event,
  };
  return {
    ...state,
    activityEvents: [...state.activityEvents, activity],
  };
}

interface PendingNotification {
  userId: EntityId;
  kind: NotificationKind;
  sourceCommentId?: EntityId;
}

function isActiveWorkspaceMember(
  state: DomainState,
  userId: EntityId,
  workspaceId: EntityId,
): boolean {
  return (
    state.users.some(
      (user) => user.id === userId && user.status === "ACTIVE",
    ) &&
    state.workspaceMembers.some(
      (member) =>
        member.userId === userId && member.workspaceId === workspaceId,
    )
  );
}

function retainLatestNotifications(
  notifications: readonly Notification[],
): Notification[] {
  const notificationsByUser = new Map<
    EntityId,
    Array<{ notification: Notification; index: number }>
  >();
  notifications.forEach((notification, index) => {
    const entries = notificationsByUser.get(notification.userId) ?? [];
    entries.push({ notification, index });
    notificationsByUser.set(notification.userId, entries);
  });

  const retainedIds = new Set(
    [...notificationsByUser.values()].flatMap((entries) =>
      entries
        .sort((left, right) => {
          const occurredAtDifference =
            Date.parse(left.notification.occurredAt) -
            Date.parse(right.notification.occurredAt);
          return occurredAtDifference || left.index - right.index;
        })
        .slice(-MAX_NOTIFICATIONS_PER_USER)
        .map(({ notification }) => notification.id),
    ),
  );
  return notifications.filter((notification) => retainedIds.has(notification.id));
}

function addNotifications(
  state: DomainState,
  context: ResolvedContext,
  workItem: WorkItem,
  actorId: EntityId,
  pending: readonly PendingNotification[],
): DomainState {
  const project = getProjectOrThrow(state, workItem.projectId);
  const recipientIds = new Set<EntityId>();
  const recipients = pending.filter((notification) => {
    if (
      notification.userId === actorId ||
      recipientIds.has(notification.userId) ||
      !isActiveWorkspaceMember(
        state,
        notification.userId,
        project.workspaceId,
      )
    ) {
      return false;
    }
    recipientIds.add(notification.userId);
    return true;
  });
  if (recipients.length === 0) return state;

  const occurredAt = context.now();
  const created = recipients.map<Notification>((notification) => ({
    id: context.createId("notification"),
    createdAt: occurredAt,
    updatedAt: occurredAt,
    occurredAt,
    userId: notification.userId,
    actorId,
    workItemId: workItem.id,
    kind: notification.kind,
    ...(notification.sourceCommentId
      ? { sourceCommentId: notification.sourceCommentId }
      : {}),
  }));

  return {
    ...state,
    notifications: retainLatestNotifications([
      ...(state.notifications ?? []),
      ...created,
    ]),
  };
}

function setCurrentUser(state: DomainState, userId: EntityId): DomainState {
  const user = state.users.find(
    (candidate) => candidate.id === userId && candidate.status === "ACTIVE",
  );
  if (!user || !state.workspaceMembers.some((member) => member.userId === userId)) {
    throw new DomainError(
      "NOT_FOUND",
      "Demo-пользователь не найден или неактивен.",
      { userId },
    );
  }
  return { ...state, currentUserId: userId };
}

function getUserOrThrow(state: DomainState, userId: EntityId): User {
  const user = state.users.find((candidate) => candidate.id === userId);
  if (!user) {
    throw new DomainError("NOT_FOUND", "Пользователь не найден.", { userId });
  }
  return user;
}

function getWorkspaceMemberOrThrow(
  state: DomainState,
  workspaceId: EntityId,
  userId: EntityId,
): WorkspaceMember {
  const member = state.workspaceMembers.find(
    (candidate) =>
      candidate.workspaceId === workspaceId && candidate.userId === userId,
  );
  if (!member) {
    throw new DomainError(
      "NOT_FOUND",
      "Пользователь не состоит в рабочей области.",
      { workspaceId, userId },
    );
  }
  return member;
}

function assertWorkspaceExists(state: DomainState, workspaceId: EntityId): void {
  if (!state.workspaces.some((workspace) => workspace.id === workspaceId)) {
    throw new DomainError("NOT_FOUND", "Рабочая область не найдена.", {
      workspaceId,
    });
  }
}

function assertAdminCanBeRemoved(
  state: DomainState,
  workspaceId: EntityId,
  userId: EntityId,
): void {
  const activeAdminIds = new Set(
    state.workspaceMembers
      .filter(
        (member) =>
          member.workspaceId === workspaceId && member.role === "ADMIN",
      )
      .map((member) => member.userId)
      .filter((adminId) =>
        state.users.some(
          (user) => user.id === adminId && user.status === "ACTIVE",
        ),
      ),
  );
  if (activeAdminIds.has(userId) && activeAdminIds.size <= 1) {
    throw new DomainError(
      "INVALID_INPUT",
      "В рабочей области должен оставаться хотя бы один активный администратор.",
      { workspaceId, userId },
    );
  }
}

function addWorkspaceUser(
  state: DomainState,
  actorId: EntityId,
  input: AddWorkspaceUserInput,
  context: ResolvedContext,
): DomainState {
  assertPermission(state, actorId, "MANAGE_WORKSPACE", input.workspaceId);
  assertWorkspaceExists(state, input.workspaceId);
  if (!WORKSPACE_ROLES.includes(input.role)) {
    throw new DomainError("INVALID_INPUT", "Роль пользователя не поддерживается.", {
      role: input.role,
    });
  }

  const team = input.teamId
    ? state.teams.find((candidate) => candidate.id === input.teamId)
    : undefined;
  if (input.teamId && (!team || team.workspaceId !== input.workspaceId)) {
    throw new DomainError(
      "NOT_FOUND",
      "Команда не найдена в выбранной рабочей области.",
      { workspaceId: input.workspaceId, teamId: input.teamId },
    );
  }
  if (input.teamMemberId && !input.teamId) {
    throw new DomainError(
      "INVALID_INPUT",
      "Идентификатор участия в команде нельзя задать без команды.",
    );
  }

  const timestamp = context.now();
  const user: User = {
    id: input.id ?? context.createId("user"),
    createdAt: timestamp,
    updatedAt: timestamp,
    displayName: assertNonEmpty(input.displayName, "Имя пользователя"),
    email: normalizeUserEmail(input.email),
    status: "ACTIVE",
    jobTitle: compactOptionalText(input.jobTitle),
    avatarColor: compactOptionalText(input.avatarColor),
    capacityMinutesPerDay: input.capacityMinutesPerDay,
  };
  if (state.users.some((candidate) => candidate.id === user.id)) {
    throw new DomainError(
      "DUPLICATE_KEY",
      "Пользователь с таким идентификатором уже существует.",
      { userId: user.id },
    );
  }
  assertUserValid(state, user);

  const workspaceMember: WorkspaceMember = {
    id: input.workspaceMemberId ?? context.createId("workspace-member"),
    createdAt: timestamp,
    updatedAt: timestamp,
    workspaceId: input.workspaceId,
    userId: user.id,
    role: input.role,
  };
  if (
    state.workspaceMembers.some(
      (candidate) => candidate.id === workspaceMember.id,
    )
  ) {
    throw new DomainError(
      "DUPLICATE_KEY",
      "Участник рабочей области с таким идентификатором уже существует.",
      { membershipId: workspaceMember.id },
    );
  }

  let teamMember: TeamMember | undefined;
  if (team) {
    teamMember = {
      id: input.teamMemberId ?? context.createId("team-member"),
      createdAt: timestamp,
      updatedAt: timestamp,
      teamId: team.id,
      userId: user.id,
      isLead: false,
    };
    if (
      state.teamMembers.some((candidate) => candidate.id === teamMember?.id)
    ) {
      throw new DomainError(
        "DUPLICATE_KEY",
        "Участник команды с таким идентификатором уже существует.",
        { teamMembershipId: teamMember.id },
      );
    }
  }

  const candidateState: DomainState = {
    ...state,
    users: [...state.users, user],
    workspaceMembers: [...state.workspaceMembers, workspaceMember],
    teamMembers: teamMember
      ? [...state.teamMembers, teamMember]
      : state.teamMembers,
  };

  return addActivity(candidateState, context, {
    entityType: "USER",
    entityId: user.id,
    actorId,
    eventType: "USER_ADDED",
    after: {
      displayName: user.displayName,
      email: user.email,
      status: user.status,
      role: workspaceMember.role,
      jobTitle: user.jobTitle,
      capacityMinutesPerDay: user.capacityMinutesPerDay,
    },
    metadata: { workspaceId: input.workspaceId, teamId: input.teamId },
  });
}

function updateUser(
  state: DomainState,
  actorId: EntityId,
  workspaceId: EntityId,
  userId: EntityId,
  input: UpdateUserInput,
  context: ResolvedContext,
): DomainState {
  assertPermission(state, actorId, "MANAGE_WORKSPACE", workspaceId);
  getWorkspaceMemberOrThrow(state, workspaceId, userId);
  const current = getUserOrThrow(state, userId);
  const candidate: User = { ...current };

  if (input.displayName !== undefined) {
    candidate.displayName = assertNonEmpty(input.displayName, "Имя пользователя");
  }
  if (input.email !== undefined) {
    candidate.email = normalizeUserEmail(input.email);
  }
  if ("jobTitle" in input) {
    candidate.jobTitle = compactOptionalText(input.jobTitle);
  }
  if ("avatarColor" in input) {
    candidate.avatarColor = compactOptionalText(input.avatarColor);
  }
  if ("capacityMinutesPerDay" in input) {
    candidate.capacityMinutesPerDay =
      input.capacityMinutesPerDay ?? undefined;
  }
  assertUserValid(state, candidate);

  const changed =
    candidate.displayName !== current.displayName ||
    candidate.email !== current.email ||
    candidate.jobTitle !== current.jobTitle ||
    candidate.avatarColor !== current.avatarColor ||
    candidate.capacityMinutesPerDay !== current.capacityMinutesPerDay;
  if (!changed) return state;

  candidate.updatedAt = context.now();
  return addActivity(
    {
      ...state,
      users: state.users.map((user) => (user.id === userId ? candidate : user)),
    },
    context,
    {
      entityType: "USER",
      entityId: userId,
      actorId,
      eventType: "USER_UPDATED",
      before: {
        displayName: current.displayName,
        email: current.email,
        jobTitle: current.jobTitle,
        avatarColor: current.avatarColor,
        capacityMinutesPerDay: current.capacityMinutesPerDay,
      },
      after: {
        displayName: candidate.displayName,
        email: candidate.email,
        jobTitle: candidate.jobTitle,
        avatarColor: candidate.avatarColor,
        capacityMinutesPerDay: candidate.capacityMinutesPerDay,
      },
      metadata: { workspaceId },
    },
  );
}

function setUserRole(
  state: DomainState,
  actorId: EntityId,
  workspaceId: EntityId,
  userId: EntityId,
  role: WorkspaceRole,
  context: ResolvedContext,
): DomainState {
  assertPermission(state, actorId, "MANAGE_WORKSPACE", workspaceId);
  if (!WORKSPACE_ROLES.includes(role)) {
    throw new DomainError("INVALID_INPUT", "Роль пользователя не поддерживается.", {
      role,
    });
  }
  const member = getWorkspaceMemberOrThrow(state, workspaceId, userId);
  if (member.role === role) return state;

  const user = getUserOrThrow(state, userId);
  if (member.role === "ADMIN" && role !== "ADMIN" && user.status === "ACTIVE") {
    assertAdminCanBeRemoved(state, workspaceId, userId);
  }

  const updatedMember: WorkspaceMember = {
    ...member,
    role,
    updatedAt: context.now(),
  };
  return addActivity(
    {
      ...state,
      workspaceMembers: state.workspaceMembers.map((candidate) =>
        candidate.id === member.id ? updatedMember : candidate,
      ),
    },
    context,
    {
      entityType: "USER",
      entityId: userId,
      actorId,
      eventType: "USER_ROLE_CHANGED",
      before: { role: member.role },
      after: { role },
      metadata: { workspaceId },
    },
  );
}

function setUserStatus(
  state: DomainState,
  actorId: EntityId,
  workspaceId: EntityId,
  userId: EntityId,
  status: UserStatus,
  context: ResolvedContext,
): DomainState {
  assertPermission(state, actorId, "MANAGE_WORKSPACE", workspaceId);
  if (!USER_STATUSES.includes(status)) {
    throw new DomainError(
      "INVALID_INPUT",
      "Статус пользователя не поддерживается.",
      { status },
    );
  }
  const member = getWorkspaceMemberOrThrow(state, workspaceId, userId);
  const current = getUserOrThrow(state, userId);
  if (current.status === status) return state;

  if (status === "INACTIVE") {
    if (actorId === userId || state.currentUserId === userId) {
      throw new DomainError(
        "INVALID_INPUT",
        "Нельзя деактивировать собственную или текущую учетную запись.",
        { userId },
      );
    }
    if (member.role === "ADMIN") {
      assertAdminCanBeRemoved(state, workspaceId, userId);
    }
    if (state.activeTimers.some((timer) => timer.userId === userId)) {
      throw new DomainError(
        "INVALID_INPUT",
        "Перед деактивацией пользователя завершите его активный таймер.",
        { userId },
      );
    }
  }

  const candidate: User = {
    ...current,
    status,
    updatedAt: context.now(),
  };
  return addActivity(
    {
      ...state,
      users: state.users.map((user) => (user.id === userId ? candidate : user)),
    },
    context,
    {
      entityType: "USER",
      entityId: userId,
      actorId,
      eventType: "USER_STATUS_CHANGED",
      before: { status: current.status },
      after: { status },
      metadata: { workspaceId },
    },
  );
}

function createProject(
  state: DomainState,
  actorId: EntityId,
  input: CreateProjectInput,
  context: ResolvedContext,
): DomainState {
  assertPermission(state, actorId, "MANAGE_PROJECTS", input.workspaceId);
  const timestamp = context.now();
  const status = input.status ?? "PLANNED";
  const health =
    status === "PAUSED"
      ? "PAUSED"
      : status === "COMPLETED"
        ? "DONE"
        : input.health ?? "ON_TRACK";
  const project: Project = {
    id: input.id ?? context.createId("project"),
    createdAt: timestamp,
    updatedAt: timestamp,
    workspaceId: input.workspaceId,
    teamId: input.teamId,
    key: normalizeProjectKey(input.key),
    name: input.name.trim(),
    ownerId: input.ownerId,
    status,
    health,
    typeSchemeId:
      input.typeSchemeId ?? state.workItemTypeSchemes[0]?.id ?? "",
    workflowSchemeId:
      input.workflowSchemeId ?? state.workflowSchemes[0]?.id ?? "",
    summary: compactOptionalText(input.summary),
    description: compactOptionalText(input.description),
    startDate: input.startDate,
    targetDate: input.targetDate,
    color: compactOptionalText(input.color),
    nextWorkItemSequence: 1,
  };
  assertProjectValid(state, project);

  return addActivity(
    { ...state, projects: [...state.projects, project] },
    context,
    {
      entityType: "PROJECT",
      entityId: project.id,
      actorId,
      eventType: "PROJECT_CREATED",
      after: { key: project.key, name: project.name, status: project.status },
    },
  );
}

function updateProject(
  state: DomainState,
  actorId: EntityId,
  projectId: EntityId,
  input: UpdateProjectInput,
  context: ResolvedContext,
): DomainState {
  const current = getProjectOrThrow(state, projectId);
  assertPermission(state, actorId, "MANAGE_PROJECTS", current.workspaceId);
  if (current.archivedAt) {
    throw new DomainError("INVALID_INPUT", "Архивированный проект нельзя изменить.");
  }

  const candidate: Project = { ...current, updatedAt: context.now() };
  if (input.key !== undefined) candidate.key = normalizeProjectKey(input.key);
  if (input.name !== undefined) candidate.name = input.name.trim();
  if (input.ownerId !== undefined) candidate.ownerId = input.ownerId;
  if (input.status !== undefined) candidate.status = input.status;
  if (input.health !== undefined) candidate.health = input.health;
  if ("summary" in input) candidate.summary = compactOptionalText(input.summary);
  if ("description" in input)
    candidate.description = compactOptionalText(input.description);
  if ("startDate" in input) candidate.startDate = input.startDate ?? undefined;
  if ("targetDate" in input) candidate.targetDate = input.targetDate ?? undefined;
  if ("color" in input) candidate.color = compactOptionalText(input.color);

  if (candidate.status === "PAUSED") candidate.health = "PAUSED";
  if (candidate.status === "COMPLETED") candidate.health = "DONE";
  if (
    (candidate.status === "ACTIVE" || candidate.status === "PLANNED") &&
    input.health === undefined &&
    (current.health === "PAUSED" || current.health === "DONE")
  ) {
    candidate.health = "ON_TRACK";
  }

  assertProjectValid(state, candidate, current);
  const candidateState = {
    ...state,
    projects: state.projects.map((project) =>
      project.id === projectId ? candidate : project,
    ),
  };
  for (const stage of state.stages.filter((item) => item.projectId === projectId)) {
    assertStageValid(candidateState, stage);
  }

  return addActivity(candidateState, context, {
    entityType: "PROJECT",
    entityId: projectId,
    actorId,
    eventType: "PROJECT_UPDATED",
    before: {
      key: current.key,
      name: current.name,
      ownerId: current.ownerId,
      status: current.status,
      health: current.health,
      startDate: current.startDate,
      targetDate: current.targetDate,
    },
    after: {
      key: candidate.key,
      name: candidate.name,
      ownerId: candidate.ownerId,
      status: candidate.status,
      health: candidate.health,
      startDate: candidate.startDate,
      targetDate: candidate.targetDate,
    },
  });
}

function archiveProject(
  state: DomainState,
  actorId: EntityId,
  projectId: EntityId,
  context: ResolvedContext,
): DomainState {
  const current = getProjectOrThrow(state, projectId);
  assertPermission(state, actorId, "MANAGE_PROJECTS", current.workspaceId);
  if (current.archivedAt) return state;
  const timestamp = context.now();
  const archived: Project = {
    ...current,
    status: "ARCHIVED",
    archivedAt: timestamp,
    updatedAt: timestamp,
  };
  return addActivity(
    {
      ...state,
      projects: state.projects.map((project) =>
        project.id === projectId ? archived : project,
      ),
    },
    context,
    {
      entityType: "PROJECT",
      entityId: projectId,
      actorId,
      eventType: "PROJECT_ARCHIVED",
      before: { status: current.status },
      after: { status: archived.status, archivedAt: timestamp },
    },
  );
}

function getClientCompanyOrThrow(
  state: DomainState,
  clientCompanyId: EntityId,
): ClientCompany {
  const company = state.clientCompanies.find(
    (candidate) => candidate.id === clientCompanyId,
  );
  if (!company) {
    throw new DomainError("NOT_FOUND", "Компания клиента не найдена.", {
      clientCompanyId,
    });
  }
  return company;
}

function getProjectBudgetOrThrow(
  state: DomainState,
  projectBudgetId: EntityId,
): ProjectBudget {
  const budget = state.projectBudgets.find(
    (candidate) => candidate.id === projectBudgetId,
  );
  if (!budget) {
    throw new DomainError("NOT_FOUND", "Бюджет проекта не найден.", {
      projectBudgetId,
    });
  }
  return budget;
}

function getBudgetServiceOrThrow(
  state: DomainState,
  budgetServiceId: EntityId,
): BudgetService {
  const service = state.budgetServices.find(
    (candidate) => candidate.id === budgetServiceId,
  );
  if (!service) {
    throw new DomainError("NOT_FOUND", "Услуга бюджета не найдена.", {
      budgetServiceId,
    });
  }
  return service;
}

function assertFinancialCommandCandidate(candidate: DomainState): void {
  try {
    assertDomainStateIntegrity(candidate);
  } catch (error) {
    if (error instanceof DomainError && error.code === "CORRUPTED_STATE") {
      throw new DomainError("INVALID_INPUT", error.message, error.details);
    }
    throw error;
  }
}

function createClientCompany(
  state: DomainState,
  actorId: EntityId,
  input: CreateClientCompanyInput,
  context: ResolvedContext,
): DomainState {
  assertPermission(state, actorId, "MANAGE_PROJECTS", input.workspaceId);
  assertWorkspaceExists(state, input.workspaceId);
  const timestamp = context.now();
  const company: ClientCompany = {
    id: input.id ?? context.createId("client-company"),
    createdAt: timestamp,
    updatedAt: timestamp,
    workspaceId: input.workspaceId,
    name: normalizeBoundedText(
      input.name,
      "Название компании",
      MAX_CLIENT_COMPANY_NAME_LENGTH,
    ),
  };
  if (state.clientCompanies.some((candidate) => candidate.id === company.id)) {
    throw new DomainError(
      "DUPLICATE_KEY",
      "Компания клиента с таким id уже существует.",
      { clientCompanyId: company.id },
    );
  }
  const candidate = {
    ...state,
    clientCompanies: [...state.clientCompanies, company],
  };
  assertFinancialCommandCandidate(candidate);
  return addActivity(candidate, context, {
    entityType: "CLIENT_COMPANY",
    entityId: company.id,
    actorId,
    eventType: "PROJECT_UPDATED",
    after: { workspaceId: company.workspaceId, name: company.name },
    metadata: { financialAction: "CLIENT_COMPANY_CREATED" },
  });
}

function updateClientCompany(
  state: DomainState,
  actorId: EntityId,
  clientCompanyId: EntityId,
  input: UpdateClientCompanyInput,
  context: ResolvedContext,
): DomainState {
  const current = getClientCompanyOrThrow(state, clientCompanyId);
  assertPermission(state, actorId, "MANAGE_PROJECTS", current.workspaceId);
  if (current.archivedAt) {
    throw new DomainError(
      "INVALID_INPUT",
      "Архивированную компанию клиента нельзя изменить.",
      { clientCompanyId },
    );
  }
  const name = normalizeBoundedText(
    input.name,
    "Название компании",
    MAX_CLIENT_COMPANY_NAME_LENGTH,
  );
  if (name === current.name) return state;
  const updated: ClientCompany = {
    ...current,
    name,
    updatedAt: context.now(),
  };
  const candidate = {
    ...state,
    clientCompanies: state.clientCompanies.map((company) =>
      company.id === clientCompanyId ? updated : company,
    ),
  };
  assertFinancialCommandCandidate(candidate);
  return addActivity(candidate, context, {
    entityType: "CLIENT_COMPANY",
    entityId: clientCompanyId,
    actorId,
    eventType: "PROJECT_UPDATED",
    before: { name: current.name },
    after: { name: updated.name },
    metadata: { financialAction: "CLIENT_COMPANY_UPDATED" },
  });
}

function archiveClientCompany(
  state: DomainState,
  actorId: EntityId,
  clientCompanyId: EntityId,
  context: ResolvedContext,
): DomainState {
  const current = getClientCompanyOrThrow(state, clientCompanyId);
  assertPermission(state, actorId, "MANAGE_PROJECTS", current.workspaceId);
  if (current.archivedAt) return state;
  const timestamp = context.now();
  const archived: ClientCompany = {
    ...current,
    archivedAt: timestamp,
    updatedAt: timestamp,
  };
  const candidate = {
    ...state,
    clientCompanies: state.clientCompanies.map((company) =>
      company.id === clientCompanyId ? archived : company,
    ),
  };
  assertFinancialCommandCandidate(candidate);
  return addActivity(candidate, context, {
    entityType: "CLIENT_COMPANY",
    entityId: clientCompanyId,
    actorId,
    eventType: "PROJECT_UPDATED",
    after: { archivedAt: timestamp },
    metadata: { financialAction: "CLIENT_COMPANY_ARCHIVED" },
  });
}

function assertAssignableClientCompany(
  state: DomainState,
  project: Project,
  clientCompanyId: EntityId | null | undefined,
): EntityId | undefined {
  if (clientCompanyId === null || clientCompanyId === undefined) {
    return undefined;
  }
  const company = getClientCompanyOrThrow(state, clientCompanyId);
  if (company.workspaceId !== project.workspaceId || company.archivedAt) {
    throw new DomainError(
      "INVALID_INPUT",
      "К бюджету можно привязать только активного клиента из рабочей области проекта.",
      { projectId: project.id, clientCompanyId },
    );
  }
  return company.id;
}

function upsertProjectBudget(
  state: DomainState,
  actorId: EntityId,
  input: UpsertProjectBudgetInput,
  context: ResolvedContext,
): DomainState {
  const project = getProjectOrThrow(state, input.projectId);
  assertPermission(state, actorId, "MANAGE_PROJECTS", project.workspaceId);
  assertProjectMutable(project);
  assertFinancialMinorUnits(input.budgetMinor, "Бюджет проекта");
  const current = state.projectBudgets.find(
    (budget) => budget.projectId === project.id,
  );
  const clientCompanyId =
    input.clientCompanyId !== undefined &&
    input.clientCompanyId !== null &&
    current?.clientCompanyId === input.clientCompanyId
      ? input.clientCompanyId
      : assertAssignableClientCompany(state, project, input.clientCompanyId);
  if (current && input.id !== undefined && input.id !== current.id) {
    throw new DomainError(
      "DUPLICATE_KEY",
      "Для проекта уже существует бюджет с другим id.",
      { projectId: project.id, projectBudgetId: current.id },
    );
  }
  if (
    current &&
    current.currencyCode !== input.currencyCode &&
    state.worklogs.some(
      (worklog) =>
        worklog.projectId === project.id &&
        worklog.currencyCodeSnapshot !== undefined,
    )
  ) {
    throw new DomainError(
      "INVALID_INPUT",
      "Валюту бюджета нельзя изменить после появления финансовых worklog snapshots.",
      { projectId: project.id },
    );
  }
  const timestamp = context.now();
  const budget: ProjectBudget = current
    ? {
        ...current,
        clientCompanyId,
        currencyCode: input.currencyCode,
        budgetMinor: input.budgetMinor,
        updatedAt: timestamp,
      }
    : {
        id: input.id ?? context.createId("project-budget"),
        createdAt: timestamp,
        updatedAt: timestamp,
        projectId: project.id,
        clientCompanyId,
        currencyCode: input.currencyCode,
        budgetMinor: input.budgetMinor,
      };
  if (
    !current &&
    state.projectBudgets.some((candidate) => candidate.id === budget.id)
  ) {
    throw new DomainError(
      "DUPLICATE_KEY",
      "Бюджет проекта с таким id уже существует.",
      { projectBudgetId: budget.id },
    );
  }
  const candidate = {
    ...state,
    projectBudgets: current
      ? state.projectBudgets.map((item) =>
          item.id === current.id ? budget : item,
        )
      : [...state.projectBudgets, budget],
  };
  assertFinancialCommandCandidate(candidate);
  return addActivity(candidate, context, {
    entityType: "PROJECT",
    entityId: project.id,
    actorId,
    eventType: "PROJECT_UPDATED",
    before: current
      ? {
          clientCompanyId: current.clientCompanyId,
          currencyCode: current.currencyCode,
          budgetMinor: current.budgetMinor,
        }
      : undefined,
    after: {
      projectId: project.id,
      clientCompanyId: budget.clientCompanyId,
      currencyCode: budget.currencyCode,
      budgetMinor: budget.budgetMinor,
    },
    metadata: {
      financialAction: "PROJECT_BUDGET_UPSERTED",
      projectBudgetId: budget.id,
    },
  });
}

function createBudgetService(
  state: DomainState,
  actorId: EntityId,
  input: CreateBudgetServiceInput,
  context: ResolvedContext,
): DomainState {
  const projectBudget = getProjectBudgetOrThrow(state, input.projectBudgetId);
  const project = getProjectOrThrow(state, projectBudget.projectId);
  assertPermission(state, actorId, "MANAGE_PROJECTS", project.workspaceId);
  assertProjectMutable(project);
  const timestamp = context.now();
  const service: BudgetService = {
    id: input.id ?? context.createId("budget-service"),
    createdAt: timestamp,
    updatedAt: timestamp,
    projectBudgetId: projectBudget.id,
    name: normalizeBoundedText(
      input.name,
      "Название услуги",
      MAX_BUDGET_SERVICE_NAME_LENGTH,
    ),
    billingModel: input.billingModel,
    budgetMinor: input.budgetMinor,
    billableRateMinorPerHour: input.billableRateMinorPerHour,
    costRateMinorPerHour: input.costRateMinorPerHour,
  };
  if (state.budgetServices.some((candidate) => candidate.id === service.id)) {
    throw new DomainError(
      "DUPLICATE_KEY",
      "Услуга бюджета с таким id уже существует.",
      { budgetServiceId: service.id },
    );
  }
  const candidate = {
    ...state,
    budgetServices: [...state.budgetServices, service],
  };
  assertFinancialCommandCandidate(candidate);
  return addActivity(candidate, context, {
    entityType: "PROJECT",
    entityId: project.id,
    actorId,
    eventType: "PROJECT_UPDATED",
    after: {
      projectBudgetId: service.projectBudgetId,
      name: service.name,
      billingModel: service.billingModel,
      budgetMinor: service.budgetMinor,
      billableRateMinorPerHour: service.billableRateMinorPerHour,
      costRateMinorPerHour: service.costRateMinorPerHour,
    },
    metadata: {
      financialAction: "BUDGET_SERVICE_CREATED",
      budgetServiceId: service.id,
    },
  });
}

function updateBudgetService(
  state: DomainState,
  actorId: EntityId,
  budgetServiceId: EntityId,
  input: UpdateBudgetServiceInput,
  context: ResolvedContext,
): DomainState {
  const current = getBudgetServiceOrThrow(state, budgetServiceId);
  const projectBudget = getProjectBudgetOrThrow(state, current.projectBudgetId);
  const project = getProjectOrThrow(state, projectBudget.projectId);
  assertPermission(state, actorId, "MANAGE_PROJECTS", project.workspaceId);
  assertProjectMutable(project);
  if (current.archivedAt) {
    throw new DomainError(
      "INVALID_INPUT",
      "Архивированную услугу бюджета нельзя изменить.",
      { budgetServiceId },
    );
  }
  if (
    input.billingModel !== undefined &&
    input.billingModel !== current.billingModel &&
    state.worklogs.some(
      (worklog) => worklog.budgetServiceId === current.id,
    )
  ) {
    throw new DomainError(
      "INVALID_INPUT",
      "Модель биллинга услуги нельзя изменить после появления записей времени. Создайте новую услугу.",
      { budgetServiceId },
    );
  }
  const candidateService: BudgetService = { ...current };
  if (input.name !== undefined) {
    candidateService.name = normalizeBoundedText(
      input.name,
      "Название услуги",
      MAX_BUDGET_SERVICE_NAME_LENGTH,
    );
  }
  if (input.billingModel !== undefined) {
    candidateService.billingModel = input.billingModel;
  }
  if ("budgetMinor" in input) {
    if (input.budgetMinor === null) delete candidateService.budgetMinor;
    else candidateService.budgetMinor = input.budgetMinor;
  }
  if ("billableRateMinorPerHour" in input) {
    if (input.billableRateMinorPerHour === null) {
      delete candidateService.billableRateMinorPerHour;
    } else {
      candidateService.billableRateMinorPerHour =
        input.billableRateMinorPerHour;
    }
  }
  if (input.costRateMinorPerHour !== undefined) {
    candidateService.costRateMinorPerHour = input.costRateMinorPerHour;
  }
  const changed =
    candidateService.name !== current.name ||
    candidateService.billingModel !== current.billingModel ||
    candidateService.budgetMinor !== current.budgetMinor ||
    candidateService.billableRateMinorPerHour !==
      current.billableRateMinorPerHour ||
    candidateService.costRateMinorPerHour !== current.costRateMinorPerHour;
  if (!changed) return state;
  candidateService.updatedAt = context.now();
  const candidate = {
    ...state,
    budgetServices: state.budgetServices.map((service) =>
      service.id === budgetServiceId ? candidateService : service,
    ),
  };
  assertFinancialCommandCandidate(candidate);
  return addActivity(candidate, context, {
    entityType: "PROJECT",
    entityId: project.id,
    actorId,
    eventType: "PROJECT_UPDATED",
    before: {
      name: current.name,
      billingModel: current.billingModel,
      budgetMinor: current.budgetMinor,
      billableRateMinorPerHour: current.billableRateMinorPerHour,
      costRateMinorPerHour: current.costRateMinorPerHour,
    },
    after: {
      name: candidateService.name,
      billingModel: candidateService.billingModel,
      budgetMinor: candidateService.budgetMinor,
      billableRateMinorPerHour: candidateService.billableRateMinorPerHour,
      costRateMinorPerHour: candidateService.costRateMinorPerHour,
    },
    metadata: {
      financialAction: "BUDGET_SERVICE_UPDATED",
      budgetServiceId,
    },
  });
}

function archiveBudgetService(
  state: DomainState,
  actorId: EntityId,
  budgetServiceId: EntityId,
  context: ResolvedContext,
): DomainState {
  const current = getBudgetServiceOrThrow(state, budgetServiceId);
  const projectBudget = getProjectBudgetOrThrow(state, current.projectBudgetId);
  const project = getProjectOrThrow(state, projectBudget.projectId);
  assertPermission(state, actorId, "MANAGE_PROJECTS", project.workspaceId);
  assertProjectMutable(project);
  if (current.archivedAt) return state;
  const timestamp = context.now();
  const archived: BudgetService = {
    ...current,
    archivedAt: timestamp,
    updatedAt: timestamp,
  };
  const candidate = {
    ...state,
    budgetServices: state.budgetServices.map((service) =>
      service.id === budgetServiceId ? archived : service,
    ),
  };
  assertFinancialCommandCandidate(candidate);
  return addActivity(candidate, context, {
    entityType: "PROJECT",
    entityId: project.id,
    actorId,
    eventType: "PROJECT_UPDATED",
    after: { archivedAt: timestamp },
    metadata: {
      financialAction: "BUDGET_SERVICE_ARCHIVED",
      budgetServiceId,
    },
  });
}

function assertActiveServiceForProject(
  state: DomainState,
  budgetServiceId: EntityId,
  projectId: EntityId,
): BudgetService {
  const service = getBudgetServiceOrThrow(state, budgetServiceId);
  const budget = getProjectBudgetOrThrow(state, service.projectBudgetId);
  if (service.archivedAt || budget.projectId !== projectId) {
    throw new DomainError(
      "INVALID_INPUT",
      "Можно выбрать только активную услугу бюджета этого проекта.",
      { budgetServiceId, projectId },
    );
  }
  return service;
}

function assignWorkItemBudgetService(
  state: DomainState,
  actorId: EntityId,
  workItemId: EntityId,
  budgetServiceId: EntityId | null,
  context: ResolvedContext,
): DomainState {
  const current = getWorkItemOrThrow(state, workItemId);
  const project = getProjectOrThrow(state, current.projectId);
  assertPermission(state, actorId, "MANAGE_PROJECTS", project.workspaceId);
  assertProjectMutable(project);
  if (current.archivedAt) {
    throw new DomainError(
      "INVALID_INPUT",
      "Архивированной задаче нельзя назначить финансовую услугу.",
      { workItemId },
    );
  }
  if (budgetServiceId) {
    assertActiveServiceForProject(state, budgetServiceId, project.id);
  }
  const nextBudgetServiceId = budgetServiceId ?? undefined;
  if (current.budgetServiceId === nextBudgetServiceId) return state;
  const updated: WorkItem = {
    ...current,
    budgetServiceId: nextBudgetServiceId,
    updatedAt: context.now(),
  };
  const candidate = {
    ...state,
    workItems: state.workItems.map((item) =>
      item.id === workItemId ? updated : item,
    ),
  };
  assertWorkItemPlacementValid(candidate, updated);
  return addActivity(candidate, context, {
    entityType: "WORK_ITEM",
    entityId: workItemId,
    actorId,
    eventType: "WORK_ITEM_UPDATED",
    before: { budgetServiceId: current.budgetServiceId },
    after: { budgetServiceId: updated.budgetServiceId },
    metadata: { financialAction: "BUDGET_SERVICE_ASSIGNED" },
  });
}

function assignResourceBookingBudgetService(
  state: DomainState,
  actorId: EntityId,
  bookingId: EntityId,
  budgetServiceId: EntityId | null,
  context: ResolvedContext,
): DomainState {
  const current = getResourceBookingOrThrow(state, bookingId);
  const project = getProjectOrThrow(state, current.projectId);
  assertPermission(state, actorId, "MANAGE_RESOURCES", current.workspaceId);
  assertProjectAcceptsResourceChanges(project);
  if (budgetServiceId) {
    assertActiveServiceForProject(state, budgetServiceId, project.id);
  }
  const nextBudgetServiceId = budgetServiceId ?? undefined;
  if (current.budgetServiceId === nextBudgetServiceId) return state;
  const updated: ResourceBooking = {
    ...current,
    budgetServiceId: nextBudgetServiceId,
    updatedAt: context.now(),
  };
  const candidate = {
    ...state,
    resourceBookings: state.resourceBookings.map((booking) =>
      booking.id === bookingId ? updated : booking,
    ),
  };
  assertResourceCommandCandidate(() =>
    assertResourceBookingValid(candidate, updated),
  );
  return addActivity(candidate, context, {
    entityType: "RESOURCE_BOOKING",
    entityId: bookingId,
    actorId,
    eventType: "RESOURCE_BOOKING_UPDATED",
    before: { budgetServiceId: current.budgetServiceId },
    after: { budgetServiceId: updated.budgetServiceId },
    metadata: { financialAction: "BUDGET_SERVICE_ASSIGNED" },
  });
}

function createStage(
  state: DomainState,
  actorId: EntityId,
  input: CreateStageInput,
  context: ResolvedContext,
): DomainState {
  const project = getProjectOrThrow(state, input.projectId);
  assertPermission(state, actorId, "MANAGE_STAGES", project.workspaceId);
  assertProjectMutable(project);
  const timestamp = context.now();
  const projectStages = state.stages.filter(
    (stage) => stage.projectId === input.projectId,
  );
  const stage: ProjectStage = {
    id: input.id ?? context.createId("stage"),
    createdAt: timestamp,
    updatedAt: timestamp,
    projectId: input.projectId,
    sequence:
      input.sequence ??
      projectStages.reduce((maximum, item) => Math.max(maximum, item.sequence), 0) +
        1,
    title: input.title.trim(),
    startDate: input.startDate,
    endDate: input.endDate,
    description: compactOptionalText(input.description),
  };
  assertStageValid(state, stage);
  return addActivity(
    { ...state, stages: [...state.stages, stage] },
    context,
    {
      entityType: "STAGE",
      entityId: stage.id,
      actorId,
      eventType: "STAGE_CREATED",
      after: { projectId: stage.projectId, sequence: stage.sequence, title: stage.title },
    },
  );
}

function updateStage(
  state: DomainState,
  actorId: EntityId,
  stageId: EntityId,
  input: UpdateStageInput,
  context: ResolvedContext,
): DomainState {
  const current = getStageOrThrow(state, stageId);
  const project = getProjectOrThrow(state, current.projectId);
  assertPermission(state, actorId, "MANAGE_STAGES", project.workspaceId);
  assertProjectMutable(project);
  const candidate: ProjectStage = { ...current, updatedAt: context.now() };
  if (input.title !== undefined) candidate.title = input.title.trim();
  if (input.startDate !== undefined) candidate.startDate = input.startDate;
  if (input.endDate !== undefined) candidate.endDate = input.endDate;
  if ("description" in input)
    candidate.description = compactOptionalText(input.description);
  assertStageValid(state, candidate);

  return addActivity(
    {
      ...state,
      stages: state.stages.map((stage) => (stage.id === stageId ? candidate : stage)),
    },
    context,
    {
      entityType: "STAGE",
      entityId: stageId,
      actorId,
      eventType: "STAGE_UPDATED",
      before: {
        title: current.title,
        startDate: current.startDate,
        endDate: current.endDate,
      },
      after: {
        title: candidate.title,
        startDate: candidate.startDate,
        endDate: candidate.endDate,
      },
    },
  );
}

function reorderStages(
  state: DomainState,
  actorId: EntityId,
  projectId: EntityId,
  orderedStageIds: EntityId[],
  context: ResolvedContext,
): DomainState {
  const project = getProjectOrThrow(state, projectId);
  assertPermission(state, actorId, "MANAGE_STAGES", project.workspaceId);
  assertProjectMutable(project);
  const projectStages = state.stages.filter((stage) => stage.projectId === projectId);
  if (
    orderedStageIds.length !== projectStages.length ||
    new Set(orderedStageIds).size !== orderedStageIds.length ||
    projectStages.some((stage) => !orderedStageIds.includes(stage.id))
  ) {
    throw new DomainError(
      "INVALID_INPUT",
      "Новый порядок должен содержать все этапы проекта ровно по одному разу.",
    );
  }
  const timestamp = context.now();
  const sequenceById = new Map(
    orderedStageIds.map((stageId, index) => [stageId, index + 1]),
  );
  const stages = state.stages.map((stage) => {
    const sequence = sequenceById.get(stage.id);
    return sequence === undefined ? stage : { ...stage, sequence, updatedAt: timestamp };
  });
  return addActivity({ ...state, stages }, context, {
    entityType: "PROJECT",
    entityId: projectId,
    actorId,
    eventType: "STAGE_REORDERED",
    before: {
      orderedStageIds: [...projectStages]
        .sort((left, right) => left.sequence - right.sequence)
        .map((stage) => stage.id),
    },
    after: { orderedStageIds },
  });
}

function deleteStage(
  state: DomainState,
  actorId: EntityId,
  stageId: EntityId,
  context: ResolvedContext,
): DomainState {
  const stage = getStageOrThrow(state, stageId);
  const project = getProjectOrThrow(state, stage.projectId);
  assertPermission(state, actorId, "MANAGE_STAGES", project.workspaceId);
  assertProjectMutable(project);
  if (
    state.workItems.some(
      (item) => item.projectId === project.id && getEffectiveStageId(state, item) === stageId,
    )
  ) {
    throw new DomainError(
      "ENTITY_IN_USE",
      "Нельзя удалить этап, пока к нему привязаны рабочие элементы.",
    );
  }
  const timestamp = context.now();
  const remainingProjectStages = state.stages
    .filter((candidate) => candidate.projectId === project.id && candidate.id !== stageId)
    .sort((left, right) => left.sequence - right.sequence);
  const sequenceById = new Map(
    remainingProjectStages.map((candidate, index) => [candidate.id, index + 1]),
  );
  const stages = state.stages
    .filter((candidate) => candidate.id !== stageId)
    .map((candidate) => {
      const sequence = sequenceById.get(candidate.id);
      return sequence === undefined
        ? candidate
        : { ...candidate, sequence, updatedAt: timestamp };
    });
  return addActivity({ ...state, stages }, context, {
    entityType: "STAGE",
    entityId: stageId,
    actorId,
    eventType: "STAGE_DELETED",
    before: { projectId: stage.projectId, sequence: stage.sequence, title: stage.title },
  });
}

function defaultTypeId(state: DomainState, project: Project): EntityId {
  const scheme = state.workItemTypeSchemes.find(
    (candidate) => candidate.id === project.typeSchemeId,
  );
  const task = state.workItemTypes.find(
    (candidate) => candidate.key === "TASK" && scheme?.workItemTypeIds.includes(candidate.id),
  );
  if (!task) {
    throw new DomainError("INVALID_INPUT", "В проекте не настроен тип «Задача» по умолчанию.");
  }
  return task.id;
}

function getNextWorkItemSequence(
  state: DomainState,
  project: Project,
): number {
  return (
    project.nextWorkItemSequence ??
    state.workItems
      .filter((item) => item.projectId === project.id)
      .reduce((maximum, item) => Math.max(maximum, item.sequence), 0) +
      1
  );
}

function createWorkItem(
  state: DomainState,
  actorId: EntityId,
  input: CreateWorkItemInput,
  context: ResolvedContext,
): DomainState {
  const project = getProjectOrThrow(state, input.projectId);
  assertPermission(state, actorId, "CREATE_WORK_ITEMS", project.workspaceId);
  assertProjectMutable(project);
  const timestamp = context.now();
  const typeId = input.typeId ?? defaultTypeId(state, project);
  const status = input.statusId
    ? getWorkflowStatusOrThrow(state, input.statusId)
    : getInitialStatusForType(state, project.id, typeId);
  const sequence = getNextWorkItemSequence(state, project);
  const item: WorkItem = {
    id: input.id ?? context.createId("work-item"),
    createdAt: timestamp,
    updatedAt: timestamp,
    projectId: project.id,
    sequence,
    typeId,
    title: input.title.trim(),
    statusId: status.id,
    reporterId: input.reporterId ?? actorId,
    priority: input.priority ?? "MEDIUM",
    planningBucket: input.planningBucket ?? "BACKLOG",
    description: compactOptionalText(input.description),
    assigneeId: input.assigneeId,
    startDate: input.startDate,
    dueDate: input.dueDate,
    originalEstimateMinutes: input.originalEstimateMinutes,
    remainingEstimateMinutes: input.remainingEstimateMinutes,
    labels: normalizeLabels(input.labels ?? []),
    parentId: input.parentId,
    directStageId: input.directStageId,
    completedAt: status.category === "DONE" ? timestamp : undefined,
  };
  const candidateState = {
    ...state,
    projects: state.projects.map((candidate) =>
      candidate.id === project.id
        ? {
            ...candidate,
            nextWorkItemSequence: sequence + 1,
            updatedAt: timestamp,
          }
        : candidate,
    ),
    workItems: [...state.workItems, item],
  };
  assertWorkItemPlacementValid(candidateState, item);
  const notifiedState = item.assigneeId
    ? addNotifications(candidateState, context, item, actorId, [
        { userId: item.assigneeId, kind: "ASSIGNED" },
      ])
    : candidateState;

  return addActivity(notifiedState, context, {
    entityType: "WORK_ITEM",
    entityId: item.id,
    actorId,
    eventType: "WORK_ITEM_CREATED",
    after: {
      projectId: item.projectId,
      sequence: item.sequence,
      typeId: item.typeId,
      title: item.title,
      statusId: item.statusId,
      planningBucket: item.planningBucket,
      assigneeId: item.assigneeId,
      startDate: item.startDate,
      dueDate: item.dueDate,
      originalEstimateMinutes: item.originalEstimateMinutes,
      remainingEstimateMinutes: item.remainingEstimateMinutes,
      parentId: item.parentId,
      effectiveStageId: getEffectiveStageId(candidateState, item),
    },
  });
}

function updateWorkItem(
  state: DomainState,
  actorId: EntityId,
  workItemId: EntityId,
  input: UpdateWorkItemInput,
  context: ResolvedContext,
): DomainState {
  const current = getWorkItemOrThrow(state, workItemId);
  const project = getProjectOrThrow(state, current.projectId);
  assertPermission(state, actorId, "EDIT_WORK_ITEMS", project.workspaceId);
  assertProjectMutable(project);
  if (current.archivedAt) {
    throw new DomainError("INVALID_INPUT", "Архивированный элемент нельзя изменить.");
  }
  const beforeEffectiveStageId = getEffectiveStageId(state, current);
  const candidate: WorkItem = { ...current, updatedAt: context.now() };

  if (input.title !== undefined) candidate.title = input.title.trim();
  if (input.typeId !== undefined) candidate.typeId = input.typeId;
  if ("description" in input)
    candidate.description = compactOptionalText(input.description);
  if ("assigneeId" in input) {
    if (input.assigneeId === null) delete candidate.assigneeId;
    else candidate.assigneeId = input.assigneeId;
  }
  if (input.priority !== undefined) candidate.priority = input.priority;
  if ("startDate" in input) {
    if (input.startDate === null) delete candidate.startDate;
    else candidate.startDate = input.startDate;
  }
  if ("dueDate" in input) {
    if (input.dueDate === null) delete candidate.dueDate;
    else candidate.dueDate = input.dueDate;
  }
  if ("originalEstimateMinutes" in input) {
    if (input.originalEstimateMinutes === null) {
      delete candidate.originalEstimateMinutes;
    } else {
      candidate.originalEstimateMinutes = input.originalEstimateMinutes;
    }
  }
  if ("remainingEstimateMinutes" in input) {
    if (input.remainingEstimateMinutes === null) {
      delete candidate.remainingEstimateMinutes;
    } else {
      candidate.remainingEstimateMinutes = input.remainingEstimateMinutes;
    }
  }
  if (input.labels !== undefined) candidate.labels = normalizeLabels(input.labels);
  if ("parentId" in input) {
    if (input.parentId === null) delete candidate.parentId;
    else {
      candidate.parentId = input.parentId;
      delete candidate.directStageId;
    }
  }
  if ("directStageId" in input) {
    if (input.directStageId === null) delete candidate.directStageId;
    else candidate.directStageId = input.directStageId;
  }

  const newWorkflow = getWorkflowForType(state, project.id, candidate.typeId);
  if (
    !state.workflowStatuses.some(
      (status) => status.id === candidate.statusId && status.workflowId === newWorkflow.id,
    )
  ) {
    throw new DomainError(
      "INVALID_INPUT",
      "Смена типа требует миграции текущего статуса в другой workflow.",
    );
  }

  const candidateState = {
    ...state,
    workItems: state.workItems.map((item) =>
      item.id === workItemId ? candidate : item,
    ),
  };
  assertWorkItemPlacementValid(candidateState, candidate);
  for (const child of getWorkItemChildren(candidateState, candidate.id)) {
    assertWorkItemPlacementValid(candidateState, child);
  }
  const afterEffectiveStageId = getEffectiveStageId(candidateState, candidate);
  const notifiedState =
    candidate.assigneeId && candidate.assigneeId !== current.assigneeId
      ? addNotifications(candidateState, context, candidate, actorId, [
          { userId: candidate.assigneeId, kind: "ASSIGNED" },
        ])
      : candidateState;

  return addActivity(notifiedState, context, {
    entityType: "WORK_ITEM",
    entityId: workItemId,
    actorId,
    eventType: "WORK_ITEM_UPDATED",
    before: {
      title: current.title,
      typeId: current.typeId,
      assigneeId: current.assigneeId,
      priority: current.priority,
      startDate: current.startDate,
      dueDate: current.dueDate,
      originalEstimateMinutes: current.originalEstimateMinutes,
      remainingEstimateMinutes: current.remainingEstimateMinutes,
      labels: current.labels,
      parentId: current.parentId,
      directStageId: current.directStageId,
      effectiveStageId: beforeEffectiveStageId,
    },
    after: {
      title: candidate.title,
      typeId: candidate.typeId,
      assigneeId: candidate.assigneeId,
      priority: candidate.priority,
      startDate: candidate.startDate,
      dueDate: candidate.dueDate,
      originalEstimateMinutes: candidate.originalEstimateMinutes,
      remainingEstimateMinutes: candidate.remainingEstimateMinutes,
      labels: candidate.labels,
      parentId: candidate.parentId,
      directStageId: candidate.directStageId,
      effectiveStageId: afterEffectiveStageId,
    },
  });
}

function bulkUpdateWorkItems(
  state: DomainState,
  actorId: EntityId,
  workItemIds: EntityId[],
  input: BulkUpdateWorkItemsInput,
  context: ResolvedContext,
): DomainState {
  if (workItemIds.length === 0 || workItemIds.length > 100) {
    throw new DomainError(
      "INVALID_INPUT",
      "Для массового изменения выберите от 1 до 100 задач.",
    );
  }
  if (new Set(workItemIds).size !== workItemIds.length) {
    throw new DomainError(
      "INVALID_INPUT",
      "Список задач для массового изменения содержит повторы.",
    );
  }
  if (
    !["statusId", "assigneeId", "priority", "planningBucket", "stageId"].some(
      (key) => key in input,
    )
  ) {
    throw new DomainError("INVALID_INPUT", "Не выбраны поля для массового изменения.");
  }

  const items = workItemIds.map((workItemId) => getWorkItemOrThrow(state, workItemId));
  const projects = items.map((item) => getProjectOrThrow(state, item.projectId));
  const transitionByWorkItemId = new Map<
    EntityId,
    { id: EntityId; name: string }
  >();
  for (const [index, item] of items.entries()) {
    const project = projects[index];
    assertPermission(state, actorId, "EDIT_WORK_ITEMS", project.workspaceId);
    assertProjectMutable(project);
    if (item.archivedAt) {
      throw new DomainError(
        "INVALID_INPUT",
        "Архивные задачи нельзя изменять массово.",
        { workItemId: item.id },
      );
    }
    if (
      "assigneeId" in input &&
      input.assigneeId !== null &&
      !isActiveWorkspaceMember(state, input.assigneeId!, project.workspaceId)
    ) {
      throw new DomainError(
        "INVALID_INPUT",
        "Исполнитель должен быть активным участником рабочей области задачи.",
        { workItemId: item.id, assigneeId: input.assigneeId },
      );
    }
    if (input.statusId !== undefined && input.statusId !== item.statusId) {
      const transition = state.workflowTransitions.find(
        (candidate) =>
          candidate.toStatusId === input.statusId &&
          (candidate.fromStatusId === "ANY" || candidate.fromStatusId === item.statusId) &&
          getWorkflowForType(state, item.projectId, item.typeId).id ===
            candidate.workflowId,
      );
      if (!transition) {
        throw new DomainError(
          "INVALID_TRANSITION",
          "Для одной или нескольких задач переход в выбранный статус недоступен.",
          { workItemId: item.id, statusId: input.statusId },
        );
      }
      assertTransitionAvailable(state, item.id, transition.id, actorId);
      transitionByWorkItemId.set(item.id, {
        id: transition.id,
        name: transition.name,
      });
    }
  }

  if ("stageId" in input) {
    const projectIds = new Set(items.map((item) => item.projectId));
    if (projectIds.size !== 1) {
      throw new DomainError(
        "INVALID_STAGE",
        "Этап можно массово изменить только у задач одного проекта.",
      );
    }
    if (input.stageId !== null) {
      const stage = getStageOrThrow(state, input.stageId!);
      if (stage.projectId !== items[0].projectId) {
        throw new DomainError(
          "INVALID_STAGE",
          "Выбранный этап не принадлежит проекту задач.",
          { stageId: stage.id, projectId: items[0].projectId },
        );
      }
    }
  }

  const timestamp = context.now();
  const changedById = new Map<EntityId, { before: WorkItem; after: WorkItem }>();
  for (const item of items) {
    const candidate: WorkItem = { ...item };
    if (input.statusId !== undefined && input.statusId !== candidate.statusId) {
      candidate.statusId = input.statusId;
      const status = getWorkflowStatusOrThrow(state, input.statusId);
      candidate.completedAt =
        status.category === "DONE" ? candidate.completedAt ?? timestamp : undefined;
    }
    if ("assigneeId" in input) {
      if (input.assigneeId === null) delete candidate.assigneeId;
      else candidate.assigneeId = input.assigneeId;
    }
    if (input.priority !== undefined) candidate.priority = input.priority;
    if (input.planningBucket !== undefined) {
      candidate.planningBucket = input.planningBucket;
    }
    if ("stageId" in input) {
      if (input.stageId === null) delete candidate.directStageId;
      else candidate.directStageId = input.stageId;
    }

    const changed =
      candidate.statusId !== item.statusId ||
      candidate.assigneeId !== item.assigneeId ||
      candidate.priority !== item.priority ||
      candidate.planningBucket !== item.planningBucket ||
      candidate.directStageId !== item.directStageId;
    if (changed) {
      candidate.updatedAt = timestamp;
      changedById.set(item.id, { before: item, after: candidate });
    }
  }
  if (changedById.size === 0) return state;

  const candidateState: DomainState = {
    ...state,
    workItems: state.workItems.map(
      (item) => changedById.get(item.id)?.after ?? item,
    ),
  };
  for (const { after } of changedById.values()) {
    assertWorkItemPlacementValid(candidateState, after);
    for (const child of getWorkItemChildren(candidateState, after.id)) {
      assertWorkItemPlacementValid(candidateState, child);
    }
  }

  let nextState = candidateState;
  for (const { before, after } of changedById.values()) {
    const pendingNotifications: PendingNotification[] = [];
    if (after.assigneeId && after.assigneeId !== before.assigneeId) {
      pendingNotifications.push({ userId: after.assigneeId, kind: "ASSIGNED" });
    }
    if (after.statusId !== before.statusId) {
      pendingNotifications.push(
        ...(after.watcherIds ?? []).map((userId) => ({
          userId,
          kind: "WATCHED_STATUS" as const,
        })),
      );
    }
    if (pendingNotifications.length > 0) {
      nextState = addNotifications(
        nextState,
        context,
        after,
        actorId,
        pendingNotifications,
      );
    }
    const transition = transitionByWorkItemId.get(after.id);
    nextState = addActivity(nextState, context, {
      entityType: "WORK_ITEM",
      entityId: after.id,
      actorId,
      eventType: "WORK_ITEM_UPDATED",
      before: {
        statusId: before.statusId,
        assigneeId: before.assigneeId,
        priority: before.priority,
        planningBucket: before.planningBucket,
        directStageId: before.directStageId,
      },
      after: {
        statusId: after.statusId,
        assigneeId: after.assigneeId,
        priority: after.priority,
        planningBucket: after.planningBucket,
        directStageId: after.directStageId,
      },
      metadata: {
        bulk: true,
        ...(transition
          ? { transitionId: transition.id, transitionName: transition.name }
          : {}),
      },
    });
  }
  return nextState;
}

function resolveMovedStatusId(
  state: DomainState,
  item: WorkItem,
  targetProjectId: EntityId,
): EntityId {
  const targetWorkflow = getWorkflowForType(
    state,
    targetProjectId,
    item.typeId,
  );
  const currentStatus = getWorkflowStatusOrThrow(state, item.statusId);
  const targetStatuses = state.workflowStatuses
    .filter((status) => status.workflowId === targetWorkflow.id)
    .toSorted((left, right) => left.order - right.order);

  const mappedStatus =
    targetStatuses.find((status) => status.key === currentStatus.key)?.id ??
    targetStatuses.find((status) => status.category === currentStatus.category)
      ?.id;
  if (!mappedStatus) {
    throw new DomainError(
      "INVALID_INPUT",
      `Статус «${currentStatus.name}» дочерней задачи нельзя безопасно сопоставить с workflow целевого проекта.`,
      {
        workItemId: item.id,
        statusId: item.statusId,
        targetProjectId,
      },
    );
  }
  return mappedStatus;
}

function moveWorkItem(
  state: DomainState,
  actorId: EntityId,
  workItemId: EntityId,
  input: MoveWorkItemInput,
  context: ResolvedContext,
): DomainState {
  const current = getWorkItemOrThrow(state, workItemId);
  const sourceProject = getProjectOrThrow(state, current.projectId);
  const targetProject = getProjectOrThrow(state, input.projectId);
  assertPermission(
    state,
    actorId,
    "EDIT_WORK_ITEMS",
    sourceProject.workspaceId,
  );
  assertPermission(
    state,
    actorId,
    "CREATE_WORK_ITEMS",
    targetProject.workspaceId,
  );
  assertProjectMutable(sourceProject);
  assertProjectMutable(targetProject);

  if (current.archivedAt) {
    throw new DomainError(
      "INVALID_INPUT",
      "Архивную задачу нельзя перенести в другой проект.",
    );
  }
  if (sourceProject.id === targetProject.id) {
    throw new DomainError(
      "INVALID_INPUT",
      "Выберите другой проект для переноса задачи.",
    );
  }
  if (sourceProject.workspaceId !== targetProject.workspaceId) {
    throw new DomainError(
      "INVALID_INPUT",
      "Перенос между рабочими областями пока не поддерживается.",
    );
  }

  const requestedStatus = getWorkflowStatusOrThrow(state, input.statusId);
  const targetWorkflow = getWorkflowForType(
    state,
    targetProject.id,
    input.typeId,
  );
  if (requestedStatus.workflowId !== targetWorkflow.id) {
    throw new DomainError(
      "INVALID_INPUT",
      "Выбранный статус не принадлежит workflow целевого проекта.",
    );
  }

  const descendants = getWorkItemDescendants(state, current.id);
  const movedItems = [current, ...descendants];
  const movedItemIds = new Set(movedItems.map((item) => item.id));
  if (
    state.resourceBookings.some(
      (booking) => booking.workItemId && movedItemIds.has(booking.workItemId),
    )
  ) {
    assertPermission(
      state,
      actorId,
      "MANAGE_RESOURCES",
      sourceProject.workspaceId,
    );
    assertProjectAcceptsResourceChanges(sourceProject);
    assertProjectAcceptsResourceChanges(targetProject);
  }
  const sourceNextSequence = getNextWorkItemSequence(state, sourceProject);
  const targetSequenceStart = getNextWorkItemSequence(state, targetProject);
  const timestamp = context.now();
  const sequenceById = new Map(
    movedItems.map((item, index) => [
      item.id,
      targetSequenceStart + index,
    ]),
  );

  const movedById = new Map<EntityId, WorkItem>();
  for (const item of movedItems) {
    const isRoot = item.id === current.id;
    const statusId = isRoot
      ? requestedStatus.id
      : resolveMovedStatusId(state, item, targetProject.id);
    const status = getWorkflowStatusOrThrow(state, statusId);
    const moved: WorkItem = {
      ...item,
      projectId: targetProject.id,
      // Financial classifications are project-scoped. Historical worklogs keep
      // their own projectId and snapshots; the moved task must be reclassified.
      budgetServiceId: undefined,
      sequence: sequenceById.get(item.id)!,
      previousKeys: [
        ...new Set([
          ...(item.previousKeys ?? []),
          `${sourceProject.key}-${item.sequence}`,
        ]),
      ],
      statusId,
      updatedAt: timestamp,
      completedAt:
        status.category === "DONE" ? item.completedAt ?? timestamp : undefined,
      ...(isRoot
        ? {
            typeId: input.typeId,
            parentId: input.parentId,
            directStageId: input.parentId ? undefined : input.directStageId,
          }
        : {}),
    };
    movedById.set(item.id, moved);
  }

  const candidateState: DomainState = {
    ...state,
    projects: state.projects.map((project) => {
      if (project.id === sourceProject.id) {
        return {
          ...project,
          nextWorkItemSequence: sourceNextSequence,
          updatedAt: timestamp,
        };
      }
      if (project.id === targetProject.id) {
        return {
          ...project,
          nextWorkItemSequence: targetSequenceStart + movedItems.length,
          updatedAt: timestamp,
        };
      }
      return project;
    }),
    workItems: state.workItems.map(
      (item) => movedById.get(item.id) ?? item,
    ),
    resourceBookings: state.resourceBookings.map((booking) =>
      booking.workItemId && movedById.has(booking.workItemId)
        ? {
            ...booking,
            workspaceId: targetProject.workspaceId,
            projectId: targetProject.id,
            budgetServiceId: undefined,
            updatedAt: timestamp,
          }
        : booking,
    ),
  };
  for (const item of movedById.values()) {
    assertWorkItemPlacementValid(candidateState, item);
  }
  const movedBookingIds = new Set(
    state.resourceBookings
      .filter(
        (booking) => booking.workItemId && movedById.has(booking.workItemId),
      )
      .map((booking) => booking.id),
  );
  for (const booking of candidateState.resourceBookings) {
    if (movedBookingIds.has(booking.id)) {
      assertResourceBookingValid(candidateState, booking);
    }
  }

  const movedRoot = movedById.get(current.id)!;
  let movedState = candidateState;
  for (const bookingId of movedBookingIds) {
    const before = getResourceBookingOrThrow(state, bookingId);
    const after = getResourceBookingOrThrow(candidateState, bookingId);
    movedState = addActivity(movedState, context, {
      entityType: "RESOURCE_BOOKING",
      entityId: bookingId,
      actorId,
      eventType: "RESOURCE_BOOKING_UPDATED",
      before: { projectId: before.projectId, workItemId: before.workItemId },
      after: { projectId: after.projectId, workItemId: after.workItemId },
      metadata: { reason: "WORK_ITEM_MOVED" },
    });
  }
  return addActivity(movedState, context, {
    entityType: "WORK_ITEM",
    entityId: current.id,
    actorId,
    eventType: "WORK_ITEM_MOVED",
    before: {
      projectId: current.projectId,
      sequence: current.sequence,
      typeId: current.typeId,
      statusId: current.statusId,
      parentId: current.parentId,
      directStageId: current.directStageId,
    },
    after: {
      projectId: movedRoot.projectId,
      sequence: movedRoot.sequence,
      typeId: movedRoot.typeId,
      statusId: movedRoot.statusId,
      parentId: movedRoot.parentId,
      directStageId: movedRoot.directStageId,
    },
    metadata: {
      sourceProjectId: sourceProject.id,
      targetProjectId: targetProject.id,
      movedDescendantCount: descendants.length,
    },
  });
}

function archiveWorkItem(
  state: DomainState,
  actorId: EntityId,
  workItemId: EntityId,
  context: ResolvedContext,
): DomainState {
  const current = getWorkItemOrThrow(state, workItemId);
  const project = getProjectOrThrow(state, current.projectId);
  assertPermission(state, actorId, "ARCHIVE_WORK_ITEMS", project.workspaceId);
  assertProjectMutable(project);
  if (current.archivedAt) return state;
  if (getWorkItemChildren(state, workItemId).some((child) => !child.archivedAt)) {
    throw new DomainError(
      "ENTITY_IN_USE",
      "Сначала архивируйте дочерние рабочие элементы.",
    );
  }
  const timestamp = context.now();
  const archived = { ...current, archivedAt: timestamp, updatedAt: timestamp };
  return addActivity(
    {
      ...state,
      workItems: state.workItems.map((item) =>
        item.id === workItemId ? archived : item,
      ),
    },
    context,
    {
      entityType: "WORK_ITEM",
      entityId: workItemId,
      actorId,
      eventType: "WORK_ITEM_ARCHIVED",
      after: { archivedAt: timestamp },
    },
  );
}

function transitionWorkItem(
  state: DomainState,
  actorId: EntityId,
  workItemId: EntityId,
  transitionId: EntityId,
  context: ResolvedContext,
): DomainState {
  const current = getWorkItemOrThrow(state, workItemId);
  if (current.archivedAt) {
    throw new DomainError("INVALID_TRANSITION", "Архивированный элемент нельзя перемещать.");
  }
  const project = getProjectOrThrow(state, current.projectId);
  assertProjectMutable(project);
  const transition = assertTransitionAvailable(
    state,
    workItemId,
    transitionId,
    actorId,
  );
  const targetStatus = getWorkflowStatusOrThrow(state, transition.toStatusId);
  const timestamp = context.now();
  const updated: WorkItem = {
    ...current,
    statusId: targetStatus.id,
    completedAt: targetStatus.category === "DONE" ? timestamp : undefined,
    updatedAt: timestamp,
  };
  const candidateState: DomainState = {
    ...state,
    workItems: state.workItems.map((item) =>
      item.id === workItemId ? updated : item,
    ),
  };
  const notifiedState = addNotifications(
    candidateState,
    context,
    updated,
    actorId,
    (updated.watcherIds ?? []).map((userId) => ({
      userId,
      kind: "WATCHED_STATUS" as const,
    })),
  );
  return addActivity(
    notifiedState,
    context,
    {
      entityType: "WORK_ITEM",
      entityId: workItemId,
      actorId,
      eventType: "WORK_ITEM_STATUS_TRANSITIONED",
      before: { statusId: current.statusId, completedAt: current.completedAt },
      after: { statusId: updated.statusId, completedAt: updated.completedAt },
      metadata: { transitionId: transition.id, transitionName: transition.name },
    },
  );
}

function setPlanningBucket(
  state: DomainState,
  actorId: EntityId,
  workItemId: EntityId,
  planningBucket: PlanningBucket,
  context: ResolvedContext,
): DomainState {
  const current = getWorkItemOrThrow(state, workItemId);
  const project = getProjectOrThrow(state, current.projectId);
  assertPermission(state, actorId, "EDIT_WORK_ITEMS", project.workspaceId);
  assertProjectMutable(project);
  if (current.archivedAt) {
    throw new DomainError("INVALID_INPUT", "Архивированный элемент нельзя планировать.");
  }
  if (current.planningBucket === planningBucket) return state;
  const updated = { ...current, planningBucket, updatedAt: context.now() };
  return addActivity(
    {
      ...state,
      workItems: state.workItems.map((item) =>
        item.id === workItemId ? updated : item,
      ),
    },
    context,
    {
      entityType: "WORK_ITEM",
      entityId: workItemId,
      actorId,
      eventType: "WORK_ITEM_PLANNING_BUCKET_CHANGED",
      before: { planningBucket: current.planningBucket, statusId: current.statusId },
      after: { planningBucket, statusId: current.statusId },
    },
  );
}

function addComment(
  state: DomainState,
  actorId: EntityId,
  workItemId: EntityId,
  body: string,
  commentId: EntityId | undefined,
  parentCommentId: EntityId | undefined,
  mentions: readonly CommentMention[] | undefined,
  context: ResolvedContext,
): DomainState {
  const workItem = getWorkItemOrThrow(state, workItemId);
  const project = getProjectOrThrow(state, workItem.projectId);
  assertPermission(state, actorId, "ADD_COMMENTS", project.workspaceId);
  assertProjectMutable(project);
  if (workItem.archivedAt) {
    throw new DomainError("INVALID_INPUT", "Нельзя комментировать архивный элемент.");
  }
  const parentComment = parentCommentId
    ? state.comments.find((comment) => comment.id === parentCommentId)
    : undefined;
  if (parentCommentId && (!parentComment || parentComment.workItemId !== workItemId)) {
    throw new DomainError(
      "INVALID_INPUT",
      "Комментарий, на который вы отвечаете, не найден в этой задаче.",
      { parentCommentId, workItemId },
    );
  }
  if (parentComment?.parentCommentId) {
    throw new DomainError(
      "INVALID_INPUT",
      "Ответ нужно прикрепить к началу ветки комментариев.",
      { parentCommentId, workItemId },
    );
  }
  const normalized = normalizeNewComment(state, workItemId, body, mentions);
  const timestamp = context.now();
  const comment: Comment = {
    id: commentId ?? context.createId("comment"),
    createdAt: timestamp,
    updatedAt: timestamp,
    workItemId,
    authorId: actorId,
    body: normalized.body,
    ...(parentComment ? { parentCommentId: parentComment.id } : {}),
    ...(normalized.mentions ? { mentions: normalized.mentions } : {}),
  };
  const notificationByUser = new Map<EntityId, NotificationKind>();
  for (const mention of comment.mentions ?? []) {
    notificationByUser.set(mention.userId, "MENTION");
  }
  if (
    parentComment &&
    !notificationByUser.has(parentComment.authorId)
  ) {
    notificationByUser.set(parentComment.authorId, "REPLY");
  }
  for (const watcherId of workItem.watcherIds ?? []) {
    if (!notificationByUser.has(watcherId)) {
      notificationByUser.set(watcherId, "WATCHED_COMMENT");
    }
  }
  const candidateState: DomainState = {
    ...state,
    comments: [...state.comments, comment],
  };
  const notifiedState = addNotifications(
    candidateState,
    context,
    workItem,
    actorId,
    [...notificationByUser].map(([userId, kind]) => ({
      userId,
      kind,
      sourceCommentId: comment.id,
    })),
  );
  return addActivity(
    notifiedState,
    context,
    {
      entityType: "WORK_ITEM",
      entityId: workItemId,
      actorId,
      eventType: "COMMENT_ADDED",
      metadata: {
        commentId: comment.id,
        ...(comment.parentCommentId
          ? { parentCommentId: comment.parentCommentId }
          : {}),
        ...(comment.mentions
          ? { mentionedUserIds: comment.mentions.map((mention) => mention.userId) }
          : {}),
      },
    },
  );
}

function assertWorkItemAcceptsTime(
  state: DomainState,
  actorId: EntityId,
  workItem: WorkItem,
): Project {
  const project = getProjectOrThrow(state, workItem.projectId);
  assertPermission(state, actorId, "TRACK_TIME", project.workspaceId);
  assertProjectMutable(project);
  if (workItem.archivedAt) {
    throw new DomainError(
      "INVALID_INPUT",
      "Нельзя учитывать время в архивном рабочем элементе.",
    );
  }
  return project;
}

function assertCanChangeWorklog(
  state: DomainState,
  actorId: EntityId,
  worklog: Worklog,
): WorkItem {
  const workItem = getWorkItemOrThrow(state, worklog.workItemId);
  const project = getProjectOrThrow(state, workItem.projectId);
  assertPermission(
    state,
    actorId,
    worklog.authorId === actorId ? "TRACK_TIME" : "MANAGE_WORKLOGS",
    project.workspaceId,
  );
  assertProjectMutable(project);
  if (workItem.archivedAt) {
    throw new DomainError(
      "INVALID_INPUT",
      "Нельзя изменять учет времени архивного рабочего элемента.",
    );
  }
  return workItem;
}

function resolveRemainingEstimate(
  workItem: WorkItem,
  mode: RemainingEstimateMode,
  requestedMinutes: number | undefined,
  spentDeltaMinutes: number,
  totalSpentAfter: number,
): number | undefined {
  if (mode === "SET") {
    if (requestedMinutes === undefined) {
      throw new DomainError(
        "INVALID_INPUT",
        "Для режима SET укажите оставшуюся оценку.",
      );
    }
    assertNonNegativeInteger(requestedMinutes, "Оставшаяся оценка");
    return requestedMinutes;
  }
  if (requestedMinutes !== undefined) {
    throw new DomainError(
      "INVALID_INPUT",
      "Оставшаяся оценка передается только для режима SET.",
    );
  }
  if (mode === "KEEP") return workItem.remainingEstimateMinutes;
  if (workItem.remainingEstimateMinutes !== undefined) {
    return Math.max(0, workItem.remainingEstimateMinutes - spentDeltaMinutes);
  }
  if (workItem.originalEstimateMinutes !== undefined) {
    return Math.max(0, workItem.originalEstimateMinutes - totalSpentAfter);
  }
  return undefined;
}

function getWorklogFinancialSnapshot(
  state: DomainState,
  workItem: WorkItem,
): Pick<
  Worklog,
  | "budgetServiceId"
  | "billingModelSnapshot"
  | "currencyCodeSnapshot"
  | "billableRateMinorPerHourSnapshot"
  | "costRateMinorPerHourSnapshot"
> | Record<string, never> {
  if (!workItem.budgetServiceId) return {};
  const service = state.budgetServices.find(
    (candidate) => candidate.id === workItem.budgetServiceId,
  );
  if (!service || service.archivedAt) return {};
  const budget = state.projectBudgets.find(
    (candidate) => candidate.id === service.projectBudgetId,
  );
  if (!budget || budget.projectId !== workItem.projectId) return {};
  return {
    budgetServiceId: service.id,
    billingModelSnapshot: service.billingModel,
    currencyCodeSnapshot: budget.currencyCode,
    billableRateMinorPerHourSnapshot: service.billableRateMinorPerHour,
    costRateMinorPerHourSnapshot: service.costRateMinorPerHour,
  };
}

function logWork(
  state: DomainState,
  actorId: EntityId,
  workItemId: EntityId,
  input: LogWorkInput,
  context: ResolvedContext,
): DomainState {
  const workItem = getWorkItemOrThrow(state, workItemId);
  assertWorkItemAcceptsTime(state, actorId, workItem);
  assertPositiveInteger(input.durationMinutes, "Затраченное время");
  const workDate = assertNonEmpty(input.workDate, "Дата работы");
  const timestamp = context.now();
  const worklog: Worklog = {
    id: input.id ?? context.createId("worklog"),
    createdAt: timestamp,
    updatedAt: timestamp,
    workItemId,
    projectId: workItem.projectId,
    authorId: actorId,
    workDate,
    durationMinutes: input.durationMinutes,
    description: compactOptionalText(input.description),
    ...getWorklogFinancialSnapshot(state, workItem),
  };
  if (state.worklogs.some((candidate) => candidate.id === worklog.id)) {
    throw new DomainError("INVALID_INPUT", "Запись времени с таким id уже существует.", {
      worklogId: worklog.id,
    });
  }
  const totalSpentAfter =
    getWorkItemTimeSpentMinutes(state, workItemId) + input.durationMinutes;
  const remainingEstimateMinutes = resolveRemainingEstimate(
    workItem,
    input.remainingEstimateMode,
    input.remainingEstimateMinutes,
    input.durationMinutes,
    totalSpentAfter,
  );
  const updatedWorkItem: WorkItem = {
    ...workItem,
    updatedAt: timestamp,
    remainingEstimateMinutes,
  };
  const candidateState: DomainState = {
    ...state,
    workItems: state.workItems.map((candidate) =>
      candidate.id === workItemId ? updatedWorkItem : candidate,
    ),
    worklogs: [...state.worklogs, worklog],
  };

  return addActivity(candidateState, context, {
    entityType: "WORKLOG",
    entityId: worklog.id,
    actorId,
    eventType: "WORKLOG_CREATED",
    after: {
      workItemId,
      projectId: worklog.projectId,
      authorId: actorId,
      workDate,
      durationMinutes: worklog.durationMinutes,
      remainingEstimateMinutes,
      budgetServiceId: worklog.budgetServiceId,
      billingModelSnapshot: worklog.billingModelSnapshot,
      currencyCodeSnapshot: worklog.currencyCodeSnapshot,
    },
  });
}

function updateWorklog(
  state: DomainState,
  actorId: EntityId,
  worklogId: EntityId,
  input: UpdateWorklogInput,
  context: ResolvedContext,
): DomainState {
  const current = getWorklogOrThrow(state, worklogId);
  const workItem = assertCanChangeWorklog(state, actorId, current);
  const durationMinutes = input.durationMinutes ?? current.durationMinutes;
  assertPositiveInteger(durationMinutes, "Затраченное время");
  const workDate =
    input.workDate === undefined
      ? current.workDate
      : assertNonEmpty(input.workDate, "Дата работы");
  const timestamp = context.now();
  const updated: Worklog = {
    ...current,
    updatedAt: timestamp,
    workDate,
    durationMinutes,
  };
  if ("description" in input) {
    updated.description = compactOptionalText(input.description);
  }
  const spentDeltaMinutes = durationMinutes - current.durationMinutes;
  const totalSpentAfter =
    getWorkItemTimeSpentMinutes(state, current.workItemId) + spentDeltaMinutes;
  const remainingEstimateMinutes = resolveRemainingEstimate(
    workItem,
    input.remainingEstimateMode ?? "KEEP",
    input.remainingEstimateMinutes,
    spentDeltaMinutes,
    totalSpentAfter,
  );
  const updatedWorkItem: WorkItem = {
    ...workItem,
    updatedAt: timestamp,
    remainingEstimateMinutes,
  };
  const candidateState: DomainState = {
    ...state,
    workItems: state.workItems.map((candidate) =>
      candidate.id === workItem.id ? updatedWorkItem : candidate,
    ),
    worklogs: state.worklogs.map((candidate) =>
      candidate.id === worklogId ? updated : candidate,
    ),
  };

  return addActivity(candidateState, context, {
    entityType: "WORKLOG",
    entityId: worklogId,
    actorId,
    eventType: "WORKLOG_UPDATED",
    before: {
      workDate: current.workDate,
      durationMinutes: current.durationMinutes,
      description: current.description,
      remainingEstimateMinutes: workItem.remainingEstimateMinutes,
    },
    after: {
      workDate: updated.workDate,
      durationMinutes: updated.durationMinutes,
      description: updated.description,
      remainingEstimateMinutes,
    },
    metadata: { workItemId: current.workItemId, authorId: current.authorId },
  });
}

function deleteWorklog(
  state: DomainState,
  actorId: EntityId,
  worklogId: EntityId,
  context: ResolvedContext,
): DomainState {
  const worklog = getWorklogOrThrow(state, worklogId);
  const workItem = assertCanChangeWorklog(state, actorId, worklog);
  const timestamp = context.now();
  const candidateState: DomainState = {
    ...state,
    workItems: state.workItems.map((candidate) =>
      candidate.id === workItem.id
        ? { ...candidate, updatedAt: timestamp }
        : candidate,
    ),
    worklogs: state.worklogs.filter((candidate) => candidate.id !== worklogId),
  };
  return addActivity(candidateState, context, {
    entityType: "WORKLOG",
    entityId: worklogId,
    actorId,
    eventType: "WORKLOG_DELETED",
    before: {
      workItemId: worklog.workItemId,
      authorId: worklog.authorId,
      workDate: worklog.workDate,
      durationMinutes: worklog.durationMinutes,
    },
  });
}

function startTimer(
  state: DomainState,
  actorId: EntityId,
  workItemId: EntityId,
  context: ResolvedContext,
): DomainState {
  const workItem = getWorkItemOrThrow(state, workItemId);
  assertWorkItemAcceptsTime(state, actorId, workItem);
  const currentTimer = getActiveTimerForUser(state, actorId);
  if (currentTimer) {
    throw new DomainError(
      "INVALID_INPUT",
      "Сначала остановите или отмените текущий таймер.",
      { activeWorkItemId: currentTimer.workItemId },
    );
  }
  const startedAt = context.now();
  const candidateState: DomainState = {
    ...state,
    activeTimers: [
      ...state.activeTimers,
      { userId: actorId, workItemId, startedAt },
    ],
  };
  return addActivity(candidateState, context, {
    entityType: "WORK_ITEM",
    entityId: workItemId,
    actorId,
    eventType: "TIMER_STARTED",
    after: { userId: actorId, startedAt },
  });
}

function stopTimer(
  state: DomainState,
  actorId: EntityId,
  description: string | undefined,
  context: ResolvedContext,
): DomainState {
  const timer = getActiveTimerForUser(state, actorId);
  if (!timer) {
    throw new DomainError("NOT_FOUND", "Активный таймер не найден.", { actorId });
  }
  const stoppedAt = context.now();
  const elapsedMs = Date.parse(stoppedAt) - Date.parse(timer.startedAt);
  if (!Number.isFinite(elapsedMs) || elapsedMs < 0) {
    throw new DomainError(
      "INVALID_INPUT",
      "Время остановки таймера не может быть раньше времени запуска.",
      { startedAt: timer.startedAt, stoppedAt },
    );
  }
  const durationMinutes = Math.max(1, Math.ceil(elapsedMs / 60_000));
  const withoutTimer: DomainState = {
    ...state,
    activeTimers: state.activeTimers.filter((candidate) => candidate.userId !== actorId),
  };
  const withWorklog = logWork(
    withoutTimer,
    actorId,
    timer.workItemId,
    {
      workDate: stoppedAt.slice(0, 10),
      durationMinutes,
      description,
      remainingEstimateMode: "AUTO",
    },
    context,
  );
  const worklog = withWorklog.worklogs.at(-1);
  return addActivity(withWorklog, context, {
    entityType: "WORK_ITEM",
    entityId: timer.workItemId,
    actorId,
    eventType: "TIMER_STOPPED",
    after: {
      startedAt: timer.startedAt,
      stoppedAt,
      durationMinutes,
      worklogId: worklog?.id,
    },
  });
}

function discardTimer(
  state: DomainState,
  actorId: EntityId,
  context: ResolvedContext,
): DomainState {
  const timer = getActiveTimerForUser(state, actorId);
  if (!timer) {
    throw new DomainError("NOT_FOUND", "Активный таймер не найден.", { actorId });
  }
  const workItem = getWorkItemOrThrow(state, timer.workItemId);
  const project = getProjectOrThrow(state, workItem.projectId);
  assertPermission(state, actorId, "TRACK_TIME", project.workspaceId);
  const candidateState: DomainState = {
    ...state,
    activeTimers: state.activeTimers.filter((candidate) => candidate.userId !== actorId),
  };
  return addActivity(candidateState, context, {
    entityType: "WORK_ITEM",
    entityId: timer.workItemId,
    actorId,
    eventType: "TIMER_DISCARDED",
    before: { userId: actorId, startedAt: timer.startedAt },
  });
}

function scheduleWorkItem(
  state: DomainState,
  actorId: EntityId,
  workItemId: EntityId,
  assigneeId: EntityId,
  startDate: string,
  dueDate: string,
  context: ResolvedContext,
): DomainState {
  const current = getWorkItemOrThrow(state, workItemId);
  const project = getProjectOrThrow(state, current.projectId);
  assertPermission(state, actorId, "EDIT_WORK_ITEMS", project.workspaceId);
  assertProjectMutable(project);
  if (current.archivedAt) {
    throw new DomainError("INVALID_INPUT", "Архивированный элемент нельзя планировать.");
  }
  const normalizedStartDate = assertNonEmpty(startDate, "Дата начала");
  const normalizedDueDate = assertNonEmpty(dueDate, "Срок выполнения");
  if (
    current.assigneeId === assigneeId &&
    current.startDate === normalizedStartDate &&
    current.dueDate === normalizedDueDate
  ) {
    return state;
  }
  const candidate: WorkItem = {
    ...current,
    updatedAt: context.now(),
    assigneeId,
    startDate: normalizedStartDate,
    dueDate: normalizedDueDate,
  };
  const candidateState: DomainState = {
    ...state,
    workItems: state.workItems.map((item) =>
      item.id === workItemId ? candidate : item,
    ),
  };
  assertWorkItemPlacementValid(candidateState, candidate);
  const notifiedState =
    candidate.assigneeId !== current.assigneeId
      ? addNotifications(candidateState, context, candidate, actorId, [
          { userId: assigneeId, kind: "ASSIGNED" },
        ])
      : candidateState;
  return addActivity(notifiedState, context, {
    entityType: "WORK_ITEM",
    entityId: workItemId,
    actorId,
    eventType: "WORK_ITEM_SCHEDULED",
    before: {
      assigneeId: current.assigneeId,
      startDate: current.startDate,
      dueDate: current.dueDate,
    },
    after: { assigneeId, startDate: candidate.startDate, dueDate: candidate.dueDate },
  });
}

function setWorkItemWatching(
  state: DomainState,
  actorId: EntityId,
  workItemId: EntityId,
  watching: boolean,
  context: ResolvedContext,
): DomainState {
  const current = getWorkItemOrThrow(state, workItemId);
  const project = getProjectOrThrow(state, current.projectId);
  assertPermission(state, actorId, "READ", project.workspaceId);
  const watcherIds = current.watcherIds ?? [];
  const isWatching = watcherIds.includes(actorId);
  if (isWatching === watching) return state;

  const nextWatcherIds = watching
    ? [...watcherIds, actorId]
    : watcherIds.filter((userId) => userId !== actorId);
  const updated: WorkItem = {
    ...current,
    updatedAt: context.now(),
    ...(nextWatcherIds.length > 0 ? { watcherIds: nextWatcherIds } : {}),
  };
  if (nextWatcherIds.length === 0) delete updated.watcherIds;
  return {
    ...state,
    workItems: state.workItems.map((item) =>
      item.id === workItemId ? updated : item,
    ),
  };
}

function setNotificationRead(
  state: DomainState,
  actorId: EntityId,
  notificationId: EntityId,
  read: boolean,
  context: ResolvedContext,
): DomainState {
  const notification = (state.notifications ?? []).find(
    (candidate) => candidate.id === notificationId,
  );
  if (!notification) {
    throw new DomainError("NOT_FOUND", "Уведомление не найдено.", {
      notificationId,
    });
  }
  if (notification.userId !== actorId) {
    throw new DomainError(
      "FORBIDDEN",
      "Можно изменять только собственные уведомления.",
      { notificationId, actorId },
    );
  }
  const workItem = getWorkItemOrThrow(state, notification.workItemId);
  const project = getProjectOrThrow(state, workItem.projectId);
  assertPermission(state, actorId, "READ", project.workspaceId);
  if ((notification.readAt !== undefined) === read) return state;

  const timestamp = context.now();
  return {
    ...state,
    notifications: (state.notifications ?? []).map((candidate) => {
      if (candidate.id !== notificationId) return candidate;
      if (read) {
        return { ...candidate, readAt: timestamp, updatedAt: timestamp };
      }
      const updated = { ...candidate, updatedAt: timestamp };
      delete updated.readAt;
      return updated;
    }),
  };
}

function markAllNotificationsRead(
  state: DomainState,
  actorId: EntityId,
  context: ResolvedContext,
): DomainState {
  assertPermission(state, actorId, "READ");
  if (!(state.notifications ?? []).some(
    (notification) =>
      notification.userId === actorId && notification.readAt === undefined,
  )) {
    return state;
  }
  const timestamp = context.now();
  return {
    ...state,
    notifications: (state.notifications ?? []).map((notification) =>
      notification.userId === actorId && notification.readAt === undefined
        ? { ...notification, readAt: timestamp, updatedAt: timestamp }
        : notification,
    ),
  };
}

function assertSchedulableResourceMember(
  state: DomainState,
  workspaceId: EntityId,
  userId: EntityId,
): void {
  const membership = state.workspaceMembers.find(
    (member) =>
      member.workspaceId === workspaceId && member.userId === userId,
  );
  if (
    !isActiveWorkspaceMember(state, userId, workspaceId) ||
    membership?.role === "VIEWER"
  ) {
    throw new DomainError(
      "INVALID_INPUT",
      "Ресурс должен быть активным участником рабочей области с правом на работу по задачам.",
      { workspaceId, userId },
    );
  }
}

function assertResourceBookingLimit(
  state: DomainState,
  workspaceId: EntityId,
): void {
  if (
    state.resourceBookings.filter(
      (booking) => booking.workspaceId === workspaceId,
    ).length >= MAX_RESOURCE_BOOKINGS_PER_WORKSPACE
  ) {
    throw new DomainError(
      "INVALID_INPUT",
      "Достигнут лимит бронирований ресурсов рабочей области.",
      { workspaceId, limit: MAX_RESOURCE_BOOKINGS_PER_WORKSPACE },
    );
  }
}

function assertResourceAbsenceLimit(
  state: DomainState,
  workspaceId: EntityId,
): void {
  if (
    state.resourceAbsences.filter(
      (absence) => absence.workspaceId === workspaceId,
    ).length >= MAX_RESOURCE_ABSENCES_PER_WORKSPACE
  ) {
    throw new DomainError(
      "INVALID_INPUT",
      "Достигнут лимит отсутствий ресурсов рабочей области.",
      { workspaceId, limit: MAX_RESOURCE_ABSENCES_PER_WORKSPACE },
    );
  }
}

function assertResourceCommandCandidate(action: () => void): void {
  try {
    action();
  } catch (error) {
    if (error instanceof DomainError && error.code === "CORRUPTED_STATE") {
      throw new DomainError("INVALID_INPUT", error.message, error.details);
    }
    throw error;
  }
}

function createResourceBooking(
  state: DomainState,
  actorId: EntityId,
  input: CreateResourceBookingInput,
  context: ResolvedContext,
): DomainState {
  assertPermission(state, actorId, "MANAGE_RESOURCES", input.workspaceId);
  assertWorkspaceExists(state, input.workspaceId);
  const project = getProjectOrThrow(state, input.projectId);
  if (project.workspaceId !== input.workspaceId) {
    throw new DomainError(
      "INVALID_INPUT",
      "Проект бронирования должен принадлежать выбранной рабочей области.",
      { workspaceId: input.workspaceId, projectId: input.projectId },
    );
  }
  assertProjectAcceptsResourceChanges(project);
  assertSchedulableResourceMember(state, input.workspaceId, input.userId);
  assertResourceBookingLimit(state, input.workspaceId);

  const timestamp = context.now();
  const booking: ResourceBooking = {
    id: input.id ?? context.createId("resource-booking"),
    createdAt: timestamp,
    updatedAt: timestamp,
    workspaceId: input.workspaceId,
    projectId: input.projectId,
    userId: input.userId,
    workItemId: input.workItemId,
    budgetServiceId: input.budgetServiceId,
    title: compactOptionalText(input.title),
    startDate: input.startDate,
    endDate: input.endDate,
    totalMinutes: input.totalMinutes,
    status: input.status ?? "CONFIRMED",
    notes: compactOptionalText(input.notes),
  };
  if (state.resourceBookings.some((candidate) => candidate.id === booking.id)) {
    throw new DomainError(
      "DUPLICATE_KEY",
      "Бронирование ресурса с таким идентификатором уже существует.",
      { bookingId: booking.id },
    );
  }
  if (booking.budgetServiceId) {
    assertActiveServiceForProject(
      state,
      booking.budgetServiceId,
      booking.projectId,
    );
  }
  const candidateState: DomainState = {
    ...state,
    resourceBookings: [...state.resourceBookings, booking],
  };
  assertResourceCommandCandidate(() =>
    assertResourceBookingValid(candidateState, booking),
  );
  return addActivity(candidateState, context, {
    entityType: "RESOURCE_BOOKING",
    entityId: booking.id,
    actorId,
    eventType: "RESOURCE_BOOKING_CREATED",
    after: {
      workspaceId: booking.workspaceId,
      projectId: booking.projectId,
      userId: booking.userId,
      workItemId: booking.workItemId,
      budgetServiceId: booking.budgetServiceId,
      title: booking.title,
      startDate: booking.startDate,
      endDate: booking.endDate,
      totalMinutes: booking.totalMinutes,
      status: booking.status,
    },
  });
}

function updateResourceBooking(
  state: DomainState,
  actorId: EntityId,
  bookingId: EntityId,
  input: UpdateResourceBookingInput,
  context: ResolvedContext,
): DomainState {
  const current = getResourceBookingOrThrow(state, bookingId);
  assertPermission(state, actorId, "MANAGE_RESOURCES", current.workspaceId);
  assertProjectAcceptsResourceChanges(
    getProjectOrThrow(state, current.projectId),
  );
  const candidate: ResourceBooking = { ...current };
  if (input.projectId !== undefined) candidate.projectId = input.projectId;
  if (input.userId !== undefined) candidate.userId = input.userId;
  if ("workItemId" in input) {
    if (input.workItemId === null) delete candidate.workItemId;
    else candidate.workItemId = input.workItemId;
  }
  if ("budgetServiceId" in input) {
    if (input.budgetServiceId === null) delete candidate.budgetServiceId;
    else candidate.budgetServiceId = input.budgetServiceId;
  }
  if ("title" in input) {
    const title = compactOptionalText(input.title);
    if (title === undefined) delete candidate.title;
    else candidate.title = title;
  }
  if (input.startDate !== undefined) candidate.startDate = input.startDate;
  if (input.endDate !== undefined) candidate.endDate = input.endDate;
  if (input.totalMinutes !== undefined) candidate.totalMinutes = input.totalMinutes;
  if (input.status !== undefined) candidate.status = input.status;
  if ("notes" in input) {
    const notes = compactOptionalText(input.notes);
    if (notes === undefined) delete candidate.notes;
    else candidate.notes = notes;
  }

  const changed =
    candidate.projectId !== current.projectId ||
    candidate.userId !== current.userId ||
    candidate.workItemId !== current.workItemId ||
    candidate.budgetServiceId !== current.budgetServiceId ||
    candidate.title !== current.title ||
    candidate.startDate !== current.startDate ||
    candidate.endDate !== current.endDate ||
    candidate.totalMinutes !== current.totalMinutes ||
    candidate.status !== current.status ||
    candidate.notes !== current.notes;
  if (!changed) return state;

  const project = getProjectOrThrow(state, candidate.projectId);
  if (project.workspaceId !== current.workspaceId) {
    throw new DomainError(
      "INVALID_INPUT",
      "Бронирование нельзя перенести в другую рабочую область.",
      { bookingId, projectId: project.id },
    );
  }
  assertProjectAcceptsResourceChanges(project);
  if (
    candidate.budgetServiceId &&
    (candidate.budgetServiceId !== current.budgetServiceId ||
      candidate.projectId !== current.projectId)
  ) {
    assertActiveServiceForProject(
      state,
      candidate.budgetServiceId,
      candidate.projectId,
    );
  }
  if (candidate.userId !== current.userId) {
    assertSchedulableResourceMember(
      state,
      current.workspaceId,
      candidate.userId,
    );
  }
  candidate.updatedAt = context.now();
  const candidateState: DomainState = {
    ...state,
    resourceBookings: state.resourceBookings.map((booking) =>
      booking.id === bookingId ? candidate : booking,
    ),
  };
  assertResourceCommandCandidate(() =>
    assertResourceBookingValid(candidateState, candidate),
  );
  return addActivity(candidateState, context, {
    entityType: "RESOURCE_BOOKING",
    entityId: bookingId,
    actorId,
    eventType: "RESOURCE_BOOKING_UPDATED",
    before: {
      projectId: current.projectId,
      userId: current.userId,
      workItemId: current.workItemId,
      budgetServiceId: current.budgetServiceId,
      title: current.title,
      startDate: current.startDate,
      endDate: current.endDate,
      totalMinutes: current.totalMinutes,
      status: current.status,
      notes: current.notes,
    },
    after: {
      projectId: candidate.projectId,
      userId: candidate.userId,
      workItemId: candidate.workItemId,
      budgetServiceId: candidate.budgetServiceId,
      title: candidate.title,
      startDate: candidate.startDate,
      endDate: candidate.endDate,
      totalMinutes: candidate.totalMinutes,
      status: candidate.status,
      notes: candidate.notes,
    },
  });
}

function deleteResourceBooking(
  state: DomainState,
  actorId: EntityId,
  bookingId: EntityId,
  context: ResolvedContext,
): DomainState {
  const booking = getResourceBookingOrThrow(state, bookingId);
  assertPermission(state, actorId, "MANAGE_RESOURCES", booking.workspaceId);
  assertProjectAcceptsResourceChanges(
    getProjectOrThrow(state, booking.projectId),
  );
  return addActivity(
    {
      ...state,
      resourceBookings: state.resourceBookings.filter(
        (candidate) => candidate.id !== bookingId,
      ),
    },
    context,
    {
      entityType: "RESOURCE_BOOKING",
      entityId: bookingId,
      actorId,
      eventType: "RESOURCE_BOOKING_DELETED",
      before: {
        projectId: booking.projectId,
        userId: booking.userId,
        workItemId: booking.workItemId,
        title: booking.title,
        startDate: booking.startDate,
        endDate: booking.endDate,
        totalMinutes: booking.totalMinutes,
        status: booking.status,
      },
    },
  );
}

function createResourceAbsence(
  state: DomainState,
  actorId: EntityId,
  input: CreateResourceAbsenceInput,
  context: ResolvedContext,
): DomainState {
  assertPermission(state, actorId, "MANAGE_RESOURCES", input.workspaceId);
  assertWorkspaceExists(state, input.workspaceId);
  assertSchedulableResourceMember(state, input.workspaceId, input.userId);
  assertResourceAbsenceLimit(state, input.workspaceId);
  const timestamp = context.now();
  const absence: ResourceAbsence = {
    id: input.id ?? context.createId("resource-absence"),
    createdAt: timestamp,
    updatedAt: timestamp,
    workspaceId: input.workspaceId,
    userId: input.userId,
    kind: input.kind,
    startDate: input.startDate,
    endDate: input.endDate,
    unavailableMinutesPerDay: input.unavailableMinutesPerDay,
    notes: compactOptionalText(input.notes),
  };
  if (state.resourceAbsences.some((candidate) => candidate.id === absence.id)) {
    throw new DomainError(
      "DUPLICATE_KEY",
      "Отсутствие ресурса с таким идентификатором уже существует.",
      { absenceId: absence.id },
    );
  }
  const candidateState: DomainState = {
    ...state,
    resourceAbsences: [...state.resourceAbsences, absence],
  };
  assertResourceCommandCandidate(() =>
    assertResourceAbsenceValid(candidateState, absence),
  );
  return addActivity(candidateState, context, {
    entityType: "RESOURCE_ABSENCE",
    entityId: absence.id,
    actorId,
    eventType: "RESOURCE_ABSENCE_CREATED",
    after: {
      workspaceId: absence.workspaceId,
      userId: absence.userId,
      kind: absence.kind,
      startDate: absence.startDate,
      endDate: absence.endDate,
      unavailableMinutesPerDay: absence.unavailableMinutesPerDay,
    },
  });
}

function updateResourceAbsence(
  state: DomainState,
  actorId: EntityId,
  absenceId: EntityId,
  input: UpdateResourceAbsenceInput,
  context: ResolvedContext,
): DomainState {
  const current = getResourceAbsenceOrThrow(state, absenceId);
  assertPermission(state, actorId, "MANAGE_RESOURCES", current.workspaceId);
  const candidate: ResourceAbsence = { ...current };
  if (input.userId !== undefined) candidate.userId = input.userId;
  if (input.kind !== undefined) candidate.kind = input.kind;
  if (input.startDate !== undefined) candidate.startDate = input.startDate;
  if (input.endDate !== undefined) candidate.endDate = input.endDate;
  if ("unavailableMinutesPerDay" in input) {
    if (input.unavailableMinutesPerDay === null) {
      delete candidate.unavailableMinutesPerDay;
    } else {
      candidate.unavailableMinutesPerDay = input.unavailableMinutesPerDay;
    }
  }
  if ("notes" in input) {
    const notes = compactOptionalText(input.notes);
    if (notes === undefined) delete candidate.notes;
    else candidate.notes = notes;
  }

  const changed =
    candidate.userId !== current.userId ||
    candidate.kind !== current.kind ||
    candidate.startDate !== current.startDate ||
    candidate.endDate !== current.endDate ||
    candidate.unavailableMinutesPerDay !== current.unavailableMinutesPerDay ||
    candidate.notes !== current.notes;
  if (!changed) return state;

  if (candidate.userId !== current.userId) {
    assertSchedulableResourceMember(
      state,
      current.workspaceId,
      candidate.userId,
    );
  }
  candidate.updatedAt = context.now();
  const candidateState: DomainState = {
    ...state,
    resourceAbsences: state.resourceAbsences.map((absence) =>
      absence.id === absenceId ? candidate : absence,
    ),
  };
  assertResourceCommandCandidate(() =>
    assertResourceAbsenceValid(candidateState, candidate),
  );
  return addActivity(candidateState, context, {
    entityType: "RESOURCE_ABSENCE",
    entityId: absenceId,
    actorId,
    eventType: "RESOURCE_ABSENCE_UPDATED",
    before: {
      userId: current.userId,
      kind: current.kind,
      startDate: current.startDate,
      endDate: current.endDate,
      unavailableMinutesPerDay: current.unavailableMinutesPerDay,
      notes: current.notes,
    },
    after: {
      userId: candidate.userId,
      kind: candidate.kind,
      startDate: candidate.startDate,
      endDate: candidate.endDate,
      unavailableMinutesPerDay: candidate.unavailableMinutesPerDay,
      notes: candidate.notes,
    },
  });
}

function deleteResourceAbsence(
  state: DomainState,
  actorId: EntityId,
  absenceId: EntityId,
  context: ResolvedContext,
): DomainState {
  const absence = getResourceAbsenceOrThrow(state, absenceId);
  assertPermission(state, actorId, "MANAGE_RESOURCES", absence.workspaceId);
  return addActivity(
    {
      ...state,
      resourceAbsences: state.resourceAbsences.filter(
        (candidate) => candidate.id !== absenceId,
      ),
    },
    context,
    {
      entityType: "RESOURCE_ABSENCE",
      entityId: absenceId,
      actorId,
      eventType: "RESOURCE_ABSENCE_DELETED",
      before: {
        userId: absence.userId,
        kind: absence.kind,
        startDate: absence.startDate,
        endDate: absence.endDate,
        unavailableMinutesPerDay: absence.unavailableMinutesPerDay,
      },
    },
  );
}

function cloneSavedViewConfig<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function getSavedViewOrThrow(
  state: DomainState,
  viewId: EntityId,
): SavedWorkItemView {
  const view = state.savedWorkItemViews.find((candidate) => candidate.id === viewId);
  if (!view) {
    throw new DomainError("NOT_FOUND", "Сохранённый вид не найден.", { viewId });
  }
  return view;
}

function assertSavedViewWorkspaceMember(
  state: DomainState,
  actorId: EntityId,
  workspaceId: EntityId,
): void {
  if (!isActiveWorkspaceMember(state, actorId, workspaceId)) {
    throw new DomainError(
      "FORBIDDEN",
      "Сохранённые виды доступны только активным участникам рабочей области.",
      { actorId, workspaceId },
    );
  }
}

function assertSavedViewCandidateIntegrity(candidate: DomainState): void {
  try {
    assertDomainStateIntegrity(candidate);
  } catch (error) {
    if (error instanceof DomainError && error.code === "CORRUPTED_STATE") {
      throw new DomainError("INVALID_INPUT", error.message, error.details);
    }
    throw error;
  }
}

function createSavedView(
  state: DomainState,
  actorId: EntityId,
  input: CreateSavedViewInput,
  context: ResolvedContext,
): DomainState {
  assertSavedViewWorkspaceMember(state, actorId, input.workspaceId);
  if (input.id && state.savedWorkItemViews.some((view) => view.id === input.id)) {
    throw new DomainError("DUPLICATE_KEY", "Сохранённый вид с таким id уже существует.");
  }
  const timestamp = context.now();
  const view: SavedWorkItemView = {
    id: input.id ?? context.createId("saved-view"),
    createdAt: timestamp,
    updatedAt: timestamp,
    workspaceId: input.workspaceId,
    ownerId: actorId,
    name: assertNonEmpty(input.name, "Название сохранённого вида"),
    visibility: input.visibility,
    location: cloneSavedViewConfig(input.location),
    query: cloneSavedViewConfig(input.query),
    sort: cloneSavedViewConfig(input.sort),
  };
  const candidate = {
    ...state,
    savedWorkItemViews: [...state.savedWorkItemViews, view],
  };
  assertSavedViewCandidateIntegrity(candidate);
  return candidate;
}

function updateSavedView(
  state: DomainState,
  actorId: EntityId,
  viewId: EntityId,
  input: UpdateSavedViewInput,
  context: ResolvedContext,
): DomainState {
  const current = getSavedViewOrThrow(state, viewId);
  assertSavedViewWorkspaceMember(state, actorId, current.workspaceId);
  if (current.visibility === "PERSONAL" && current.ownerId !== actorId) {
    throw new DomainError("FORBIDDEN", "Личный сохранённый вид может изменять только владелец.");
  }
  const candidate: SavedWorkItemView = {
    ...current,
    updatedAt: context.now(),
    ...(input.name !== undefined
      ? { name: assertNonEmpty(input.name, "Название сохранённого вида") }
      : {}),
    ...(input.visibility !== undefined ? { visibility: input.visibility } : {}),
    ...(input.location !== undefined
      ? { location: cloneSavedViewConfig(input.location) }
      : {}),
    ...(input.query !== undefined ? { query: cloneSavedViewConfig(input.query) } : {}),
    ...(input.sort !== undefined ? { sort: cloneSavedViewConfig(input.sort) } : {}),
  };
  const candidateState = {
    ...state,
    savedWorkItemViews: state.savedWorkItemViews.map((view) =>
      view.id === viewId ? candidate : view,
    ),
    savedViewFavorites:
      candidate.visibility === "PERSONAL"
        ? state.savedViewFavorites.filter(
            (favorite) =>
              favorite.viewId !== candidate.id || favorite.userId === candidate.ownerId,
          )
        : state.savedViewFavorites,
  };
  assertSavedViewCandidateIntegrity(candidateState);
  return candidateState;
}

function deleteSavedView(
  state: DomainState,
  actorId: EntityId,
  viewId: EntityId,
): DomainState {
  const current = getSavedViewOrThrow(state, viewId);
  assertSavedViewWorkspaceMember(state, actorId, current.workspaceId);
  if (current.ownerId !== actorId) {
    throw new DomainError("FORBIDDEN", "Удалить сохранённый вид может только владелец.");
  }
  return {
    ...state,
    savedWorkItemViews: state.savedWorkItemViews.filter((view) => view.id !== viewId),
    savedViewFavorites: state.savedViewFavorites.filter(
      (favorite) => favorite.viewId !== viewId,
    ),
  };
}

function setSavedViewFavorite(
  state: DomainState,
  actorId: EntityId,
  viewId: EntityId,
  favorite: boolean,
  context: ResolvedContext,
): DomainState {
  const view = getSavedViewOrThrow(state, viewId);
  assertSavedViewWorkspaceMember(state, actorId, view.workspaceId);
  if (view.visibility === "PERSONAL" && view.ownerId !== actorId) {
    throw new DomainError("FORBIDDEN", "Личный сохранённый вид недоступен.");
  }
  const existing = state.savedViewFavorites.find(
    (entry) => entry.viewId === viewId && entry.userId === actorId,
  );
  if (favorite === Boolean(existing)) return state;
  if (!favorite) {
    return {
      ...state,
      savedViewFavorites: state.savedViewFavorites.filter(
        (entry) => entry.id !== existing!.id,
      ),
    };
  }
  const timestamp = context.now();
  return {
    ...state,
    savedViewFavorites: [
      ...state.savedViewFavorites,
      {
        id: context.createId("saved-view-favorite"),
        createdAt: timestamp,
        updatedAt: timestamp,
        workspaceId: view.workspaceId,
        viewId,
        userId: actorId,
      },
    ],
  };
}

function assertCollaborationCandidateIntegrity(candidate: DomainState): void {
  try {
    assertDomainStateIntegrity(candidate);
  } catch (error) {
    if (error instanceof DomainError && error.code === "CORRUPTED_STATE") {
      throw new DomainError("INVALID_INPUT", error.message, error.details);
    }
    throw error;
  }
}

function getEditableCollaborationWorkItem(
  state: DomainState,
  actorId: EntityId,
  workItemId: EntityId,
): { workItem: WorkItem; project: Project } {
  const workItem = getWorkItemOrThrow(state, workItemId);
  const project = getProjectOrThrow(state, workItem.projectId);
  assertPermission(state, actorId, "EDIT_WORK_ITEMS", project.workspaceId);
  assertProjectMutable(project);
  if (workItem.archivedAt) {
    throw new DomainError(
      "INVALID_INPUT",
      "Архивная задача доступна только для просмотра.",
      { workItemId },
    );
  }
  return { workItem, project };
}

function normalizeBoundedText(
  value: string,
  label: string,
  maximumLength: number,
): string {
  const normalized = assertNonEmpty(value, label);
  if (normalized.length > maximumLength) {
    throw new DomainError(
      "INVALID_INPUT",
      `${label} не может быть длиннее ${maximumLength} символов.`,
      { maximumLength },
    );
  }
  return normalized;
}

function addWorkItemAttachmentMetadata(
  state: DomainState,
  actorId: EntityId,
  input: AddWorkItemAttachmentMetadataInput,
  context: ResolvedContext,
): DomainState {
  const { workItem } = getEditableCollaborationWorkItem(
    state,
    actorId,
    input.workItemId,
  );
  const id = input.id ?? context.createId("attachment");
  if (
    state.workItemAttachments.some(
      (attachment) =>
        attachment.id === id || attachment.storageKey === input.storageKey,
    )
  ) {
    throw new DomainError(
      "DUPLICATE_KEY",
      "Вложение с таким идентификатором или ключом хранения уже существует.",
    );
  }
  const existing = state.workItemAttachments.filter(
    (attachment) => attachment.workItemId === workItem.id,
  );
  const existingBytes = existing.reduce(
    (total, attachment) => total + attachment.sizeBytes,
    0,
  );
  if (
    existing.length >= MAX_WORK_ITEM_ATTACHMENTS ||
    existingBytes + input.sizeBytes > MAX_WORK_ITEM_ATTACHMENTS_SIZE_BYTES
  ) {
    throw new DomainError(
      "INVALID_INPUT",
      "Для задачи превышён лимит количества или размера вложений.",
      { workItemId: workItem.id },
    );
  }
  if (
    !Number.isSafeInteger(input.sizeBytes) ||
    input.sizeBytes <= 0 ||
    input.sizeBytes > MAX_WORK_ITEM_ATTACHMENT_SIZE_BYTES
  ) {
    throw new DomainError("INVALID_INPUT", "Размер вложения некорректен.");
  }
  const timestamp = context.now();
  const attachment: WorkItemAttachment = {
    id,
    createdAt: timestamp,
    updatedAt: timestamp,
    workItemId: workItem.id,
    uploaderId: actorId,
    fileName: normalizeBoundedText(
      input.fileName,
      "Имя файла",
      MAX_WORK_ITEM_ATTACHMENT_FILE_NAME_LENGTH,
    ),
    contentType: input.contentType.trim().toLowerCase(),
    sizeBytes: input.sizeBytes,
    sha256: input.sha256.toLowerCase(),
    storageKey: input.storageKey,
  };
  const candidate = {
    ...state,
    workItemAttachments: [...state.workItemAttachments, attachment],
  };
  assertWorkItemAttachmentValid(candidate, attachment);
  assertCollaborationCandidateIntegrity(candidate);
  return addActivity(candidate, context, {
    entityType: "WORK_ITEM",
    entityId: workItem.id,
    actorId,
    eventType: "WORK_ITEM_UPDATED",
    metadata: { collaborationAction: "ATTACHMENT_ADDED", attachmentId: id },
  });
}

function deleteWorkItemAttachmentMetadata(
  state: DomainState,
  actorId: EntityId,
  attachmentId: EntityId,
  context: ResolvedContext,
): DomainState {
  const attachment = state.workItemAttachments.find(
    (candidate) => candidate.id === attachmentId,
  );
  if (!attachment) {
    throw new DomainError("NOT_FOUND", "Вложение не найдено.", { attachmentId });
  }
  const workItem = getWorkItemOrThrow(state, attachment.workItemId);
  const project = getProjectOrThrow(state, workItem.projectId);
  const role = assertPermission(state, actorId, "READ", project.workspaceId);
  assertProjectMutable(project);
  if (workItem.archivedAt) {
    throw new DomainError(
      "INVALID_INPUT",
      "Архивная задача доступна только для просмотра.",
      { workItemId: workItem.id },
    );
  }
  if (
    attachment.uploaderId !== actorId &&
    role !== "ADMIN" &&
    role !== "MANAGER"
  ) {
    throw new DomainError(
      "FORBIDDEN",
      "Удалить вложение может автор, руководитель или администратор.",
      { attachmentId },
    );
  }
  const candidate = {
    ...state,
    workItemAttachments: state.workItemAttachments.filter(
      (item) => item.id !== attachmentId,
    ),
  };
  return addActivity(candidate, context, {
    entityType: "WORK_ITEM",
    entityId: workItem.id,
    actorId,
    eventType: "WORK_ITEM_UPDATED",
    metadata: { collaborationAction: "ATTACHMENT_DELETED", attachmentId },
  });
}

function getChecklistOrThrow(
  state: DomainState,
  checklistId: EntityId,
): WorkItemChecklist {
  const checklist = state.workItemChecklists.find(
    (candidate) => candidate.id === checklistId,
  );
  if (!checklist) {
    throw new DomainError("NOT_FOUND", "Чек-лист не найден.", { checklistId });
  }
  return checklist;
}

function getChecklistItemOrThrow(
  state: DomainState,
  checklistItemId: EntityId,
): WorkItemChecklistItem {
  const item = state.workItemChecklistItems.find(
    (candidate) => candidate.id === checklistItemId,
  );
  if (!item) {
    throw new DomainError("NOT_FOUND", "Элемент чек-листа не найден.", {
      checklistItemId,
    });
  }
  return item;
}

function addChecklistActivity(
  state: DomainState,
  context: ResolvedContext,
  actorId: EntityId,
  workItemId: EntityId,
  action: string,
  metadata: Record<string, unknown>,
): DomainState {
  return addActivity(state, context, {
    entityType: "WORK_ITEM",
    entityId: workItemId,
    actorId,
    eventType: "WORK_ITEM_UPDATED",
    metadata: { collaborationAction: action, ...metadata },
  });
}

function createWorkItemChecklist(
  state: DomainState,
  actorId: EntityId,
  input: CreateWorkItemChecklistInput,
  context: ResolvedContext,
): DomainState {
  const { workItem } = getEditableCollaborationWorkItem(
    state,
    actorId,
    input.workItemId,
  );
  if (
    state.workItemChecklists.filter(
      (checklist) => checklist.workItemId === workItem.id,
    ).length >= MAX_WORK_ITEM_CHECKLISTS
  ) {
    throw new DomainError(
      "INVALID_INPUT",
      `В задаче может быть не больше ${MAX_WORK_ITEM_CHECKLISTS} чек-листов.`,
    );
  }
  const id = input.id ?? context.createId("checklist");
  if (state.workItemChecklists.some((checklist) => checklist.id === id)) {
    throw new DomainError("DUPLICATE_KEY", "Чек-лист с таким id уже существует.");
  }
  const timestamp = context.now();
  const checklist: WorkItemChecklist = {
    id,
    createdAt: timestamp,
    updatedAt: timestamp,
    workItemId: workItem.id,
    title: normalizeBoundedText(
      input.title,
      "Название чек-листа",
      MAX_WORK_ITEM_CHECKLIST_TITLE_LENGTH,
    ),
  };
  const candidate = {
    ...state,
    workItemChecklists: [...state.workItemChecklists, checklist],
  };
  assertWorkItemChecklistValid(candidate, checklist);
  return addChecklistActivity(candidate, context, actorId, workItem.id, "CHECKLIST_CREATED", {
    checklistId: id,
  });
}

function updateWorkItemChecklist(
  state: DomainState,
  actorId: EntityId,
  checklistId: EntityId,
  input: UpdateWorkItemChecklistInput,
  context: ResolvedContext,
): DomainState {
  const current = getChecklistOrThrow(state, checklistId);
  const { workItem } = getEditableCollaborationWorkItem(
    state,
    actorId,
    current.workItemId,
  );
  const title = normalizeBoundedText(
    input.title,
    "Название чек-листа",
    MAX_WORK_ITEM_CHECKLIST_TITLE_LENGTH,
  );
  if (title === current.title) return state;
  const updated: WorkItemChecklist = {
    ...current,
    title,
    updatedAt: context.now(),
  };
  const candidate = {
    ...state,
    workItemChecklists: state.workItemChecklists.map((checklist) =>
      checklist.id === checklistId ? updated : checklist,
    ),
  };
  return addChecklistActivity(candidate, context, actorId, workItem.id, "CHECKLIST_UPDATED", {
    checklistId,
  });
}

function deleteWorkItemChecklist(
  state: DomainState,
  actorId: EntityId,
  checklistId: EntityId,
  context: ResolvedContext,
): DomainState {
  const checklist = getChecklistOrThrow(state, checklistId);
  const { workItem } = getEditableCollaborationWorkItem(
    state,
    actorId,
    checklist.workItemId,
  );
  const candidate = {
    ...state,
    workItemChecklists: state.workItemChecklists.filter(
      (item) => item.id !== checklistId,
    ),
    workItemChecklistItems: state.workItemChecklistItems.filter(
      (item) => item.checklistId !== checklistId,
    ),
  };
  return addChecklistActivity(candidate, context, actorId, workItem.id, "CHECKLIST_DELETED", {
    checklistId,
  });
}

function createWorkItemChecklistItem(
  state: DomainState,
  actorId: EntityId,
  input: CreateWorkItemChecklistItemInput,
  context: ResolvedContext,
): DomainState {
  const checklist = getChecklistOrThrow(state, input.checklistId);
  const { workItem } = getEditableCollaborationWorkItem(
    state,
    actorId,
    checklist.workItemId,
  );
  const checklistItems = state.workItemChecklistItems.filter(
    (item) => item.checklistId === checklist.id,
  );
  const workItemChecklistIds = new Set(
    state.workItemChecklists
      .filter((candidate) => candidate.workItemId === workItem.id)
      .map((candidate) => candidate.id),
  );
  const totalItemCount = state.workItemChecklistItems.filter((item) =>
    workItemChecklistIds.has(item.checklistId),
  ).length;
  if (
    checklistItems.length >= MAX_WORK_ITEM_CHECKLIST_ITEMS_PER_CHECKLIST ||
    totalItemCount >= MAX_WORK_ITEM_CHECKLIST_ITEMS_PER_WORK_ITEM
  ) {
    throw new DomainError(
      "INVALID_INPUT",
      "Для задачи превышён лимит элементов чек-листов.",
      { checklistId: checklist.id },
    );
  }
  const id = input.id ?? context.createId("checklist-item");
  if (state.workItemChecklistItems.some((item) => item.id === id)) {
    throw new DomainError(
      "DUPLICATE_KEY",
      "Элемент чек-листа с таким id уже существует.",
    );
  }
  const timestamp = context.now();
  const item: WorkItemChecklistItem = {
    id,
    createdAt: timestamp,
    updatedAt: timestamp,
    checklistId: checklist.id,
    text: normalizeBoundedText(
      input.text,
      "Элемент чек-листа",
      MAX_WORK_ITEM_CHECKLIST_ITEM_TEXT_LENGTH,
    ),
    position: checklistItems.length,
  };
  const candidate = {
    ...state,
    workItemChecklistItems: [...state.workItemChecklistItems, item],
  };
  assertWorkItemChecklistItemValid(candidate, item);
  return addChecklistActivity(
    candidate,
    context,
    actorId,
    workItem.id,
    "CHECKLIST_ITEM_CREATED",
    { checklistId: checklist.id, checklistItemId: id },
  );
}

function updateWorkItemChecklistItem(
  state: DomainState,
  actorId: EntityId,
  checklistItemId: EntityId,
  input: UpdateWorkItemChecklistItemInput,
  context: ResolvedContext,
): DomainState {
  const current = getChecklistItemOrThrow(state, checklistItemId);
  const checklist = getChecklistOrThrow(state, current.checklistId);
  const { workItem } = getEditableCollaborationWorkItem(
    state,
    actorId,
    checklist.workItemId,
  );
  const text =
    input.text === undefined
      ? current.text
      : normalizeBoundedText(
          input.text,
          "Элемент чек-листа",
          MAX_WORK_ITEM_CHECKLIST_ITEM_TEXT_LENGTH,
        );
  const currentlyCompleted = current.completedAt !== undefined;
  const completed = input.completed ?? currentlyCompleted;
  if (text === current.text && completed === currentlyCompleted) return state;
  const timestamp = context.now();
  const updated: WorkItemChecklistItem = {
    ...current,
    text,
    updatedAt: timestamp,
    completedAt: completed
      ? currentlyCompleted
        ? current.completedAt
        : timestamp
      : undefined,
    completedById: completed
      ? currentlyCompleted
        ? current.completedById
        : actorId
      : undefined,
  };
  const candidate = {
    ...state,
    workItemChecklistItems: state.workItemChecklistItems.map((item) =>
      item.id === checklistItemId ? updated : item,
    ),
  };
  assertWorkItemChecklistItemValid(candidate, updated);
  return addChecklistActivity(
    candidate,
    context,
    actorId,
    workItem.id,
    completed !== currentlyCompleted
      ? completed
        ? "CHECKLIST_ITEM_COMPLETED"
        : "CHECKLIST_ITEM_REOPENED"
      : "CHECKLIST_ITEM_UPDATED",
    { checklistId: checklist.id, checklistItemId },
  );
}

function deleteWorkItemChecklistItem(
  state: DomainState,
  actorId: EntityId,
  checklistItemId: EntityId,
  context: ResolvedContext,
): DomainState {
  const current = getChecklistItemOrThrow(state, checklistItemId);
  const checklist = getChecklistOrThrow(state, current.checklistId);
  const { workItem } = getEditableCollaborationWorkItem(
    state,
    actorId,
    checklist.workItemId,
  );
  const timestamp = context.now();
  const positionById = new Map(
    state.workItemChecklistItems
      .filter(
        (item) =>
          item.checklistId === checklist.id && item.id !== checklistItemId,
      )
      .sort((left, right) => left.position - right.position)
      .map((item, index) => [item.id, index]),
  );
  const items = state.workItemChecklistItems
    .filter((item) => item.id !== checklistItemId)
    .map((item) => {
      const position = positionById.get(item.id);
      if (position === undefined) return item;
      return item.position === position
        ? item
        : { ...item, position, updatedAt: timestamp };
    });
  const candidate = { ...state, workItemChecklistItems: items };
  return addChecklistActivity(
    candidate,
    context,
    actorId,
    workItem.id,
    "CHECKLIST_ITEM_DELETED",
    { checklistId: checklist.id, checklistItemId },
  );
}

function reorderWorkItemChecklistItems(
  state: DomainState,
  actorId: EntityId,
  checklistId: EntityId,
  orderedItemIds: EntityId[],
  context: ResolvedContext,
): DomainState {
  const checklist = getChecklistOrThrow(state, checklistId);
  const { workItem } = getEditableCollaborationWorkItem(
    state,
    actorId,
    checklist.workItemId,
  );
  const currentItems = state.workItemChecklistItems
    .filter((item) => item.checklistId === checklistId)
    .sort((left, right) => left.position - right.position);
  if (
    orderedItemIds.length !== currentItems.length ||
    new Set(orderedItemIds).size !== orderedItemIds.length ||
    orderedItemIds.some(
      (itemId) => !currentItems.some((item) => item.id === itemId),
    )
  ) {
    throw new DomainError(
      "INVALID_INPUT",
      "Новый порядок должен содержать все элементы чек-листа ровно один раз.",
      { checklistId },
    );
  }
  if (orderedItemIds.every((itemId, index) => currentItems[index]?.id === itemId)) {
    return state;
  }
  const positionById = new Map(
    orderedItemIds.map((itemId, index) => [itemId, index]),
  );
  const timestamp = context.now();
  const candidate = {
    ...state,
    workItemChecklistItems: state.workItemChecklistItems.map((item) => {
      const position = positionById.get(item.id);
      return position === undefined
        ? item
        : { ...item, position, updatedAt: timestamp };
    }),
  };
  assertCollaborationCandidateIntegrity(candidate);
  return addChecklistActivity(
    candidate,
    context,
    actorId,
    workItem.id,
    "CHECKLIST_ITEMS_REORDERED",
    { checklistId },
  );
}

function getApprovalRequestOrThrow(
  state: DomainState,
  approvalRequestId: EntityId,
): WorkItemApprovalRequest {
  const request = state.workItemApprovalRequests.find(
    (candidate) => candidate.id === approvalRequestId,
  );
  if (!request) {
    throw new DomainError("NOT_FOUND", "Запрос согласования не найден.", {
      approvalRequestId,
    });
  }
  return request;
}

function createWorkItemApproval(
  state: DomainState,
  actorId: EntityId,
  input: CreateWorkItemApprovalInput,
  context: ResolvedContext,
): DomainState {
  const { workItem, project } = getEditableCollaborationWorkItem(
    state,
    actorId,
    input.workItemId,
  );
  if (
    state.workItemApprovalRequests.some(
      (request) =>
        request.workItemId === workItem.id && request.status === "PENDING",
    )
  ) {
    throw new DomainError(
      "INVALID_INPUT",
      "У задачи уже есть ожидающий запрос согласования.",
      { workItemId: workItem.id },
    );
  }
  if (
    input.approverIds.length < 1 ||
    input.approverIds.length > MAX_WORK_ITEM_APPROVERS ||
    new Set(input.approverIds).size !== input.approverIds.length ||
    input.approverIds.includes(actorId)
  ) {
    throw new DomainError(
      "INVALID_INPUT",
      `Выберите от 1 до ${MAX_WORK_ITEM_APPROVERS} уникальных согласующих, кроме автора запроса.`,
    );
  }
  for (const approverId of input.approverIds) {
    if (!isActiveWorkspaceMember(state, approverId, project.workspaceId)) {
      throw new DomainError(
        "INVALID_INPUT",
        "Согласующим может быть только активный участник рабочей области.",
        { approverId },
      );
    }
  }
  const id = input.id ?? context.createId("approval-request");
  if (state.workItemApprovalRequests.some((request) => request.id === id)) {
    throw new DomainError(
      "DUPLICATE_KEY",
      "Запрос согласования с таким id уже существует.",
    );
  }
  const timestamp = context.now();
  const request: WorkItemApprovalRequest = {
    id,
    createdAt: timestamp,
    updatedAt: timestamp,
    workItemId: workItem.id,
    requesterId: actorId,
    approverIds: [...input.approverIds],
    status: "PENDING",
  };
  const candidate = {
    ...state,
    workItemApprovalRequests: [...state.workItemApprovalRequests, request],
  };
  assertWorkItemApprovalRequestValid(candidate, request);
  return addActivity(candidate, context, {
    entityType: "WORK_ITEM",
    entityId: workItem.id,
    actorId,
    eventType: "WORK_ITEM_UPDATED",
    metadata: {
      collaborationAction: "APPROVAL_REQUESTED",
      approvalRequestId: id,
      approverIds: [...input.approverIds],
    },
  });
}

function respondWorkItemApproval(
  state: DomainState,
  actorId: EntityId,
  approvalRequestId: EntityId,
  input: RespondWorkItemApprovalInput,
  context: ResolvedContext,
): DomainState {
  const request = getApprovalRequestOrThrow(state, approvalRequestId);
  const workItem = getWorkItemOrThrow(state, request.workItemId);
  const project = getProjectOrThrow(state, workItem.projectId);
  assertPermission(state, actorId, "READ", project.workspaceId);
  if (request.status !== "PENDING") {
    throw new DomainError(
      "INVALID_INPUT",
      "Завершённый запрос согласования нельзя изменить.",
      { approvalRequestId, status: request.status },
    );
  }
  if (!request.approverIds.includes(actorId)) {
    throw new DomainError(
      "FORBIDDEN",
      "Ответить может только назначенный согласующий.",
      { approvalRequestId, actorId },
    );
  }
  if (
    state.workItemApprovalResponses.some(
      (response) =>
        response.approvalRequestId === approvalRequestId &&
        response.approverId === actorId,
    )
  ) {
    throw new DomainError(
      "INVALID_INPUT",
      "Согласующий уже ответил на этот запрос.",
      { approvalRequestId, actorId },
    );
  }
  if (input.decision !== "APPROVED" && input.decision !== "REJECTED") {
    throw new DomainError("INVALID_INPUT", "Решение согласующего не поддерживается.");
  }
  const comment = compactOptionalText(input.comment);
  if (comment && comment.length > MAX_APPROVAL_RESPONSE_COMMENT_LENGTH) {
    throw new DomainError(
      "INVALID_INPUT",
      `Комментарий не может быть длиннее ${MAX_APPROVAL_RESPONSE_COMMENT_LENGTH} символов.`,
    );
  }
  const timestamp = context.now();
  const response: WorkItemApprovalResponse = {
    id: context.createId("approval-response"),
    createdAt: timestamp,
    updatedAt: timestamp,
    approvalRequestId,
    approverId: actorId,
    decision: input.decision,
    comment,
  };
  const responses = [...state.workItemApprovalResponses, response];
  const responseCount = responses.filter(
    (candidate) => candidate.approvalRequestId === approvalRequestId,
  ).length;
  const status =
    input.decision === "REJECTED"
      ? "REJECTED"
      : responseCount === request.approverIds.length
        ? "APPROVED"
        : "PENDING";
  const updatedRequest: WorkItemApprovalRequest = {
    ...request,
    status,
    resolvedAt: status === "PENDING" ? undefined : timestamp,
    updatedAt: timestamp,
  };
  const candidate = {
    ...state,
    workItemApprovalResponses: responses,
    workItemApprovalRequests: state.workItemApprovalRequests.map((item) =>
      item.id === approvalRequestId ? updatedRequest : item,
    ),
  };
  assertWorkItemApprovalResponseValid(candidate, response);
  assertWorkItemApprovalRequestValid(candidate, updatedRequest);
  return addActivity(candidate, context, {
    entityType: "WORK_ITEM",
    entityId: workItem.id,
    actorId,
    eventType: "WORK_ITEM_UPDATED",
    metadata: {
      collaborationAction:
        input.decision === "APPROVED" ? "APPROVAL_APPROVED" : "APPROVAL_REJECTED",
      approvalRequestId,
      approvalResponseId: response.id,
    },
  });
}

function cancelWorkItemApproval(
  state: DomainState,
  actorId: EntityId,
  approvalRequestId: EntityId,
  context: ResolvedContext,
): DomainState {
  const request = getApprovalRequestOrThrow(state, approvalRequestId);
  const workItem = getWorkItemOrThrow(state, request.workItemId);
  const project = getProjectOrThrow(state, workItem.projectId);
  const role = assertPermission(state, actorId, "READ", project.workspaceId);
  if (request.status !== "PENDING") {
    throw new DomainError(
      "INVALID_INPUT",
      "Завершённый запрос согласования нельзя отменить.",
      { approvalRequestId, status: request.status },
    );
  }
  if (
    actorId !== request.requesterId &&
    role !== "ADMIN" &&
    role !== "MANAGER"
  ) {
    throw new DomainError(
      "FORBIDDEN",
      "Отменить согласование может автор запроса, руководитель или администратор.",
      { approvalRequestId },
    );
  }
  const timestamp = context.now();
  const updatedRequest: WorkItemApprovalRequest = {
    ...request,
    status: "CANCELED",
    resolvedAt: timestamp,
    updatedAt: timestamp,
  };
  const candidate = {
    ...state,
    workItemApprovalRequests: state.workItemApprovalRequests.map((item) =>
      item.id === approvalRequestId ? updatedRequest : item,
    ),
  };
  assertWorkItemApprovalRequestValid(candidate, updatedRequest);
  return addActivity(candidate, context, {
    entityType: "WORK_ITEM",
    entityId: workItem.id,
    actorId,
    eventType: "WORK_ITEM_UPDATED",
    metadata: { collaborationAction: "APPROVAL_CANCELED", approvalRequestId },
  });
}

function getProjectDecisionOrThrow(
  state: DomainState,
  decisionId: EntityId,
): ProjectDecision {
  const decision = state.projectDecisions.find(
    (candidate) => candidate.id === decisionId,
  );
  if (!decision) {
    throw new DomainError("NOT_FOUND", "Решение проекта не найдено.", {
      decisionId,
    });
  }
  return decision;
}

function createProjectDecisionEntity(
  state: DomainState,
  actorId: EntityId,
  input: CreateProjectDecisionInput,
  context: ResolvedContext,
  supersedesDecisionId?: EntityId,
): ProjectDecision {
  const project = getProjectOrThrow(state, input.projectId);
  assertPermission(state, actorId, "MANAGE_PROJECTS", project.workspaceId);
  assertProjectMutable(project);
  const id = input.id ?? context.createId("project-decision");
  if (state.projectDecisions.some((decision) => decision.id === id)) {
    throw new DomainError(
      "DUPLICATE_KEY",
      "Решение проекта с таким id уже существует.",
    );
  }
  const linkedWorkItem = input.linkedWorkItemId
    ? getWorkItemOrThrow(state, input.linkedWorkItemId)
    : undefined;
  if (linkedWorkItem && linkedWorkItem.projectId !== project.id) {
    throw new DomainError(
      "INVALID_INPUT",
      "К новому решению можно привязать только задачу этого проекта.",
      { linkedWorkItemId: linkedWorkItem.id, projectId: project.id },
    );
  }
  if (input.approvalRequestId) {
    const approval = getApprovalRequestOrThrow(
      state,
      input.approvalRequestId,
    );
    const approvalWorkItem = getWorkItemOrThrow(state, approval.workItemId);
    if (
      approval.status === "PENDING" ||
      approvalWorkItem.projectId !== project.id ||
      (linkedWorkItem && approval.workItemId !== linkedWorkItem.id)
    ) {
      throw new DomainError(
        "INVALID_INPUT",
        "Решение можно связать только с завершённым согласованием задачи этого проекта.",
        { approvalRequestId: approval.id, projectId: project.id },
      );
    }
  }
  const timestamp = context.now();
  const description = compactOptionalText(input.description);
  if (
    description !== undefined &&
    description.length > MAX_PROJECT_DECISION_DESCRIPTION_LENGTH
  ) {
    throw new DomainError(
      "INVALID_INPUT",
      `Описание решения не может быть длиннее ${MAX_PROJECT_DECISION_DESCRIPTION_LENGTH} символов.`,
    );
  }
  return {
    id,
    createdAt: timestamp,
    updatedAt: timestamp,
    projectId: project.id,
    title: normalizeBoundedText(
      input.title,
      "Название решения",
      MAX_PROJECT_DECISION_TITLE_LENGTH,
    ),
    description,
    status: "ACTIVE",
    decidedById: actorId,
    decidedAt: timestamp,
    linkedWorkItemId: input.linkedWorkItemId,
    approvalRequestId: input.approvalRequestId,
    supersedesDecisionId,
  };
}

function createProjectDecision(
  state: DomainState,
  actorId: EntityId,
  input: CreateProjectDecisionInput,
  context: ResolvedContext,
): DomainState {
  const decision = createProjectDecisionEntity(
    state,
    actorId,
    input,
    context,
  );
  const candidate = {
    ...state,
    projectDecisions: [...state.projectDecisions, decision],
  };
  assertProjectDecisionValid(candidate, decision);
  assertCollaborationCandidateIntegrity(candidate);
  return addActivity(candidate, context, {
    entityType: "PROJECT",
    entityId: decision.projectId,
    actorId,
    eventType: "PROJECT_UPDATED",
    metadata: {
      collaborationAction: "DECISION_RECORDED",
      decisionId: decision.id,
    },
  });
}

function supersedeProjectDecision(
  state: DomainState,
  actorId: EntityId,
  decisionId: EntityId,
  input: SupersedeProjectDecisionInput,
  context: ResolvedContext,
): DomainState {
  const current = getProjectDecisionOrThrow(state, decisionId);
  if (current.status !== "ACTIVE") {
    throw new DomainError(
      "INVALID_INPUT",
      "Уже заменённое решение нельзя заменить повторно.",
      { decisionId },
    );
  }
  const replacement = createProjectDecisionEntity(
    state,
    actorId,
    { ...input, projectId: current.projectId },
    context,
    current.id,
  );
  const timestamp = replacement.createdAt;
  const superseded: ProjectDecision = {
    ...current,
    status: "SUPERSEDED",
    updatedAt: timestamp,
  };
  const candidate = {
    ...state,
    projectDecisions: [
      ...state.projectDecisions.map((decision) =>
        decision.id === current.id ? superseded : decision,
      ),
      replacement,
    ],
  };
  assertProjectDecisionValid(candidate, superseded);
  assertProjectDecisionValid(candidate, replacement);
  assertCollaborationCandidateIntegrity(candidate);
  return addActivity(candidate, context, {
    entityType: "PROJECT",
    entityId: current.projectId,
    actorId,
    eventType: "PROJECT_UPDATED",
    metadata: {
      collaborationAction: "DECISION_SUPERSEDED",
      decisionId: current.id,
      replacementDecisionId: replacement.id,
    },
  });
}

export function applyDomainCommand(
  state: DomainState,
  command: DomainCommand,
  executionContext?: CommandExecutionContext,
): DomainState {
  const context = resolveContext(executionContext);
  let nextState: DomainState;

  switch (command.type) {
    case "SET_CURRENT_USER":
      nextState = setCurrentUser(state, command.userId);
      break;
    case "ADD_WORKSPACE_USER":
      nextState = addWorkspaceUser(
        state,
        command.actorId,
        command.input,
        context,
      );
      break;
    case "UPDATE_USER":
      nextState = updateUser(
        state,
        command.actorId,
        command.workspaceId,
        command.userId,
        command.input,
        context,
      );
      break;
    case "SET_USER_ROLE":
      nextState = setUserRole(
        state,
        command.actorId,
        command.workspaceId,
        command.userId,
        command.role,
        context,
      );
      break;
    case "SET_USER_STATUS":
      nextState = setUserStatus(
        state,
        command.actorId,
        command.workspaceId,
        command.userId,
        command.status,
        context,
      );
      break;
    case "CREATE_PROJECT":
      nextState = createProject(state, command.actorId, command.input, context);
      break;
    case "UPDATE_PROJECT":
      nextState = updateProject(
        state,
        command.actorId,
        command.projectId,
        command.input,
        context,
      );
      break;
    case "ARCHIVE_PROJECT":
      nextState = archiveProject(state, command.actorId, command.projectId, context);
      break;
    case "CREATE_CLIENT_COMPANY":
      nextState = createClientCompany(
        state,
        command.actorId,
        command.input,
        context,
      );
      break;
    case "UPDATE_CLIENT_COMPANY":
      nextState = updateClientCompany(
        state,
        command.actorId,
        command.clientCompanyId,
        command.input,
        context,
      );
      break;
    case "ARCHIVE_CLIENT_COMPANY":
      nextState = archiveClientCompany(
        state,
        command.actorId,
        command.clientCompanyId,
        context,
      );
      break;
    case "UPSERT_PROJECT_BUDGET":
      nextState = upsertProjectBudget(
        state,
        command.actorId,
        command.input,
        context,
      );
      break;
    case "CREATE_BUDGET_SERVICE":
      nextState = createBudgetService(
        state,
        command.actorId,
        command.input,
        context,
      );
      break;
    case "UPDATE_BUDGET_SERVICE":
      nextState = updateBudgetService(
        state,
        command.actorId,
        command.budgetServiceId,
        command.input,
        context,
      );
      break;
    case "ARCHIVE_BUDGET_SERVICE":
      nextState = archiveBudgetService(
        state,
        command.actorId,
        command.budgetServiceId,
        context,
      );
      break;
    case "ASSIGN_WORK_ITEM_BUDGET_SERVICE":
      nextState = assignWorkItemBudgetService(
        state,
        command.actorId,
        command.workItemId,
        command.budgetServiceId,
        context,
      );
      break;
    case "ASSIGN_RESOURCE_BOOKING_BUDGET_SERVICE":
      nextState = assignResourceBookingBudgetService(
        state,
        command.actorId,
        command.bookingId,
        command.budgetServiceId,
        context,
      );
      break;
    case "CREATE_STAGE":
      nextState = createStage(state, command.actorId, command.input, context);
      break;
    case "UPDATE_STAGE":
      nextState = updateStage(
        state,
        command.actorId,
        command.stageId,
        command.input,
        context,
      );
      break;
    case "REORDER_STAGES":
      nextState = reorderStages(
        state,
        command.actorId,
        command.projectId,
        command.orderedStageIds,
        context,
      );
      break;
    case "DELETE_STAGE":
      nextState = deleteStage(state, command.actorId, command.stageId, context);
      break;
    case "CREATE_WORK_ITEM":
      nextState = createWorkItem(state, command.actorId, command.input, context);
      break;
    case "UPDATE_WORK_ITEM":
      nextState = updateWorkItem(
        state,
        command.actorId,
        command.workItemId,
        command.input,
        context,
      );
      break;
    case "BULK_UPDATE_WORK_ITEMS":
      nextState = bulkUpdateWorkItems(
        state,
        command.actorId,
        command.workItemIds,
        command.input,
        context,
      );
      break;
    case "MOVE_WORK_ITEM":
      nextState = moveWorkItem(
        state,
        command.actorId,
        command.workItemId,
        command.input,
        context,
      );
      break;
    case "ARCHIVE_WORK_ITEM":
      nextState = archiveWorkItem(
        state,
        command.actorId,
        command.workItemId,
        context,
      );
      break;
    case "TRANSITION_WORK_ITEM":
      nextState = transitionWorkItem(
        state,
        command.actorId,
        command.workItemId,
        command.transitionId,
        context,
      );
      break;
    case "SET_PLANNING_BUCKET":
      nextState = setPlanningBucket(
        state,
        command.actorId,
        command.workItemId,
        command.planningBucket,
        context,
      );
      break;
    case "ADD_COMMENT":
      nextState = addComment(
        state,
        command.actorId,
        command.workItemId,
        command.body,
        command.commentId,
        command.parentCommentId,
        command.mentions,
        context,
      );
      break;
    case "LOG_WORK":
      nextState = logWork(
        state,
        command.actorId,
        command.workItemId,
        command.input,
        context,
      );
      break;
    case "UPDATE_WORKLOG":
      nextState = updateWorklog(
        state,
        command.actorId,
        command.worklogId,
        command.input,
        context,
      );
      break;
    case "DELETE_WORKLOG":
      nextState = deleteWorklog(
        state,
        command.actorId,
        command.worklogId,
        context,
      );
      break;
    case "START_TIMER":
      nextState = startTimer(
        state,
        command.actorId,
        command.workItemId,
        context,
      );
      break;
    case "STOP_TIMER":
      nextState = stopTimer(
        state,
        command.actorId,
        command.description,
        context,
      );
      break;
    case "DISCARD_TIMER":
      nextState = discardTimer(state, command.actorId, context);
      break;
    case "SCHEDULE_WORK_ITEM":
      nextState = scheduleWorkItem(
        state,
        command.actorId,
        command.workItemId,
        command.assigneeId,
        command.startDate,
        command.dueDate,
        context,
      );
      break;
    case "WATCH_WORK_ITEM":
      nextState = setWorkItemWatching(
        state,
        command.actorId,
        command.workItemId,
        true,
        context,
      );
      break;
    case "UNWATCH_WORK_ITEM":
      nextState = setWorkItemWatching(
        state,
        command.actorId,
        command.workItemId,
        false,
        context,
      );
      break;
    case "SET_NOTIFICATION_READ":
      nextState = setNotificationRead(
        state,
        command.actorId,
        command.notificationId,
        command.read,
        context,
      );
      break;
    case "MARK_ALL_NOTIFICATIONS_READ":
      nextState = markAllNotificationsRead(
        state,
        command.actorId,
        context,
      );
      break;
    case "CREATE_SAVED_VIEW":
      nextState = createSavedView(state, command.actorId, command.input, context);
      break;
    case "UPDATE_SAVED_VIEW":
      nextState = updateSavedView(
        state,
        command.actorId,
        command.viewId,
        command.input,
        context,
      );
      break;
    case "DELETE_SAVED_VIEW":
      nextState = deleteSavedView(state, command.actorId, command.viewId);
      break;
    case "SET_SAVED_VIEW_FAVORITE":
      nextState = setSavedViewFavorite(
        state,
        command.actorId,
        command.viewId,
        command.favorite,
        context,
      );
      break;
    case "CREATE_RESOURCE_BOOKING":
      nextState = createResourceBooking(
        state,
        command.actorId,
        command.input,
        context,
      );
      break;
    case "UPDATE_RESOURCE_BOOKING":
      nextState = updateResourceBooking(
        state,
        command.actorId,
        command.bookingId,
        command.input,
        context,
      );
      break;
    case "DELETE_RESOURCE_BOOKING":
      nextState = deleteResourceBooking(
        state,
        command.actorId,
        command.bookingId,
        context,
      );
      break;
    case "CREATE_RESOURCE_ABSENCE":
      nextState = createResourceAbsence(
        state,
        command.actorId,
        command.input,
        context,
      );
      break;
    case "UPDATE_RESOURCE_ABSENCE":
      nextState = updateResourceAbsence(
        state,
        command.actorId,
        command.absenceId,
        command.input,
        context,
      );
      break;
    case "DELETE_RESOURCE_ABSENCE":
      nextState = deleteResourceAbsence(
        state,
        command.actorId,
        command.absenceId,
        context,
      );
      break;
    case "INTERNAL_ADD_WORK_ITEM_ATTACHMENT_METADATA":
      nextState = addWorkItemAttachmentMetadata(
        state,
        command.actorId,
        command.input,
        context,
      );
      break;
    case "INTERNAL_DELETE_WORK_ITEM_ATTACHMENT_METADATA":
      nextState = deleteWorkItemAttachmentMetadata(
        state,
        command.actorId,
        command.attachmentId,
        context,
      );
      break;
    case "CREATE_WORK_ITEM_CHECKLIST":
      nextState = createWorkItemChecklist(
        state,
        command.actorId,
        command.input,
        context,
      );
      break;
    case "UPDATE_WORK_ITEM_CHECKLIST":
      nextState = updateWorkItemChecklist(
        state,
        command.actorId,
        command.checklistId,
        command.input,
        context,
      );
      break;
    case "DELETE_WORK_ITEM_CHECKLIST":
      nextState = deleteWorkItemChecklist(
        state,
        command.actorId,
        command.checklistId,
        context,
      );
      break;
    case "CREATE_WORK_ITEM_CHECKLIST_ITEM":
      nextState = createWorkItemChecklistItem(
        state,
        command.actorId,
        command.input,
        context,
      );
      break;
    case "UPDATE_WORK_ITEM_CHECKLIST_ITEM":
      nextState = updateWorkItemChecklistItem(
        state,
        command.actorId,
        command.checklistItemId,
        command.input,
        context,
      );
      break;
    case "DELETE_WORK_ITEM_CHECKLIST_ITEM":
      nextState = deleteWorkItemChecklistItem(
        state,
        command.actorId,
        command.checklistItemId,
        context,
      );
      break;
    case "REORDER_WORK_ITEM_CHECKLIST_ITEMS":
      nextState = reorderWorkItemChecklistItems(
        state,
        command.actorId,
        command.checklistId,
        command.orderedItemIds,
        context,
      );
      break;
    case "CREATE_WORK_ITEM_APPROVAL":
      nextState = createWorkItemApproval(
        state,
        command.actorId,
        command.input,
        context,
      );
      break;
    case "RESPOND_WORK_ITEM_APPROVAL":
      nextState = respondWorkItemApproval(
        state,
        command.actorId,
        command.approvalRequestId,
        command.input,
        context,
      );
      break;
    case "CANCEL_WORK_ITEM_APPROVAL":
      nextState = cancelWorkItemApproval(
        state,
        command.actorId,
        command.approvalRequestId,
        context,
      );
      break;
    case "CREATE_PROJECT_DECISION":
      nextState = createProjectDecision(
        state,
        command.actorId,
        command.input,
        context,
      );
      break;
    case "SUPERSEDE_PROJECT_DECISION":
      nextState = supersedeProjectDecision(
        state,
        command.actorId,
        command.decisionId,
        command.input,
        context,
      );
      break;
    default: {
      const exhaustive: never = command;
      throw new DomainError("INVALID_INPUT", "Неизвестная доменная команда.", {
        command: exhaustive,
      });
    }
  }

  assertDomainStateIntegrity(nextState);
  return nextState;
}
