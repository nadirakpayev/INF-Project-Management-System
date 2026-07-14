import { describe, expect, it } from "vitest";

import type {
  PlanningBucket,
  SavedWorkItemViewCondition,
  SavedWorkItemViewQuery,
  SavedWorkItemViewSort,
  WorkItemPriority,
} from "../../domain/types";
import { MAX_SAVED_VIEW_CONDITIONS } from "../../domain/types";
import {
  applyWorkItemQuery,
  CURRENT_USER_FILTER_VALUE,
  getWorkItemQuerySummary,
  hasAddressedWorkItemViewSearch,
  normalizeWorkItemQuery,
  normalizeWorkItemSort,
  parseWorkItemQuery,
  serializeWorkItemQuery,
  UNASSIGNED_FILTER_VALUE,
  validateWorkItemQuery,
  validateWorkItemSort,
  WORK_ITEM_QUERY_SEARCH_PARAM,
} from "./work-item-query";
import type { WorkItemView } from "./view-model";

const CREATED_AT = "2026-07-01T08:00:00.000Z";
const CONTEXT = {
  currentUserId: "user-current",
  today: "2026-07-14",
};

interface ViewOptions {
  assigneeId?: string;
  assigneeName?: string;
  dueDate?: string;
  id: string;
  labels?: string[];
  planningBucket?: PlanningBucket;
  priority?: WorkItemPriority;
  projectId?: string;
  projectKey?: string;
  projectName?: string;
  sequence?: number;
  stageId?: string;
  statusId?: string;
  statusName?: string;
  statusOrder?: number;
  title?: string;
  typeId?: string;
  updatedAt?: string;
}

function makeView(options: ViewOptions): WorkItemView {
  const projectId = options.projectId ?? "project-alpha";
  const projectKey = options.projectKey ?? "ALPHA";
  const statusId = options.statusId ?? "status-todo";
  const typeId = options.typeId ?? "type-task";
  const sequence = options.sequence ?? 1;
  const updatedAt = options.updatedAt ?? CREATED_AT;
  const assignee = options.assigneeId
    ? {
        id: options.assigneeId,
        createdAt: CREATED_AT,
        updatedAt: CREATED_AT,
        displayName: options.assigneeName ?? options.assigneeId,
        email: `${options.assigneeId}@example.test`,
        status: "ACTIVE" as const,
      }
    : undefined;

  return {
    assignee,
    childCount: 0,
    commentCount: 0,
    completedChildCount: 0,
    effectiveStage: options.stageId
      ? {
          id: options.stageId,
          createdAt: CREATED_AT,
          updatedAt: CREATED_AT,
          projectId,
          sequence: 1,
          title: options.stageId,
          startDate: "2026-07-01",
          endDate: "2026-07-31",
        }
      : undefined,
    item: {
      id: options.id,
      createdAt: CREATED_AT,
      updatedAt,
      projectId,
      sequence,
      typeId,
      title: options.title ?? options.id,
      statusId,
      reporterId: "user-reporter",
      assigneeId: options.assigneeId,
      priority: options.priority ?? "MEDIUM",
      planningBucket: options.planningBucket ?? "ACTIVE",
      dueDate: options.dueDate,
      labels: options.labels ?? [],
    },
    key: `${projectKey}-${sequence}`,
    project: {
      id: projectId,
      createdAt: CREATED_AT,
      updatedAt: CREATED_AT,
      workspaceId: "workspace-1",
      teamId: "team-1",
      key: projectKey,
      name: options.projectName ?? projectId,
      ownerId: "user-reporter",
      status: "ACTIVE",
      health: "ON_TRACK",
      typeSchemeId: "type-scheme-1",
      workflowSchemeId: "workflow-scheme-1",
    },
    reporter: {
      id: "user-reporter",
      createdAt: CREATED_AT,
      updatedAt: CREATED_AT,
      displayName: "Reporter",
      email: "reporter@example.test",
      status: "ACTIVE",
    },
    status: {
      id: statusId,
      createdAt: CREATED_AT,
      updatedAt: CREATED_AT,
      workflowId: "workflow-1",
      key: statusId,
      name: options.statusName ?? statusId,
      category: statusId === "status-done" ? "DONE" : "TODO",
      order: options.statusOrder ?? 0,
      color: "#64748b",
    },
    type: {
      id: typeId,
      createdAt: CREATED_AT,
      updatedAt: CREATED_AT,
      key: typeId,
      name: typeId,
      hierarchyLevel: 2,
      canBeStandalone: true,
      allowedParentTypeIds: [],
    },
  };
}

