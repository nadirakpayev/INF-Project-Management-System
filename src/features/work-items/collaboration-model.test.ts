import { describe, expect, it } from "vitest";

import type {
  WorkItemApprovalRequest,
  WorkItemApprovalResponse,
  WorkItemChecklistItem,
} from "../../domain/types";
import {
  formatAttachmentSize,
  getApprovalActorState,
  getChecklistProgress,
  getCurrentApprovalRequest,
  moveChecklistItem,
  sortChecklistItems,
} from "./collaboration-model";

const NOW = "2026-07-14T09:00:00.000Z";

function checklistItem(
  id: string,
  position: number,
  completed = false,
): WorkItemChecklistItem {
  return {
    id,
    checklistId: "checklist-1",
    text: id,
    position,
    createdAt: NOW,
    updatedAt: NOW,
    ...(completed ? { completedAt: NOW, completedById: "user-1" } : {}),
  };
}

function approvalRequest(
  id: string,
  status: WorkItemApprovalRequest["status"],
  createdAt = NOW,
): WorkItemApprovalRequest {
  return {
    id,
    workItemId: "item-1",
    requesterId: "user-1",
    approverIds: ["user-2"],
    status,
    createdAt,
    updatedAt: createdAt,
  };
}

describe("collaboration model", () => {
  it("форматирует размер вложения без технических байтов", () => {
    expect(formatAttachmentSize(0)).toBe("0 Б");
    expect(formatAttachmentSize(1_536)).toBe("1,5 КБ");
    expect(formatAttachmentSize(5 * 1024 * 1024)).toBe("5,0 МБ");
  });

  it("сортирует пункты, считает прогресс и перемещает id без мутаций", () => {
    const items = [checklistItem("third", 3), checklistItem("first", 1, true)];
    expect(sortChecklistItems(items).map((item) => item.id)).toEqual([
      "first",
      "third",
    ]);
    expect(getChecklistProgress(items)).toEqual({
      completed: 1,
      total: 2,
      percent: 50,
    });

    const original = ["first", "second", "third"];
    expect(moveChecklistItem(original, "first", "third")).toEqual([
      "second",
      "third",
      "first",
    ]);
    expect(original).toEqual(["first", "second", "third"]);
  });

  it("находит актуальный запрос и решение конкретного согласующего", () => {
    const pendingOlder = approvalRequest(
      "pending-old",
      "PENDING",
      "2026-07-13T09:00:00.000Z",
    );
    const pendingNewer = approvalRequest("pending-new", "PENDING");
    const responses: WorkItemApprovalResponse[] = [
      {
        id: "response-1",
        approvalRequestId: pendingNewer.id,
        approverId: "user-2",
        decision: "APPROVED",
        createdAt: NOW,
        updatedAt: NOW,
      },
    ];

    expect(
      getCurrentApprovalRequest([
        pendingOlder,
        approvalRequest("done", "APPROVED"),
        pendingNewer,
      ])?.id,
    ).toBe("pending-new");
    expect(getApprovalActorState(pendingNewer, responses, "user-2")).toBe(
      "APPROVED",
    );
    expect(getApprovalActorState(pendingNewer, responses, "user-3")).toBe(
      "WAITING",
    );
    expect(
      getApprovalActorState(
        approvalRequest("rejected", "REJECTED"),
        [],
        "user-2",
      ),
    ).toBe("NOT_REQUIRED");
    expect(
      getApprovalActorState(
        approvalRequest("canceled", "CANCELED"),
        [],
        "user-2",
      ),
    ).toBe("CANCELED");
  });
});
