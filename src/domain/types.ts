export const DOMAIN_SCHEMA_VERSION = 2 as const;

export type EntityId = string;
export type IsoDate = string;
export type IsoDateTime = string;

export interface BaseEntity {
  id: EntityId;
  createdAt: IsoDateTime;
  updatedAt: IsoDateTime;
}

export const WORKSPACE_ROLES = ["ADMIN", "MANAGER", "MEMBER", "VIEWER"] as const;
export const USER_STATUSES = ["ACTIVE", "INACTIVE"] as const;

export type WorkspaceRole = (typeof WORKSPACE_ROLES)[number];
export type UserStatus = (typeof USER_STATUSES)[number];
export type ProjectStatus =
  | "PLANNED"
  | "ACTIVE"
  | "PAUSED"
  | "COMPLETED"
  | "ARCHIVED";
export type ProjectHealth =
  | "ON_TRACK"
  | "AT_RISK"
  | "OFF_TRACK"
  | "PAUSED"
  | "DONE";
export type WorkItemPriority =
  | "NO_PRIORITY"
  | "LOW"
  | "MEDIUM"
  | "HIGH"
  | "URGENT";
export type PlanningBucket = "BACKLOG" | "ACTIVE";
export type WorkflowStatusCategory = "TODO" | "IN_PROGRESS" | "DONE";
export type WorkItemHierarchyLevel = 1 | 2 | 3;
export const NOTIFICATION_KINDS = [
  "MENTION",
  "REPLY",
  "ASSIGNED",
  "WATCHED_COMMENT",
  "WATCHED_STATUS",
] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

export interface Workspace extends BaseEntity {
  name: string;
  slug: string;
}

export interface User extends BaseEntity {
  displayName: string;
  email: string;
  status: UserStatus;
  avatarColor?: string;
  jobTitle?: string;
  capacityMinutesPerDay?: number;
}

export interface WorkspaceMember extends BaseEntity {
  workspaceId: EntityId;
  userId: EntityId;
  role: WorkspaceRole;
}

export interface Team extends BaseEntity {
  workspaceId: EntityId;
  name: string;
  key: string;
  description?: string;
}

export interface TeamMember extends BaseEntity {
  teamId: EntityId;
  userId: EntityId;
  isLead: boolean;
}

export interface Project extends BaseEntity {
  workspaceId: EntityId;
  teamId: EntityId;
  key: string;
  name: string;
  ownerId: EntityId;
  status: ProjectStatus;
  health: ProjectHealth;
  typeSchemeId: EntityId;
  workflowSchemeId: EntityId;
  summary?: string;
  description?: string;
  startDate?: IsoDate;
  targetDate?: IsoDate;
  color?: string;
  nextWorkItemSequence?: number;
  archivedAt?: IsoDateTime;
}

export interface ProjectStage extends BaseEntity {
  projectId: EntityId;
  sequence: number;
  title: string;
  startDate: IsoDate;
  endDate: IsoDate;
  description?: string;
}

export interface WorkItemType extends BaseEntity {
  key: string;
  name: string;
  hierarchyLevel: WorkItemHierarchyLevel;
  canBeStandalone: boolean;
  allowedParentTypeIds: EntityId[];
  icon?: string;
  color?: string;
}

export interface WorkItemTypeScheme extends BaseEntity {
  name: string;
  workItemTypeIds: EntityId[];
}

export interface Workflow extends BaseEntity {
  name: string;
  statusIds: EntityId[];
  transitionIds: EntityId[];
}

export interface WorkflowStatus extends BaseEntity {
  workflowId: EntityId;
  key: string;
  name: string;
  category: WorkflowStatusCategory;
  order: number;
  color: string;
}

export interface WorkflowTransition extends BaseEntity {
  workflowId: EntityId;
  name: string;
  fromStatusId: EntityId | "ANY";
  toStatusId: EntityId;
}

export interface WorkflowScheme extends BaseEntity {
  name: string;
  typeToWorkflowMap: Record<EntityId, EntityId>;
}

export interface BoardColumn extends BaseEntity {
  name: string;
  order: number;
  mappedStatusIds: EntityId[];
}