const views = [
  makeView({
    id: "a",
    sequence: 1,
    title: "Альфа",
    typeId: "type-task",
    statusId: "status-todo",
    statusOrder: 0,
    assigneeId: "user-current",
    assigneeName: "Анна",
    priority: "HIGH",
    planningBucket: "ACTIVE",
    labels: ["Backend", "API"],
    dueDate: "2026-07-10",
    stageId: "stage-discovery",
    updatedAt: "2026-07-03T08:00:00.000Z",
  }),
  makeView({
    id: "b",
    sequence: 2,
    title: "Бета",
    typeId: "type-bug",
    statusId: "status-progress",
    statusOrder: 1,
    priority: "LOW",
    planningBucket: "BACKLOG",
    labels: [],
    dueDate: "2026-07-15",
    updatedAt: "2026-07-05T08:00:00.000Z",
  }),
  makeView({
    id: "c",
    sequence: 1,
    title: "Гамма",
    projectId: "project-beta",
    projectKey: "BETA",
    projectName: "Бета-проект",
    typeId: "type-task",
    statusId: "status-done",
    statusOrder: 2,
    assigneeId: "user-other",
    assigneeName: "Яков",
    priority: "URGENT",
    planningBucket: "ACTIVE",
    labels: ["Frontend"],
    stageId: "stage-release",
    updatedAt: "2026-07-04T08:00:00.000Z",
  }),
];

function query(
  match: "ALL" | "ANY",
  conditions: SavedWorkItemViewCondition[],
): SavedWorkItemViewQuery {
  return { match, conditions };
}

function ids(result: WorkItemView[]): string[] {
  return result.map((view) => view.item.id);
}

describe("work item query normalization", () => {
  it("canonicalizes condition and list order and removes duplicates", () => {
    const input = query("ANY", [
      { field: "PROJECT", operator: "IS", value: " project-beta " },
      {
        field: "TYPE",
        operator: "IN",
        value: ["type-task", "type-bug", "type-task"],
      },
      { field: "PROJECT", operator: "IS", value: "project-beta" },
    ]);

    expect(normalizeWorkItemQuery(input)).toEqual({
      match: "ANY",
      conditions: [
        { field: "PROJECT", operator: "IS", value: "project-beta" },
        {
          field: "TYPE",
          operator: "IN",
          value: ["type-bug", "type-task"],
        },
      ],
    });
    expect(normalizeWorkItemQuery({ match: "ANY", conditions: [] })).toEqual({
      match: "ALL",
      conditions: [],
    });
  });

  it("rejects malformed fields, incompatible operators and values", () => {
    expect(
      validateWorkItemQuery({
        match: "ALL",
        conditions: [{ field: "TYPE", operator: "BEFORE", value: "x" }],
      }).valid,
    ).toBe(false);
    expect(
      validateWorkItemQuery({
        match: "ALL",
        conditions: [
          { field: "DUE_DATE", operator: "BEFORE", value: "2026-02-31" },
        ],
      }).valid,
    ).toBe(false);
    expect(
      validateWorkItemQuery({
        match: "ALL",
        conditions: [
          { field: "LABEL", operator: "IS", value: CURRENT_USER_FILTER_VALUE },
        ],
      }).valid,
    ).toBe(false);
    expect(normalizeWorkItemQuery({ surprise: true })).toEqual({
      match: "ALL",
      conditions: [],
    });
  });

  it("normalizes sort deterministically and rejects invalid sort", () => {
    expect(
      normalizeWorkItemSort([
        { field: "PRIORITY", direction: "DESC" },
        { field: "TITLE", direction: "ASC" },
      ]),
    ).toEqual([
      { field: "PRIORITY", direction: "DESC" },
      { field: "TITLE", direction: "ASC" },
    ]);
    expect(
      validateWorkItemSort([
        { field: "PRIORITY", direction: "DESC" },
        { field: "PRIORITY", direction: "ASC" },
      ]).valid,
    ).toBe(false);
    expect(validateWorkItemSort([{ field: "KEY", direction: "ASC" }]).valid).toBe(
      false,
    );
  });
});

