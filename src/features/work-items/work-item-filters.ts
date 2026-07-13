import type {
  EntityId,
  PlanningBucket,
  WorkItemPriority,
} from "../../domain/types";

export type FilterPreset = "ALL" | "MINE" | "HIGH" | "OVERDUE";

export interface WorkItemFilters {
  assigneeId: EntityId | "ALL";
  planningBucket: PlanningBucket | "ALL";
  preset: FilterPreset;
  priority: WorkItemPriority | "ALL";
  statusId: EntityId | "ALL";
  typeId: EntityId | "ALL";
}

export const EMPTY_FILTERS: WorkItemFilters = {
  assigneeId: "ALL",
  planningBucket: "ALL",
  preset: "ALL",
  priority: "ALL",
  statusId: "ALL",
  typeId: "ALL",
};
