import {
  getEffectiveStageId,
  getActivityWorkItemId,
  getProjectProgress,
  getStageProgress,
  getWorkItemKey,
  isOverdue,
  isWorkItemDone,
} from "../../domain/selectors";
import type {
  ActivityEvent,
  DomainState,
  EntityId,
  Project,
  ProjectHealth,
  ProjectStage,
  User,
  WorkItem,
  WorkflowStatusCategory,
} from "../../domain/types";

const DAY_MS = 86_400_000;
export const DEFAULT_ITEM_CAPACITY = 5;

const HEALTH_LABELS: Record<ProjectHealth, string> = {
  ON_TRACK: "По плану",
  AT_RISK: "Есть риск",
  OFF_TRACK: "Вне плана",
  PAUSED: "На паузе",
  DONE: "Завершён",
};

const ACTIVITY_LABELS: Record<ActivityEvent["eventType"], string> = {
  PROJECT_CREATED: "создал проект",
  PROJECT_UPDATED: "обновил проект",
  PROJECT_ARCHIVED: "архивировал проект",
  STAGE_CREATED: "добавил этап",
  STAGE_UPDATED: "обновил этап",
  STAGE_REORDERED: "изменил порядок этапов",
  STAGE_DELETED: "удалил этап",
  WORK_ITEM_CREATED: "создал задачу",
  WORK_ITEM_UPDATED: "обновил задачу",
  WORK_ITEM_MOVED: "перенёс задачу в другой проект",
  WORK_ITEM_ARCHIVED: "архивировал задачу",
  WORK_ITEM_STATUS_TRANSITIONED: "изменил статус задачи",
  WORK_ITEM_PLANNING_BUCKET_CHANGED: "изменил планирование задачи",
  WORK_ITEM_SCHEDULED: "изменил расписание задачи",
  COMMENT_ADDED: "добавил комментарий",
  WORKLOG_CREATED: "записал время",
  WORKLOG_UPDATED: "изменил запись времени",
  WORKLOG_DELETED: "удалил запись времени",
  TIMER_STARTED: "запустил таймер",
  TIMER_STOPPED: "остановил таймер",
  TIMER_DISCARDED: "сбросил таймер",
  USER_ADDED: "добавил пользователя",
  USER_UPDATED: "обновил профиль пользователя",
  USER_ROLE_CHANGED: "изменил роль пользователя",
  USER_STATUS_CHANGED: "изменил статус пользователя",
  RESOURCE_BOOKING_CREATED: "добавил бронирование ресурса",
  RESOURCE_BOOKING_UPDATED: "изменил бронирование ресурса",
  RESOURCE_BOOKING_DELETED: "удалил бронирование ресурса",
  RESOURCE_ABSENCE_CREATED: "добавил отсутствие",
  RESOURCE_ABSENCE_UPDATED: "изменил отсутствие",
  RESOURCE_ABSENCE_DELETED: "удалил отсутствие",
};

const SHORT_DATE_FORMATTER = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
});

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

export type ReleaseTone = "neutral" | "accent" | "success" | "warning" | "danger";

export interface DashboardKpi {
  id: "ACTIVE_PROJECTS" | "PORTFOLIO_PROGRESS" | "AT_RISK" | "OVERDUE";
  label: string;
  value: number;
  suffix?: string;
  detail: string;
  tone: ReleaseTone;
}

export interface ReleaseProjectSummary {
  project: Project;
  owner?: User;
  progress: number;
  openCount: number;
  overdueCount: number;
  dueSoonCount: number;
}

export interface DashboardAttentionItem {
  id: string;
  kind: "PROJECT_HEALTH" | "OVERDUE_WORK_ITEM" | "UNASSIGNED_URGENT";
  severity: "warning" | "danger";
  title: string;
  detail: string;
  projectId: EntityId;
  workItemId?: EntityId;
  dueDate?: string;
}

export interface DashboardFocusItem {
  id: string;
  kind: "OVERDUE_WORK_ITEM" | "UNASSIGNED_URGENT" | "PROJECT_RISK" | "DUE_SOON";
  severity: "warning" | "danger";
  title: string;
  reason: string;
  context: string;
  actionLabel: "Открыть" | "Назначить" | "Открыть проект";
  projectId: EntityId;
  workItemId?: EntityId;
  score: number;
}