describe("applying work item queries", () => {
  it("shows everything for an empty query and preserves source order", () => {
    const result = applyWorkItemQuery(views, query("ALL", []), CONTEXT);
    expect(ids(result)).toEqual(["a", "b", "c"]);
    expect(result).not.toBe(views);
    expect(ids(views)).toEqual(["a", "b", "c"]);
  });

  it("combines conditions with ALL and ANY", () => {
    expect(
      ids(
        applyWorkItemQuery(
          views,
          query("ALL", [
            { field: "TYPE", operator: "IS", value: "type-task" },
            { field: "STATUS", operator: "IS", value: "status-todo" },
          ]),
          CONTEXT,
        ),
      ),
    ).toEqual(["a"]);
    expect(
      ids(
        applyWorkItemQuery(
          views,
          query("ANY", [
            { field: "ASSIGNEE", operator: "IS_EMPTY" },
            { field: "PROJECT", operator: "IS", value: "project-beta" },
          ]),
          CONTEXT,
        ),
      ),
    ).toEqual(["b", "c"]);
  });

  it("resolves current user and unassigned values", () => {
    expect(
      ids(
        applyWorkItemQuery(
          views,
          query("ALL", [
            {
              field: "ASSIGNEE",
              operator: "IS",
              value: CURRENT_USER_FILTER_VALUE,
            },
          ]),
          CONTEXT,
        ),
      ),
    ).toEqual(["a"]);
    expect(
      ids(
        applyWorkItemQuery(
          views,
          query("ALL", [
            {
              field: "ASSIGNEE",
              operator: "IS",
              value: UNASSIGNED_FILTER_VALUE,
            },
          ]),
          CONTEXT,
        ),
      ),
    ).toEqual(["b"]);
    expect(
      ids(
        applyWorkItemQuery(
          views,
          query("ALL", [
            {
              field: "ASSIGNEE",
              operator: "IS_NOT",
              value: UNASSIGNED_FILTER_VALUE,
            },
          ]),
          CONTEXT,
        ),
      ),
    ).toEqual(["a", "c"]);
  });

  it("filters due dates including empty dates", () => {
    expect(
      ids(
        applyWorkItemQuery(
          views,
          query("ALL", [
            { field: "DUE_DATE", operator: "BEFORE", value: "2026-07-14" },
          ]),
          CONTEXT,
        ),
      ),
    ).toEqual(["a"]);
    expect(
      ids(
        applyWorkItemQuery(
          views,
          query("ALL", [
            {
              field: "DUE_DATE",
              operator: "ON_OR_AFTER",
              value: "2026-07-15",
            },
          ]),
          CONTEXT,
        ),
      ),
    ).toEqual(["b"]);
    expect(
      ids(
        applyWorkItemQuery(
          views,
          query("ALL", [{ field: "DUE_DATE", operator: "IS_EMPTY" }]),
          CONTEXT,
        ),
      ),
    ).toEqual(["c"]);
  });

  it("matches labels case-insensitively and effective inherited stages", () => {
    expect(
      ids(
        applyWorkItemQuery(
          views,
          query("ALL", [
            { field: "LABEL", operator: "CONTAINS", value: "END" },
          ]),
          CONTEXT,
        ),
      ),
    ).toEqual(["a", "c"]);
    expect(
      ids(
        applyWorkItemQuery(
          views,
          query("ALL", [
            { field: "PROJECT", operator: "IS", value: "project-beta" },
            { field: "STAGE", operator: "IS", value: "stage-release" },
          ]),
          CONTEXT,
        ),
      ),
    ).toEqual(["c"]);
    expect(
      ids(
        applyWorkItemQuery(
          views,
          query("ALL", [{ field: "STAGE", operator: "IS_EMPTY" }]),
          CONTEXT,
        ),
      ),
    ).toEqual(["b"]);
  });

  it("supports IN and NOT_IN lists", () => {
    expect(
      ids(
        applyWorkItemQuery(
          views,
          query("ALL", [
            {
              field: "PRIORITY",
              operator: "IN",
              value: ["HIGH", "URGENT"],
            },
            {
              field: "STATUS",
              operator: "NOT_IN",
              value: ["status-done"],
            },
          ]),
          CONTEXT,
        ),
      ),
    ).toEqual(["a"]);
  });

  it("sorts deterministically and always keeps missing values last", () => {
    const prioritySort: SavedWorkItemViewSort[] = [
      { field: "PRIORITY", direction: "DESC" },
    ];
    expect(ids(applyWorkItemQuery(views, query("ALL", []), CONTEXT, prioritySort))).toEqual([
      "c",
      "a",
      "b",
    ]);
    expect(
      ids(
        applyWorkItemQuery(views, query("ALL", []), CONTEXT, [
          { field: "DUE_DATE", direction: "DESC" },
        ]),
      ),
    ).toEqual(["b", "a", "c"]);
    expect(
      ids(
        applyWorkItemQuery(views, query("ALL", []), CONTEXT, [
          { field: "TITLE", direction: "ASC" },
        ]),
      ),
    ).toEqual(["a", "b", "c"]);
    expect(ids(views)).toEqual(["a", "b", "c"]);
  });
});

