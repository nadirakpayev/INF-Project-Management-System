import { describe, expect, it } from "vitest";

import type {
  ProjectDecision,
  WorkItem,
  WorkItemApprovalRequest,
} from "../../domain/types";
import {
  getCompatibleDecisionApprovals,
  getSupersedingDecision,
  groupProjectDecisions,
} from "./project-decision-model";

const NOW = "2026-07-14T09:00:00.000Z";

function decision(
  id: string,
  projectId: string,
  status: ProjectDecision["status"],
  supersedesDecisionId?: string,
): ProjectDecision {
  return {
    id,
    projectId,
    title: id,
    status,
    decidedById: "user-1",
    decidedAt: NOW,
    createdAt: NOW,
    updatedAt: NOW,
    supersedesDecisionId,
  };
}

describe("project decision model", () => {
  it("делит журнал на актуальные и заменённые решения в рамках проекта", () => {
    const oldDecision = decision("old", "project-1", "SUPERSEDED");
    const replacement = decision("new", "project-1", "ACTIVE", oldDecision.id);
    const external = decision("external", "project-2", "ACTIVE");

    expect(groupProjectDecisions([oldDecision, replacement, external], "project-1"))
      .toEqual({ active: [replacement], superseded: [oldDecision] });
    expect(
      getSupersedingDecision([oldDecision, replacement, external], oldDecision.id),
    ).toBe(replacement);
  });

  it("предлагает только завершённые согласования выбранной задачи и проекта", () => {
    const workItems = [
      { id: "item-1", projectId: "project-1" },
      { id: "item-2", projectId: "project-1" },
      { id: "external", projectId: "project-2" },
    ] as WorkItem[];
    const request = (
      id: string,
      workItemId: string,
      status: WorkItemApprovalRequest["status"],
    ) => ({ id, workItemId, status }) as WorkItemApprovalRequest;
    const requests = [
      request("matching", "item-1", "APPROVED"),
      request("other-item", "item-2", "REJECTED"),
      request("pending", "item-1", "PENDING"),
      request("external", "external", "APPROVED"),
    ];

    expect(
      getCompatibleDecisionApprovals(
        requests,
        workItems,
        "project-1",
        "item-1",
      ).map((approval) => approval.id),
    ).toEqual(["matching"]);
  });
});
