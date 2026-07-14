import type {
  EntityId,
  ProjectDecision,
  WorkItem,
  WorkItemApprovalRequest,
} from "../../domain/types";

export interface ProjectDecisionGroups {
  active: ProjectDecision[];
  superseded: ProjectDecision[];
}

const DECISION_DATE_FORMATTER = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export function groupProjectDecisions(
  decisions: readonly ProjectDecision[],
  projectId: EntityId,
): ProjectDecisionGroups {
  const scoped = decisions.filter((decision) => decision.projectId === projectId);
  const newestFirst = (left: ProjectDecision, right: ProjectDecision) =>
    right.decidedAt.localeCompare(left.decidedAt) || right.id.localeCompare(left.id);

  return {
    active: scoped
      .filter((decision) => decision.status === "ACTIVE")
      .toSorted(newestFirst),
    superseded: scoped
      .filter((decision) => decision.status === "SUPERSEDED")
      .toSorted(newestFirst),
  };
}

export function getSupersedingDecision(
  decisions: readonly ProjectDecision[],
  decisionId: EntityId,
): ProjectDecision | undefined {
  return decisions.find(
    (decision) => decision.supersedesDecisionId === decisionId,
  );
}

export function getCompatibleDecisionApprovals(
  requests: readonly WorkItemApprovalRequest[],
  workItems: readonly WorkItem[],
  projectId: EntityId,
  linkedWorkItemId?: EntityId,
): WorkItemApprovalRequest[] {
  const projectWorkItemIds = new Set(
    workItems
      .filter((item) => item.projectId === projectId && !item.archivedAt)
      .map((item) => item.id),
  );
  return requests.filter(
    (request) =>
      (request.status === "APPROVED" || request.status === "REJECTED") &&
      projectWorkItemIds.has(request.workItemId) &&
      (!linkedWorkItemId || request.workItemId === linkedWorkItemId),
  );
}

export function formatDecisionDate(value: string): string {
  return DECISION_DATE_FORMATTER.format(new Date(value));
}
