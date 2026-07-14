import type {
  EntityId,
  WorkItemApprovalRequest,
  WorkItemApprovalResponse,
  WorkItemChecklistItem,
} from "../../domain/types";

export interface ChecklistProgress {
  completed: number;
  percent: number;
  total: number;
}

export type ApprovalActorState =
  | "APPROVED"
  | "CANCELED"
  | "NOT_REQUIRED"
  | "REJECTED"
  | "WAITING";

export function formatAttachmentSize(sizeBytes: number): string {
  if (!Number.isFinite(sizeBytes) || sizeBytes <= 0) return "0 Б";

  const units = ["Б", "КБ", "МБ", "ГБ"] as const;
  const unitIndex = Math.min(
    Math.floor(Math.log(sizeBytes) / Math.log(1024)),
    units.length - 1,
  );
  const value = sizeBytes / 1024 ** unitIndex;
  const digits = value >= 10 || unitIndex === 0 ? 0 : 1;

  return `${value.toLocaleString("ru-RU", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  })} ${units[unitIndex]}`;
}

export function sortChecklistItems(
  items: readonly WorkItemChecklistItem[],
): WorkItemChecklistItem[] {
  return items.toSorted(
    (left, right) =>
      left.position - right.position || left.createdAt.localeCompare(right.createdAt),
  );
}

export function getChecklistProgress(
  items: readonly WorkItemChecklistItem[],
): ChecklistProgress {
  const completed = items.reduce(
    (count, item) => count + (item.completedAt ? 1 : 0),
    0,
  );
  return {
    completed,
    total: items.length,
    percent: items.length === 0 ? 0 : Math.round((completed / items.length) * 100),
  };
}

export function getApprovalActorState(
  request: Pick<WorkItemApprovalRequest, "id" | "status">,
  responses: readonly WorkItemApprovalResponse[],
  approverId: EntityId,
): ApprovalActorState {
  const response = responses.find(
    (candidate) =>
      candidate.approvalRequestId === request.id &&
      candidate.approverId === approverId,
  );
  if (response) return response.decision;
  if (request.status === "PENDING") return "WAITING";
  if (request.status === "CANCELED") return "CANCELED";
  return "NOT_REQUIRED";
}

export function getCurrentApprovalRequest(
  requests: readonly WorkItemApprovalRequest[],
): WorkItemApprovalRequest | undefined {
  return requests
    .filter((request) => request.status === "PENDING")
    .toSorted((left, right) => right.createdAt.localeCompare(left.createdAt))[0];
}

export function moveChecklistItem(
  orderedIds: readonly EntityId[],
  activeId: EntityId,
  overId: EntityId,
): EntityId[] {
  const fromIndex = orderedIds.indexOf(activeId);
  const toIndex = orderedIds.indexOf(overId);
  if (fromIndex < 0 || toIndex < 0 || fromIndex === toIndex) {
    return [...orderedIds];
  }

  const next = [...orderedIds];
  const [moved] = next.splice(fromIndex, 1);
  if (moved) next.splice(toIndex, 0, moved);
  return next;
}