describe("work item query URL format", () => {
  it("detects every URL-owned representation state", () => {
    expect(hasAddressedWorkItemViewSearch("")).toBe(false);
    expect(hasAddressedWorkItemViewSearch("?workItemQuery=%7B%7D")).toBe(true);
    expect(hasAddressedWorkItemViewSearch("?workItemSort=%5B%5D")).toBe(true);
    expect(hasAddressedWorkItemViewSearch("?viewId=saved-view-1")).toBe(true);
  });

  it("round-trips canonical query and sort with stable serialization", () => {
    const input = query("ALL", [
      { field: "TYPE", operator: "IN", value: ["type-task", "type-bug"] },
      { field: "ASSIGNEE", operator: "IS", value: CURRENT_USER_FILTER_VALUE },
    ]);
    const sort: SavedWorkItemViewSort[] = [
      { field: "UPDATED_AT", direction: "DESC" },
      { field: "PRIORITY", direction: "DESC" },
    ];
    const serialized = serializeWorkItemQuery(input, sort);

    expect(parseWorkItemQuery(serialized)).toEqual({
      query: normalizeWorkItemQuery(input),
      sort,
    });
    expect(serializeWorkItemQuery(input, sort).toString()).toBe(
      serializeWorkItemQuery(
        query("ALL", [...input.conditions].reverse()),
        sort,
      ).toString(),
    );
  });

  it("returns an empty query for malformed or invalid payloads", () => {
    const malformed = new URLSearchParams({
      [WORK_ITEM_QUERY_SEARCH_PARAM]: "{not-json",
    });
    expect(parseWorkItemQuery(malformed)).toEqual({
      query: { match: "ALL", conditions: [] },
      sort: [],
    });

    const invalidDate = new URLSearchParams({
      [WORK_ITEM_QUERY_SEARCH_PARAM]: JSON.stringify({
        version: 1,
        match: "ALL",
        conditions: [
          { field: "DUE_DATE", operator: "BEFORE", value: "tomorrow" },
        ],
      }),
    });
    expect(parseWorkItemQuery(invalidDate)).toEqual({
      query: { match: "ALL", conditions: [] },
      sort: [],
    });

    const duplicated = serializeWorkItemQuery(
      query("ALL", [{ field: "TYPE", operator: "IS", value: "type-task" }]),
    );
    duplicated.append(
      WORK_ITEM_QUERY_SEARCH_PARAM,
      duplicated.get(WORK_ITEM_QUERY_SEARCH_PARAM) ?? "",
    );
    expect(parseWorkItemQuery(duplicated)).toEqual({
      query: { match: "ALL", conditions: [] },
      sort: [],
    });
  });

  it("rejects a structurally valid query that cannot fit a reliable request URL", () => {
    const oversized = query(
      "ALL",
      Array.from({ length: MAX_SAVED_VIEW_CONDITIONS }, (_, index) => ({
        field: "LABEL" as const,
        operator: "CONTAINS" as const,
        value: `${"я".repeat(250)}-${index}`,
      })),
    );

    expect(validateWorkItemQuery(oversized).valid).toBe(true);
    expect(() => serializeWorkItemQuery(oversized)).toThrow(/слишком велика/i);

    const params = new URLSearchParams({
      [WORK_ITEM_QUERY_SEARCH_PARAM]: JSON.stringify({
        version: 1,
        ...oversized,
      }),
    });
    expect(parseWorkItemQuery(params)).toEqual({
      query: { match: "ALL", conditions: [] },
      sort: [],
    });
  });
});

describe("work item query summary", () => {
  it("builds a readable summary and resolves domain labels", () => {
    expect(getWorkItemQuerySummary(query("ALL", []))).toBe("Все задачи");
    expect(
      getWorkItemQuerySummary(
        query("ANY", [
          { field: "ASSIGNEE", operator: "IS", value: CURRENT_USER_FILTER_VALUE },
          { field: "PROJECT", operator: "IS", value: "project-beta" },
        ]),
        {
          resolveValue: (field, value) =>
            field === "PROJECT" && value === "project-beta"
              ? "Бета-проект"
              : undefined,
        },
      ),
    ).toBe(
      "Любое условие: Исполнитель равно текущий пользователь; или Проект равно Бета-проект",
    );
  });
});