export interface RecentActivityItem {
  event: ActivityEvent;
  actor?: User;
  project?: Project;
  workItem?: WorkItem;
  action: string;
  subject: string;
  timestampLabel: string;
}

export interface ReleaseDashboardModel {
  kpis: DashboardKpi[];
  projects: ReleaseProjectSummary[];
  attention: DashboardAttentionItem[];
  focus: DashboardFocusItem[];
  recentActivity: RecentActivityItem[];
  myOpenCount: number;
  todayLabel: string;
}

export interface TimelineWeek {
  id: string;
  date: string;
  label: string;
  isCurrent: boolean;
}

export interface TimelineWorkItem {
  workItem: WorkItem;
  key: string;
  dueDate?: string;
  leftPercent?: number;
  isOverdue: boolean;
  isCurrentUser: boolean;
  statusCategory: WorkflowStatusCategory;
}

export interface ProjectTimelineRow {
  id: string;
  stage?: ProjectStage;
  title: string;
  periodLabel: string;
  progress: number;
  leftPercent: number;
  widthPercent: number;
  items: TimelineWorkItem[];
}

export interface ProjectTimelineModel {
  project: Project;
  rangeStart: string;
  rangeEnd: string;
  weeks: TimelineWeek[];
  rows: ProjectTimelineRow[];
  todayPercent?: number;
  scheduledCount: number;
  unscheduledCount: number;
}

export type WorkloadLevel = "AVAILABLE" | "BALANCED" | "HIGH" | "OVERLOADED";

export interface TeamMemberWorkload {
  user: User;
  isCurrentUser: boolean;
  openCount: number;
  completedCount: number;
  overdueCount: number;
  urgentCount: number;
  utilizationPercent: number;
  barPercent: number;
  level: WorkloadLevel;
  items: WorkItem[];
}

export interface WorkloadRiskItem {
  workItem: WorkItem;
  key: string;
  assignee?: User;
  isOverdue: boolean;
}

export interface TeamWorkloadModel {
  project: Project;
  members: TeamMemberWorkload[];
  riskQueue: WorkloadRiskItem[];
  capacityPerMember: number;
  totalOpen: number;
  availableCapacity: number;
  overloadedCount: number;
  unassignedCount: number;
}

function parseIsoDate(value: string): number {
  const [year = 1970, month = 1, day = 1] = value.split("-").map(Number);
  return Date.UTC(year, month - 1, day) / DAY_MS;
}

function toIsoDate(dayNumber: number): string {
  return new Date(dayNumber * DAY_MS).toISOString().slice(0, 10);
}

