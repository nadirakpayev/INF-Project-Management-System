import { describe, expect, it } from "vitest";

import { createSeedState, SEED_IDS } from "../src/data/seed";
import { MAX_SAVED_VIEW_FILTER_VALUE_LENGTH } from "../src/domain/types";
import { MAX_SAVED_VIEW_CONDITIONS } from "../src/domain/types";
import {
  ApiInputError,
  validateCommandRequest,
  validateReplacementBody,
} from "./command-validation";

function request(command: Record<string, unknown>) {
  return {
    requestId: "request-0-12",
    expectedRevision: 1,
    commands: [command],
  };
}

const savedViewInput = {
  id: "saved-view-api",
  workspaceId: SEED_IDS.workspace,
  name: "Мои задачи",
  visibility: "PERSONAL",
  location: { type: "WORKSPACE" },
  query: {
    match: "ALL",
    conditions: [
      { field: "ASSIGNEE", operator: "IS", value: "CURRENT_USER" },
      { field: "STATUS", operator: "IN", value: [SEED_IDS.statuses.todo] },
    ],
  },
  sort: [{ field: "UPDATED_AT", direction: "DESC" }],
};

describe("0.12 command request validation", () => {
  it("accepts the bulk command and all saved-view commands", () => {
    const commands = [
      {
        type: "BULK_UPDATE_WORK_ITEMS",
        actorId: SEED_IDS.users.alina,
        workItemIds: ["work-item-pm-2", "work-item-portal-2"],
        input: { assigneeId: null, priority: "HIGH", stageId: null },
      },
      {
        type: "CREATE_SAVED_VIEW",
        actorId: SEED_IDS.users.alina,
        input: savedViewInput,
      },
      {
        type: "UPDATE_SAVED_VIEW",
        actorId: SEED_IDS.users.alina,
        viewId: savedViewInput.id,
        input: { name: "Обновлённое название" },
      },
      {
        type: "DELETE_SAVED_VIEW",
        actorId: SEED_IDS.users.alina,
        viewId: savedViewInput.id,
      },
      {
        type: "SET_SAVED_VIEW_FAVORITE",
        actorId: SEED_IDS.users.alina,
        viewId: savedViewInput.id,
        favorite: true,
      },
    ];

    for (const command of commands) {
      expect(validateCommandRequest(request(command)).commands).toHaveLength(1);
    }
  });

  it("enforces 1..100 unique work item ids and a non-empty patch", () => {
    const invalidLists = [
      [],
      ["same", "same"],
      Array.from({ length: 101 }, (_, index) => `work-item-${index}`),
    ];
    for (const workItemIds of invalidLists) {
      expect(() =>
        validateCommandRequest(
          request({
            type: "BULK_UPDATE_WORK_ITEMS",
            actorId: SEED_IDS.users.alina,
            workItemIds,
            input: { priority: "HIGH" },
          }),
        ),
      ).toThrow(ApiInputError);
    }
    expect(() =>
      validateCommandRequest(
        request({
          type: "BULK_UPDATE_WORK_ITEMS",
          actorId: SEED_IDS.users.alina,
          workItemIds: ["work-item-pm-2"],
          input: {},
        }),
      ),
    ).toThrow(ApiInputError);
  });

  it("rejects malformed saved-view location, operators, and duplicate sorting", () => {
    const invalidInputs = [
      { ...savedViewInput, location: { type: "PROJECT" } },
      {
        ...savedViewInput,
        query: {
          match: "ALL",
          conditions: [{ field: "STATUS", operator: "IN", value: "status-todo" }],
        },
      },
      {
        ...savedViewInput,
        query: {
          match: "ALL",
          conditions: [{ field: "STATUS", operator: "IS_EMPTY", value: "unexpected" }],
        },
      },
      {
        ...savedViewInput,
        query: {
          match: "ALL",
          conditions: [{ field: "TYPE", operator: "CONTAINS", value: "task" }],
        },
      },
      {
        ...savedViewInput,
        sort: [
          { field: "UPDATED_AT", direction: "DESC" },
          { field: "UPDATED_AT", direction: "ASC" },
        ],
      },
    ];
    for (const input of invalidInputs) {
      expect(() =>
        validateCommandRequest(
          request({
            type: "CREATE_SAVED_VIEW",
            actorId: SEED_IDS.users.alina,
            input,
          }),
        ),
      ).toThrow(ApiInputError);
    }
  });

  it("uses the same 256-character filter-value limit as the client and domain", () => {
    const boundaryInput = {
      ...savedViewInput,
      query: {
        match: "ALL",
        conditions: [
          {
            field: "LABEL",
            operator: "CONTAINS",
            value: "a".repeat(MAX_SAVED_VIEW_FILTER_VALUE_LENGTH),
          },
        ],
      },
    };
    expect(
      validateCommandRequest(
        request({
          type: "CREATE_SAVED_VIEW",
          actorId: SEED_IDS.users.alina,
          input: boundaryInput,
        }),
      ).commands,
    ).toHaveLength(1);

    expect(() =>
      validateCommandRequest(
        request({
          type: "CREATE_SAVED_VIEW",
          actorId: SEED_IDS.users.alina,
          input: {
            ...boundaryInput,
            query: {
              ...boundaryInput.query,
              conditions: [
                {
                  ...boundaryInput.query.conditions[0],
                  value: "a".repeat(MAX_SAVED_VIEW_FILTER_VALUE_LENGTH + 1),
                },
              ],
            },
          },
        }),
      ),
    ).toThrow(ApiInputError);
  });

  it("rejects a structurally valid saved view that exceeds the reliable URL budget", () => {
    expect(() =>
      validateCommandRequest(
        request({
          type: "CREATE_SAVED_VIEW",
          actorId: SEED_IDS.users.alina,
          input: {
            ...savedViewInput,
            query: {
              match: "ALL",
              conditions: Array.from(
                { length: MAX_SAVED_VIEW_CONDITIONS },
                (_, index) => ({
                  field: "LABEL",
                  operator: "CONTAINS",
                  value: `${"я".repeat(250)}-${index}`,
                }),
              ),
            },
          },
        }),
      ),
    ).toThrow(ApiInputError);
  });

  it("requires the new collections in a replacement state", () => {
    const current = createSeedState(new Date("2026-07-14T09:00:00.000Z"));
    expect(validateReplacementBody({ state: current })).toEqual(current);

    const missingViews = structuredClone(current) as unknown as Record<string, unknown>;
    delete missingViews.savedWorkItemViews;
    expect(() => validateReplacementBody({ state: missingViews })).toThrow(
      ApiInputError,
    );

    const legacyVersion = structuredClone(current) as unknown as Record<
      string,
      unknown
    >;
    legacyVersion.schemaVersion = 2;
    expect(() => validateReplacementBody({ state: legacyVersion })).toThrow(
      ApiInputError,
    );
  });
});