export interface WorkItem extends BaseEntity {
  projectId: EntityId;
  sequence: number;
  typeId: EntityId;
  title: string;
  statusId: EntityId;
  reporterId: EntityId;
  priority: WorkItemPriority;
  planningBucket: PlanningBucket;
  description?: string;
  assigneeId?: EntityId;
  startDate?: IsoDate;
  dueDate?: IsoDate;
  originalEstimateMinutes?: number;
  remainingEstimateMinutes?: number;
  labels: string[];
  watcherIds?: EntityId[];
  previousKeys?: string[];
  parentId?: EntityId;
  directStageId?: EntityId;
  completedAt?: IsoDateTime;
  archivedAt?: IsoDateTime;
}

export interface Comment extends BaseEntity {
  workItemId: EntityId;
  authorId: EntityId;
  body: string;
  parentCommentId?: EntityId;
  mentions?: CommentMention[];
}

export interface CommentMention {
  userId: EntityId;
  start: number;
  end: number;
}

export interface Worklog extends BaseEntity {
  workItemId: EntityId;
  authorId: EntityId;
  workDate: IsoDate;
  durationMinutes: number;
  description?: string;
}

export interface ActiveTimer {
  userId: EntityId;
  workItemId: EntityId;
  startedAt: IsoDateTime;
}

export interface Notification extends BaseEntity {
  occurredAt: IsoDateTime;
  userId: EntityId;
  actorId: EntityId;
  workItemId: EntityId;
  kind: NotificationKind;
  sourceCommentId?: EntityId;
  readAt?: IsoDateTime;
}

export type ActivityEntityType =
  | "USER"
  | "PROJECT"
  | "STAGE"
  | "WORK_ITEM"
  | "COMMENT"
  | "WORKLOG";

export type ActivityEventType =
  | "USER_ADDED"
  | "USER_UPDATED"
  | "USER_ROLE_CHANGED"
  | "USER_STATUS_CHANGED"
  | "PROJECT_CREATED"
  | "PROJECT_UPDATED"
  | "PROJECT_ARCHIVED"
  | "STAGE_CREATED"
  | "STAGE_UPDATED"
  | "STAGE_REORDERED"
  | "STAGE_DELETED"
  | "WORK_ITEM_CREATED"
  | "WORK_ITEM_UPDATED"
  | "WORK_ITEM_MOVED"
  | "WORK_ITEM_ARCHIVED"
  | "WORK_ITEM_STATUS_TRANSITIONED"
  | "WORK_ITEM_PLANNING_BUCKET_CHANGED"
  | "WORK_ITEM_SCHEDULED"
  | "COMMENT_ADDED"
  | "WORKLOG_CREATED"
  | "WORKLOG_UPDATED"
  | "WORKLOG_DELETED"
  | "TIMER_STARTED"
  | "TIMER_STOPPED"
  | "TIMER_DISCARDED";

export interface ActivityEvent extends BaseEntity {
  entityType: ActivityEntityType;
  entityId: EntityId;
  actorId: EntityId;
  eventType: ActivityEventType;
  occurredAt: IsoDateTime;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
}

export interface DomainState {
  schemaVersion: typeof DOMAIN_SCHEMA_VERSION;
  seededAt: IsoDateTime;
  currentUserId: EntityId;
  workspaces: Workspace[];
  users: User[];
  workspaceMembers: WorkspaceMember[];
  teams: Team[];
  teamMembers: TeamMember[];
  projects: Project[];
  stages: ProjectStage[];
  workItemTypes: WorkItemType[];
  workItemTypeSchemes: WorkItemTypeScheme[];
  workflows: Workflow[];
  workflowStatuses: WorkflowStatus[];
  workflowTransitions: WorkflowTransition[];
  workflowSchemes: WorkflowScheme[];
  boardColumns: BoardColumn[];
  workItems: WorkItem[];
  comments: Comment[];
  worklogs: Worklog[];
  activeTimers: ActiveTimer[];
  activityEvents: ActivityEvent[];
  notifications?: Notification[];
}