function localToday(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function startOfWeek(dayNumber: number): number {
  const weekday = new Date(dayNumber * DAY_MS).getUTCDay();
  return dayNumber - ((weekday + 6) % 7);
}

function endOfWeek(dayNumber: number): number {
  return startOfWeek(dayNumber) + 6;
}

function formatDate(value?: string): string {
  if (!value) {
    return "Без срока";
  }
  return SHORT_DATE_FORMATTER.format(new Date(`${value}T12:00:00`)).replace(".", "");
}

function statusCategoryById(state: DomainState): Map<EntityId, WorkflowStatusCategory> {
  return new Map(state.workflowStatuses.map((status) => [status.id, status.category]));
}

function projectForEvent(state: DomainState, event: ActivityEvent): Project | undefined {
  if (event.entityType === "PROJECT") {
    return state.projects.find((project) => project.id === event.entityId);
  }
  if (event.entityType === "STAGE") {
    const stage = state.stages.find((candidate) => candidate.id === event.entityId);
    return stage
      ? state.projects.find((project) => project.id === stage.projectId)
      : undefined;
  }

  const workItemId = getActivityWorkItemId(state, event);
  const workItem = workItemId
    ? state.workItems.find((item) => item.id === workItemId)
    : undefined;
  return workItem
    ? state.projects.find((project) => project.id === workItem.projectId)
    : undefined;
}

function workItemForEvent(state: DomainState, event: ActivityEvent): WorkItem | undefined {
  const workItemId = getActivityWorkItemId(state, event);
  return workItemId
    ? state.workItems.find((item) => item.id === workItemId)
    : undefined;
}

export function buildReleaseDashboardModel(
  state: DomainState,
  currentUserId: EntityId,
  today = localToday(),
): ReleaseDashboardModel {
  const activeProjects = state.projects.filter(
    (project) => !project.archivedAt && project.status === "ACTIVE",
  );
  const visibleProjects = state.projects.filter(
    (project) => !project.archivedAt && project.status !== "ARCHIVED",
  );
  const visibleProjectIds = new Set(visibleProjects.map((project) => project.id));
  const activeItems = state.workItems.filter(
    (item) => !item.archivedAt && visibleProjectIds.has(item.projectId),
  );
  const openItems = activeItems.filter((item) => !isWorkItemDone(state, item));
  const overdueItems = openItems.filter((item) => isOverdue(state, item, today));
  const dueSoonBoundary = toIsoDate(parseIsoDate(today) + 7);
  const atRiskProjects = visibleProjects.filter(
    (project) => project.health === "AT_RISK" || project.health === "OFF_TRACK",
  );
  const portfolioProgress = visibleProjects.length
    ? Math.round(
        visibleProjects.reduce(
          (total, project) => total + getProjectProgress(state, project.id),
          0,
        ) / visibleProjects.length,
      )
    : 0;

  const projects = visibleProjects
    .map<ReleaseProjectSummary>((project) => {
      const projectItems = openItems.filter((item) => item.projectId === project.id);
      return {
        project,
        owner: state.users.find((user) => user.id === project.ownerId),
        progress: getProjectProgress(state, project.id),
        openCount: projectItems.length,
        overdueCount: projectItems.filter((item) => isOverdue(state, item, today)).length,
        dueSoonCount: projectItems.filter(
          (item) => item.dueDate && item.dueDate >= today && item.dueDate <= dueSoonBoundary,
        ).length,
      };
    })
    .toSorted((left, right) => {
      const healthWeight: Record<ProjectHealth, number> = {
        OFF_TRACK: 0,
        AT_RISK: 1,
        ON_TRACK: 2,
        PAUSED: 3,
        DONE: 4,
      };
      return (
        healthWeight[left.project.health] - healthWeight[right.project.health] ||
        right.overdueCount - left.overdueCount ||
        left.project.name.localeCompare(right.project.name, "ru")
      );
    });

  const focusCandidates: DashboardFocusItem[] = [];
  for (const workItem of openItems) {
    const project = state.projects.find(
      (candidate) => candidate.id === workItem.projectId,
    );
    const assignee = state.users.find((user) => user.id === workItem.assigneeId);
    const projectContext = project?.name ?? "Проект";
    if (workItem.priority === "URGENT" && !workItem.assigneeId) {
      focusCandidates.push({
        id: `focus-unassigned-${workItem.id}`,
        kind: "UNASSIGNED_URGENT",
        severity: "danger",
        title: workItem.title,
        reason: "Срочная задача без исполнителя",
        context: projectContext,
        actionLabel: "Назначить",
        projectId: workItem.projectId,
        workItemId: workItem.id,
        score: 120,
      });
      continue;
    }
    if (isOverdue(state, workItem, today)) {
      const overdueDays = Math.max(
        1,
        parseIsoDate(today) - parseIsoDate(workItem.dueDate!),
      );
      focusCandidates.push({
        id: `focus-overdue-${workItem.id}`,
        kind: "OVERDUE_WORK_ITEM",
        severity: workItem.priority === "URGENT" ? "danger" : "warning",
        title: workItem.title,
        reason: `Просрочено на ${overdueDays} дн.`,
        context: `${projectContext}${assignee ? ` · ${assignee.displayName}` : ""}`,
        actionLabel: "Открыть",
        projectId: workItem.projectId,
        workItemId: workItem.id,
        score:
          80 +
          (workItem.priority === "URGENT" ? 20 : 0) +
          (workItem.assigneeId === currentUserId ? 8 : 0) +
          Math.min(overdueDays, 10),
      });
      continue;
    }
    if (
      workItem.assigneeId === currentUserId &&
      workItem.dueDate &&
      parseIsoDate(workItem.dueDate) - parseIsoDate(today) <= 2
    ) {
      focusCandidates.push({
        id: `focus-due-${workItem.id}`,
        kind: "DUE_SOON",
        severity: "warning",
        title: workItem.title,
        reason:
          workItem.dueDate === today
            ? "Срок сегодня"
            : `Срок ${formatDate(workItem.dueDate)}`,
        context: projectContext,
        actionLabel: "Открыть",
        projectId: workItem.projectId,
        workItemId: workItem.id,
        score: workItem.priority === "URGENT" ? 78 : 68,
      });
    }
  }
  for (const project of atRiskProjects) {
    focusCandidates.push({
      id: `focus-project-${project.id}`,
      kind: "PROJECT_RISK",
      severity: project.health === "OFF_TRACK" ? "danger" : "warning",
      title: project.name,
      reason: `${HEALTH_LABELS[project.health]} · срок ${formatDate(project.targetDate)}`,
      context: "Риск проекта",
      actionLabel: "Открыть проект",
      projectId: project.id,
      score: project.health === "OFF_TRACK" ? 105 : 75,
    });
  }
  const focus = focusCandidates
    .toSorted(
      (left, right) =>
        right.score - left.score || left.title.localeCompare(right.title, "ru"),
    )
    .slice(0, 3);

  const attention: DashboardAttentionItem[] = [
    ...atRiskProjects.map<DashboardAttentionItem>((project) => ({
      id: `health-${project.id}`,
      kind: "PROJECT_HEALTH",
      severity: project.health === "OFF_TRACK" ? "danger" : "warning",
      title: project.name,
      detail: `${HEALTH_LABELS[project.health]} · срок ${formatDate(project.targetDate)}`,
      projectId: project.id,
      dueDate: project.targetDate,
    })),
    ...overdueItems.map<DashboardAttentionItem>((workItem) => {
      const project = state.projects.find((candidate) => candidate.id === workItem.projectId);
      return {
        id: `overdue-${workItem.id}`,
        kind: "OVERDUE_WORK_ITEM",
        severity: workItem.priority === "URGENT" ? "danger" : "warning",
        title: workItem.title,
        detail: `${project?.key ?? "—"} · просрочено с ${formatDate(workItem.dueDate)}`,
        projectId: workItem.projectId,
        workItemId: workItem.id,
        dueDate: workItem.dueDate,
      };
    }),
    ...openItems
      .filter((item) => item.priority === "URGENT" && !item.assigneeId)
      .map<DashboardAttentionItem>((workItem) => {
        const project = state.projects.find((candidate) => candidate.id === workItem.projectId);
        return {
          id: `unassigned-${workItem.id}`,
          kind: "UNASSIGNED_URGENT",
          severity: "danger",
          title: workItem.title,
          detail: `${project?.key ?? "—"} · срочная задача без исполнителя`,
          projectId: workItem.projectId,
          workItemId: workItem.id,
          dueDate: workItem.dueDate,
        };
      }),
  ]
    .toSorted((left, right) => {
      const severity = { danger: 0, warning: 1 } as const;
      return (
        severity[left.severity] - severity[right.severity] ||
        (left.dueDate ?? "9999-12-31").localeCompare(right.dueDate ?? "9999-12-31")
      );
    })
    .slice(0, 7);

  const recentActivity = state.activityEvents
    .toSorted((left, right) => right.occurredAt.localeCompare(left.occurredAt))
    .slice(0, 6)
    .map<RecentActivityItem>((event) => {
      const workItem = workItemForEvent(state, event);
      const project = projectForEvent(state, event);
      const stage =
        event.entityType === "STAGE"
          ? state.stages.find((candidate) => candidate.id === event.entityId)
          : undefined;
      return {
        event,
        actor: state.users.find((user) => user.id === event.actorId),
        project,
        workItem,
        action: ACTIVITY_LABELS[event.eventType],
        subject: workItem
          ? `${getWorkItemKey(state, workItem)} · ${workItem.title}`
          : stage?.title ?? project?.name ?? "Объект проекта",
        timestampLabel: DATE_TIME_FORMATTER.format(new Date(event.occurredAt)).replace(".", ""),
      };
    });

  return {
    kpis: [
      {
        id: "ACTIVE_PROJECTS",
        label: "Активные проекты",
        value: activeProjects.length,
        detail: `${visibleProjects.length} всего в портфеле`,
        tone: "accent",
      },
      {
        id: "PORTFOLIO_PROGRESS",
        label: "Средний прогресс",
        value: portfolioProgress,
        suffix: "%",
        detail: "по рабочим элементам",
        tone: "success",
      },
      {
        id: "AT_RISK",
        label: "Проекты с риском",
        value: atRiskProjects.length,
        detail: atRiskProjects.length ? "нужен контроль" : "критичных сигналов нет",
        tone: atRiskProjects.length ? "warning" : "success",
      },
      {
        id: "OVERDUE",
        label: "Просроченные задачи",
        value: overdueItems.length,
        detail: `${overdueItems.filter((item) => item.priority === "URGENT").length} срочных`,
        tone: overdueItems.length ? "danger" : "success",
      },
    ],
    projects,
    attention,
    focus,
    recentActivity,
    myOpenCount: openItems.filter((item) => item.assigneeId === currentUserId).length,
    todayLabel: formatDate(today),
  };
}

function timelinePosition(day: number, rangeStart: number, rangeEnd: number): number {
  const span = Math.max(rangeEnd - rangeStart + 1, 1);
  return clamp(((day - rangeStart) / span) * 100, 0, 100);
}

export function buildProjectTimelineModel(
  state: DomainState,
  project: Project,
  currentUserId: EntityId,
  today = localToday(),
): ProjectTimelineModel {
  const stages = state.stages
    .filter((stage) => stage.projectId === project.id)
    .toSorted((left, right) => left.sequence - right.sequence);
  const workItems = state.workItems.filter(
    (item) => item.projectId === project.id && !item.archivedAt,
  );
  const datedValues = [
    project.startDate,
    project.targetDate,
    ...stages.flatMap((stage) => [stage.startDate, stage.endDate]),
    ...workItems.map((item) => item.dueDate),
    today,
  ].filter((value): value is string => Boolean(value));
  const dayValues = datedValues.map(parseIsoDate);
  const rangeStartDay = startOfWeek(Math.min(...dayValues));
  const rangeEndDay = endOfWeek(Math.max(...dayValues));
  const rangeStart = toIsoDate(rangeStartDay);
  const rangeEnd = toIsoDate(rangeEndDay);
  const totalDays = Math.max(rangeEndDay - rangeStartDay + 1, 1);
  const categoryByStatus = statusCategoryById(state);

  const timelineItem = (workItem: WorkItem): TimelineWorkItem => ({
    workItem,
    key: getWorkItemKey(state, workItem),
    dueDate: workItem.dueDate,
    leftPercent: workItem.dueDate
      ? timelinePosition(parseIsoDate(workItem.dueDate), rangeStartDay, rangeEndDay)
      : undefined,
    isOverdue: isOverdue(state, workItem, today),
    isCurrentUser: workItem.assigneeId === currentUserId,
    statusCategory: categoryByStatus.get(workItem.statusId) ?? "TODO",
  });

  const rows = stages.map<ProjectTimelineRow>((stage) => {
    const stageStart = parseIsoDate(stage.startDate);
    const stageEnd = parseIsoDate(stage.endDate);
    const leftPercent = timelinePosition(stageStart, rangeStartDay, rangeEndDay);
    const rawWidth = ((stageEnd - stageStart + 1) / totalDays) * 100;
    return {
      id: stage.id,
      stage,
      title: stage.title,
      periodLabel: `${formatDate(stage.startDate)} — ${formatDate(stage.endDate)}`,
      progress: getStageProgress(state, stage.id),
      leftPercent,
      widthPercent: clamp(rawWidth, 1.5, 100 - leftPercent),
      items: workItems
        .filter((item) => getEffectiveStageId(state, item) === stage.id)
        .map(timelineItem)
        .toSorted((left, right) =>
          (left.dueDate ?? "9999-12-31").localeCompare(right.dueDate ?? "9999-12-31"),
        ),
    };
  });
  const unplannedItems = workItems
    .filter((item) => !getEffectiveStageId(state, item))
    .map(timelineItem)
    .toSorted((left, right) =>
      (left.dueDate ?? "9999-12-31").localeCompare(right.dueDate ?? "9999-12-31"),
    );
  if (unplannedItems.length) {
    rows.push({
      id: "unplanned",
      title: "Без этапа",
      periodLabel: "Требует планирования",
      progress: 0,
      leftPercent: 0,
      widthPercent: 0,
      items: unplannedItems,
    });
  }

  const weeks: TimelineWeek[] = [];
  for (let weekStart = rangeStartDay; weekStart <= rangeEndDay; weekStart += 7) {
    const date = toIsoDate(weekStart);
    weeks.push({
      id: date,
      date,
      label: formatDate(date),
      isCurrent:
        parseIsoDate(today) >= weekStart && parseIsoDate(today) <= weekStart + 6,
    });
  }

  const todayDay = parseIsoDate(today);
  return {
    project,
    rangeStart,
    rangeEnd,
    weeks,
    rows,
    todayPercent:
      todayDay >= rangeStartDay && todayDay <= rangeEndDay
        ? timelinePosition(todayDay, rangeStartDay, rangeEndDay)
        : undefined,
    scheduledCount: workItems.length - unplannedItems.length,
    unscheduledCount: unplannedItems.length,
  };
}

function workloadLevel(utilizationPercent: number): WorkloadLevel {
  if (utilizationPercent < 40) {
    return "AVAILABLE";
  }
  if (utilizationPercent <= 80) {
    return "BALANCED";
  }
  if (utilizationPercent <= 100) {
    return "HIGH";
  }
  return "OVERLOADED";
}

export function buildTeamWorkloadModel(
  state: DomainState,
  project: Project,
  currentUserId: EntityId,
  today = localToday(),
  capacityPerMember = DEFAULT_ITEM_CAPACITY,
): TeamWorkloadModel {
  const capacity = Math.max(1, capacityPerMember);
  const teamUserIds = new Set(
    state.teamMembers
      .filter((membership) => membership.teamId === project.teamId)
      .map((membership) => membership.userId),
  );
  const workingMemberIds = new Set(
    state.workspaceMembers
      .filter(
        (membership) =>
          membership.workspaceId === project.workspaceId && membership.role !== "VIEWER",
      )
      .map((membership) => membership.userId),
  );
  const users = state.users.filter(
    (user) =>
      user.status === "ACTIVE" &&
      teamUserIds.has(user.id) &&
      workingMemberIds.has(user.id),
  );
  const projectItems = state.workItems.filter(
    (item) => item.projectId === project.id && !item.archivedAt,
  );
  const committedOpenItems = projectItems.filter(
    (item) => item.planningBucket === "ACTIVE" && !isWorkItemDone(state, item),
  );

  const members = users
    .map<TeamMemberWorkload>((user) => {
      const items = committedOpenItems.filter((item) => item.assigneeId === user.id);
      const utilizationPercent = Math.round((items.length / capacity) * 100);
      return {
        user,
        isCurrentUser: user.id === currentUserId,
        openCount: items.length,
        completedCount: projectItems.filter(
          (item) => item.assigneeId === user.id && isWorkItemDone(state, item),
        ).length,
        overdueCount: items.filter((item) => isOverdue(state, item, today)).length,
        urgentCount: items.filter((item) => item.priority === "URGENT").length,
        utilizationPercent,
        barPercent: clamp(utilizationPercent, 0, 100),
        level: workloadLevel(utilizationPercent),
        items: items.toSorted((left, right) => {
          const overdueDelta = Number(isOverdue(state, right, today)) - Number(isOverdue(state, left, today));
          return overdueDelta || (left.dueDate ?? "9999-12-31").localeCompare(right.dueDate ?? "9999-12-31");
        }),
      };
    })
    .toSorted((left, right) =>
      right.utilizationPercent - left.utilizationPercent ||
      left.user.displayName.localeCompare(right.user.displayName, "ru"),
    );

  const riskQueue = committedOpenItems
    .filter((item) => isOverdue(state, item, today) || item.priority === "URGENT")
    .toSorted((left, right) => {
      const overdueDelta = Number(isOverdue(state, right, today)) - Number(isOverdue(state, left, today));
      return overdueDelta || (left.dueDate ?? "9999-12-31").localeCompare(right.dueDate ?? "9999-12-31");
    })
    .slice(0, 6)
    .map<WorkloadRiskItem>((workItem) => ({
      workItem,
      key: getWorkItemKey(state, workItem),
      assignee: state.users.find((user) => user.id === workItem.assigneeId),
      isOverdue: isOverdue(state, workItem, today),
    }));

  return {
    project,
    members,
    riskQueue,
    capacityPerMember: capacity,
    totalOpen: committedOpenItems.length,
    availableCapacity: members.reduce(
      (total, member) => total + Math.max(capacity - member.openCount, 0),
      0,
    ),
    overloadedCount: members.filter((member) => member.level === "OVERLOADED").length,
    unassignedCount: committedOpenItems.filter((item) => !item.assigneeId).length,
  };
}

export function getHealthLabel(health: ProjectHealth): string {
  return HEALTH_LABELS[health];
}

export function formatReleaseDate(value?: string): string {
  return formatDate(value);
}
