import { describe, expect, it } from "vitest";

import { createSeedState, SEED_IDS } from "../data/seed";
import { applyDomainCommand, type CommandExecutionContext } from "./commands";
import { DomainError } from "./errors";
import { assertDomainStateIntegrity } from "./invariants";
import type { DomainState } from "./types";

const fixedNow = "2026-07-14T12:00:00.000Z";
const workItemId = "work-item-pm-1";

function seed(): DomainState {
  return createSeedState(new Date("2026-07-14T09:00:00.000Z"));
}

function context(): CommandExecutionContext {
  let counter = 0;
  return {
    now: () => fixedNow,
    createId: (prefix) => `${prefix}-collaboration-test-${++counter}`,
  };
}

function expectDomainCode(action: () => unknown, code: DomainError["code"]): void {
  try {
    action();
    throw new Error("Expected DomainError");
  } catch (error) {
    expect(error).toBeInstanceOf(DomainError);
    expect((error as DomainError).code).toBe(code);
  }
}

describe("release 0.14 collaboration domain", () => {
  it("stores attachment metadata and restricts deletion to uploader or managers", () => {
    const execution = context();
    let state = applyDomainCommand(
      seed(),
      {
        type: "INTERNAL_ADD_WORK_ITEM_ATTACHMENT_METADATA",
        actorId: SEED_IDS.users.daniyar,
        input: {
          id: "attachment-test",
          workItemId,
          fileName: " specification.pdf ",
          contentType: "application/pdf",
          sizeBytes: 1_024,
          sha256: "a".repeat(64),
          storageKey: "attachment-test-key",
        },
      },
      execution,
    );

    expect(state.workItemAttachments).toEqual([
      expect.objectContaining({
        id: "attachment-test",
        uploaderId: SEED_IDS.users.daniyar,
        fileName: "specification.pdf",
        contentType: "application/pdf",
      }),
    ]);
    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "INTERNAL_DELETE_WORK_ITEM_ATTACHMENT_METADATA",
          actorId: SEED_IDS.users.maria,
          attachmentId: "attachment-test",
        }),
      "FORBIDDEN",
    );

    const archivedState = {
      ...state,
      workItems: state.workItems.map((item) =>
        item.id === workItemId ? { ...item, archivedAt: fixedNow } : item,
      ),
    };
    expectDomainCode(
      () =>
        applyDomainCommand(archivedState, {
          type: "INTERNAL_DELETE_WORK_ITEM_ATTACHMENT_METADATA",
          actorId: SEED_IDS.users.alina,
          attachmentId: "attachment-test",
        }),
      "INVALID_INPUT",
    );

    state = applyDomainCommand(
      state,
      {
        type: "INTERNAL_DELETE_WORK_ITEM_ATTACHMENT_METADATA",
        actorId: SEED_IDS.users.alina,
        attachmentId: "attachment-test",
      },
      execution,
    );
    expect(state.workItemAttachments).toEqual([]);
    expect(() => assertDomainStateIntegrity(state)).not.toThrow();
  });

  it("supports checklist CRUD, completion and stable reordering", () => {
    const execution = context();
    let state = applyDomainCommand(
      seed(),
      {
        type: "CREATE_WORK_ITEM_CHECKLIST",
        actorId: SEED_IDS.users.daniyar,
        input: { id: "checklist-test", workItemId, title: " Definition of done " },
      },
      execution,
    );
    for (const [id, text] of [
      ["item-a", "Tests pass"],
      ["item-b", "Review complete"],
      ["item-c", "Notes updated"],
    ]) {
      state = applyDomainCommand(
        state,
        {
          type: "CREATE_WORK_ITEM_CHECKLIST_ITEM",
          actorId: SEED_IDS.users.daniyar,
          input: { id, checklistId: "checklist-test", text },
        },
        execution,
      );
    }
    state = applyDomainCommand(
      state,
      {
        type: "REORDER_WORK_ITEM_CHECKLIST_ITEMS",
        actorId: SEED_IDS.users.daniyar,
        checklistId: "checklist-test",
        orderedItemIds: ["item-c", "item-a", "item-b"],
      },
      execution,
    );
    state = applyDomainCommand(
      state,
      {
        type: "UPDATE_WORK_ITEM_CHECKLIST_ITEM",
        actorId: SEED_IDS.users.maria,
        checklistItemId: "item-a",
        input: { completed: true },
      },
      execution,
    );
    expect(
      state.workItemChecklistItems.find((item) => item.id === "item-a"),
    ).toMatchObject({
      position: 1,
      completedAt: fixedNow,
      completedById: SEED_IDS.users.maria,
    });

    state = applyDomainCommand(
      state,
      {
        type: "DELETE_WORK_ITEM_CHECKLIST_ITEM",
        actorId: SEED_IDS.users.daniyar,
        checklistItemId: "item-a",
      },
      execution,
    );
    expect(
      state.workItemChecklistItems
        .filter((item) => item.checklistId === "checklist-test")
        .sort((left, right) => left.position - right.position)
        .map((item) => [item.id, item.position]),
    ).toEqual([
      ["item-c", 0],
      ["item-b", 1],
    ]);

    state = applyDomainCommand(
      state,
      {
        type: "DELETE_WORK_ITEM_CHECKLIST",
        actorId: SEED_IDS.users.daniyar,
        checklistId: "checklist-test",
      },
      execution,
    );
    expect(state.workItemChecklists).toEqual([]);
    expect(state.workItemChecklistItems).toEqual([]);
    expect(() => assertDomainStateIntegrity(state)).not.toThrow();
  });

  it("resolves ALL approvals only after every approver and stops on first reject", () => {
    const execution = context();
    let state = applyDomainCommand(
      seed(),
      {
        type: "CREATE_WORK_ITEM_APPROVAL",
        actorId: SEED_IDS.users.alina,
        input: {
          id: "approval-all",
          workItemId,
          approverIds: [SEED_IDS.users.daniyar, SEED_IDS.users.olga],
        },
      },
      execution,
    );
    state = applyDomainCommand(
      state,
      {
        type: "RESPOND_WORK_ITEM_APPROVAL",
        actorId: SEED_IDS.users.daniyar,
        approvalRequestId: "approval-all",
        input: { decision: "APPROVED", comment: "Looks good" },
      },
      execution,
    );
    expect(
      state.workItemApprovalRequests.find((request) => request.id === "approval-all")
        ?.status,
    ).toBe("PENDING");
    state = applyDomainCommand(
      state,
      {
        type: "RESPOND_WORK_ITEM_APPROVAL",
        actorId: SEED_IDS.users.olga,
        approvalRequestId: "approval-all",
        input: { decision: "APPROVED" },
      },
      execution,
    );
    expect(
      state.workItemApprovalRequests.find((request) => request.id === "approval-all"),
    ).toMatchObject({ status: "APPROVED", resolvedAt: fixedNow });

    state = applyDomainCommand(
      state,
      {
        type: "CREATE_WORK_ITEM_APPROVAL",
        actorId: SEED_IDS.users.alina,
        input: {
          id: "approval-reject",
          workItemId,
          approverIds: [SEED_IDS.users.daniyar, SEED_IDS.users.maria],
        },
      },
      execution,
    );
    state = applyDomainCommand(
      state,
      {
        type: "RESPOND_WORK_ITEM_APPROVAL",
        actorId: SEED_IDS.users.daniyar,
        approvalRequestId: "approval-reject",
        input: { decision: "REJECTED" },
      },
      execution,
    );
    expect(
      state.workItemApprovalRequests.find(
        (request) => request.id === "approval-reject",
      )?.status,
    ).toBe("REJECTED");
    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "RESPOND_WORK_ITEM_APPROVAL",
          actorId: SEED_IDS.users.maria,
          approvalRequestId: "approval-reject",
          input: { decision: "APPROVED" },
        }),
      "INVALID_INPUT",
    );
    expect(() => assertDomainStateIntegrity(state)).not.toThrow();
  });

  it("allows requester or manager cancellation and rejects self-approval", () => {
    const execution = context();
    expectDomainCode(
      () =>
        applyDomainCommand(seed(), {
          type: "CREATE_WORK_ITEM_APPROVAL",
          actorId: SEED_IDS.users.alina,
          input: {
            workItemId,
            approverIds: [SEED_IDS.users.alina],
          },
        }),
      "INVALID_INPUT",
    );
    let state = applyDomainCommand(
      seed(),
      {
        type: "CREATE_WORK_ITEM_APPROVAL",
        actorId: SEED_IDS.users.daniyar,
        input: {
          id: "approval-cancel",
          workItemId,
          approverIds: [SEED_IDS.users.maria],
        },
      },
      execution,
    );
    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "CREATE_WORK_ITEM_APPROVAL",
          actorId: SEED_IDS.users.alina,
          input: {
            workItemId,
            approverIds: [SEED_IDS.users.maria],
          },
        }),
      "INVALID_INPUT",
    );
    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "CANCEL_WORK_ITEM_APPROVAL",
          actorId: SEED_IDS.users.olga,
          approvalRequestId: "approval-cancel",
        }),
      "FORBIDDEN",
    );
    state = applyDomainCommand(
      state,
      {
        type: "CANCEL_WORK_ITEM_APPROVAL",
        actorId: SEED_IDS.users.alina,
        approvalRequestId: "approval-cancel",
      },
      execution,
    );
    expect(state.workItemApprovalRequests[0]).toMatchObject({
      status: "CANCELED",
      resolvedAt: fixedNow,
    });
    state = applyDomainCommand(
      state,
      {
        type: "CREATE_WORK_ITEM_APPROVAL",
        actorId: SEED_IDS.users.daniyar,
        input: {
          id: "approval-cancel-by-requester",
          workItemId,
          approverIds: [SEED_IDS.users.maria],
        },
      },
      execution,
    );
    state = applyDomainCommand(
      state,
      {
        type: "CANCEL_WORK_ITEM_APPROVAL",
        actorId: SEED_IDS.users.daniyar,
        approvalRequestId: "approval-cancel-by-requester",
      },
      execution,
    );
    expect(state.workItemApprovalRequests.at(-1)?.status).toBe("CANCELED");
  });

  it("links a project decision only to a terminal approval in that project", () => {
    const execution = context();
    let state = applyDomainCommand(
      seed(),
      {
        type: "CREATE_WORK_ITEM_APPROVAL",
        actorId: SEED_IDS.users.alina,
        input: {
          id: "approval-for-decision",
          workItemId,
          approverIds: [SEED_IDS.users.maria],
        },
      },
      execution,
    );
    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "CREATE_PROJECT_DECISION",
          actorId: SEED_IDS.users.alina,
          input: {
            projectId: SEED_IDS.projects.pmSystem,
            title: "Premature decision",
            linkedWorkItemId: workItemId,
            approvalRequestId: "approval-for-decision",
          },
        }),
      "INVALID_INPUT",
    );
    state = applyDomainCommand(
      state,
      {
        type: "RESPOND_WORK_ITEM_APPROVAL",
        actorId: SEED_IDS.users.maria,
        approvalRequestId: "approval-for-decision",
        input: { decision: "APPROVED" },
      },
      execution,
    );
    state = applyDomainCommand(
      state,
      {
        type: "CREATE_PROJECT_DECISION",
        actorId: SEED_IDS.users.alina,
        input: {
          id: "decision-with-approval",
          projectId: SEED_IDS.projects.pmSystem,
          title: "Approved decision",
          linkedWorkItemId: workItemId,
          approvalRequestId: "approval-for-decision",
        },
      },
      execution,
    );
    expect(state.projectDecisions[0]).toMatchObject({
      id: "decision-with-approval",
      linkedWorkItemId: workItemId,
      approvalRequestId: "approval-for-decision",
    });
    expect(() => assertDomainStateIntegrity(state)).not.toThrow();
  });

  it("records append-only project decisions and supersedes each decision once", () => {
    const execution = context();
    expectDomainCode(
      () =>
        applyDomainCommand(seed(), {
          type: "CREATE_PROJECT_DECISION",
          actorId: SEED_IDS.users.daniyar,
          input: {
            projectId: SEED_IDS.projects.pmSystem,
            title: "Member cannot decide",
          },
        }),
      "FORBIDDEN",
    );
    let state = applyDomainCommand(
      seed(),
      {
        type: "CREATE_PROJECT_DECISION",
        actorId: SEED_IDS.users.alina,
        input: {
          id: "decision-original",
          projectId: SEED_IDS.projects.pmSystem,
          title: " Use staged rollout ",
          linkedWorkItemId: workItemId,
        },
      },
      execution,
    );
    state = applyDomainCommand(
      state,
      {
        type: "SUPERSEDE_PROJECT_DECISION",
        actorId: SEED_IDS.users.alina,
        decisionId: "decision-original",
        input: {
          id: "decision-replacement",
          title: "Use a feature flag",
          description: " ",
          linkedWorkItemId: workItemId,
        },
      },
      execution,
    );
    expect(state.projectDecisions).toEqual([
      expect.objectContaining({ id: "decision-original", status: "SUPERSEDED" }),
      expect.objectContaining({
        id: "decision-replacement",
        status: "ACTIVE",
        supersedesDecisionId: "decision-original",
        description: undefined,
      }),
    ]);
    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "SUPERSEDE_PROJECT_DECISION",
          actorId: SEED_IDS.users.alina,
          decisionId: "decision-original",
          input: { title: "A second replacement" },
        }),
      "INVALID_INPUT",
    );
    state = applyDomainCommand(
      state,
      {
        type: "CREATE_PROJECT_DECISION",
        actorId: SEED_IDS.users.alina,
        input: {
          id: "decision-for-moved-task",
          projectId: SEED_IDS.projects.pmSystem,
          title: "Retain the historical task link",
          linkedWorkItemId: "work-item-pm-4",
        },
      },
      execution,
    );
    state = applyDomainCommand(
      state,
      {
        type: "MOVE_WORK_ITEM",
        actorId: SEED_IDS.users.alina,
        workItemId: "work-item-pm-4",
        input: {
          projectId: SEED_IDS.projects.mobile,
          typeId: SEED_IDS.types.task,
          statusId: SEED_IDS.statuses.todo,
        },
      },
      execution,
    );
    expect(
      state.projectDecisions.find(
        (decision) => decision.id === "decision-for-moved-task",
      )?.linkedWorkItemId,
    ).toBe("work-item-pm-4");
    expect(() => assertDomainStateIntegrity(state)).not.toThrow();
  });
});
