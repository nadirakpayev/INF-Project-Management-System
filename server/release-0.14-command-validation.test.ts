import { describe, expect, it } from "vitest";

import { ApiInputError, validateCommandRequest } from "./command-validation";

const actorId = "user-alina";

function request(commands: unknown[]) {
  return { requestId: "release-014-validation", expectedRevision: 0, commands };
}

describe("release 0.14 remote command validation", () => {
  it("accepts the public checklist, approval, and decision command contracts", () => {
    const commands = [
      {
        type: "CREATE_WORK_ITEM_CHECKLIST",
        actorId,
        input: { id: "checklist-1", workItemId: "work-item-1", title: "Definition of done" },
      },
      {
        type: "UPDATE_WORK_ITEM_CHECKLIST",
        actorId,
        checklistId: "checklist-1",
        input: { title: "Release checklist" },
      },
      { type: "DELETE_WORK_ITEM_CHECKLIST", actorId, checklistId: "checklist-1" },
      {
        type: "CREATE_WORK_ITEM_CHECKLIST_ITEM",
        actorId,
        input: { id: "item-1", checklistId: "checklist-1", text: "Run smoke tests" },
      },
      {
        type: "UPDATE_WORK_ITEM_CHECKLIST_ITEM",
        actorId,
        checklistItemId: "item-1",
        input: { completed: true, text: "Run PREPROD smoke tests" },
      },
      {
        type: "DELETE_WORK_ITEM_CHECKLIST_ITEM",
        actorId,
        checklistItemId: "item-1",
      },
      {
        type: "REORDER_WORK_ITEM_CHECKLIST_ITEMS",
        actorId,
        checklistId: "checklist-1",
        orderedItemIds: ["item-2", "item-1"],
      },
      {
        type: "CREATE_WORK_ITEM_APPROVAL",
        actorId,
        input: {
          id: "approval-1",
          workItemId: "work-item-1",
          approverIds: ["user-alexey", "user-daniyar"],
        },
      },
      {
        type: "RESPOND_WORK_ITEM_APPROVAL",
        actorId,
        approvalRequestId: "approval-1",
        input: { decision: "APPROVED", comment: "Ready" },
      },
      {
        type: "CANCEL_WORK_ITEM_APPROVAL",
        actorId,
        approvalRequestId: "approval-1",
      },
      {
        type: "CREATE_PROJECT_DECISION",
        actorId,
        input: {
          id: "decision-1",
          projectId: "project-1",
          title: "Pilot scope",
          description: "Keep authentication in backlog.",
          linkedWorkItemId: "work-item-1",
          approvalRequestId: "approval-1",
        },
      },
      {
        type: "SUPERSEDE_PROJECT_DECISION",
        actorId,
        decisionId: "decision-1",
        input: { id: "decision-2", title: "Updated pilot scope" },
      },
    ];

    expect(validateCommandRequest(request(commands)).commands).toEqual(commands);
  });

  it.each([
    "INTERNAL_ADD_WORK_ITEM_ATTACHMENT_METADATA",
    "INTERNAL_DELETE_WORK_ITEM_ATTACHMENT_METADATA",
  ])("rejects the internal attachment command %s", (type) => {
    expect(() =>
      validateCommandRequest(
        request([{ type, actorId, attachmentId: "attachment-1", input: {} }]),
      ),
    ).toThrow(ApiInputError);
  });

  it("rejects duplicate approvers and empty checklist updates", () => {
    expect(() =>
      validateCommandRequest(
        request([
          {
            type: "CREATE_WORK_ITEM_APPROVAL",
            actorId,
            input: {
              workItemId: "work-item-1",
              approverIds: ["user-alexey", "user-alexey"],
            },
          },
        ]),
      ),
    ).toThrow(ApiInputError);

    expect(() =>
      validateCommandRequest(
        request([
          {
            type: "UPDATE_WORK_ITEM_CHECKLIST_ITEM",
            actorId,
            checklistItemId: "item-1",
            input: {},
          },
        ]),
      ),
    ).toThrow(ApiInputError);
  });
});
