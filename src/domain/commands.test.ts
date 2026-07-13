import { describe, expect, it } from "vitest";
import { createSeedState, SEED_IDS } from "../data/seed";
import { applyDomainCommand, type CommandExecutionContext } from "./commands";
import { DomainError } from "./errors";
import { assertDomainStateIntegrity } from "./invariants";
import {
  getEffectiveStageId,
  getProjectProgress,
  getWorkItemKey,
  getWorkItemOrThrow,
} from "./selectors";
import { getAvailableTransitionsForItem } from "./workflow";

const fixedNow = "2026-07-11T12:00:00.000Z";

function context(): CommandExecutionContext {
  let counter = 0;
  return {
    now: () => fixedNow,
    createId: (prefix) => `${prefix}-test-${++counter}`,
  };
}

function seed() {
  return createSeedState(new Date("2026-07-11T09:00:00.000Z"));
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

describe("project and stage commands", () => {
  it("создает проект, этап и мягко архивирует проект", () => {
    const ctx = context();
    let state = seed();
    state = applyDomainCommand(
      state,
      {
        type: "CREATE_PROJECT",
        actorId: SEED_IDS.users.alina,
        input: {
          id: "project-new",
          workspaceId: SEED_IDS.workspace,
          teamId: SEED_IDS.team,
          key: " новый ",
          name: "Новый проект",
          ownerId: SEED_IDS.users.alina,
          startDate: "2026-07-01",
          targetDate: "2026-08-31",
        },
      },
      ctx,
    );
    expect(state.projects.find((project) => project.id === "project-new")?.key).toBe(
      "NOVYY",
    );

    state = applyDomainCommand(
      state,
      {
        type: "CREATE_STAGE",
        actorId: SEED_IDS.users.alina,
        input: {
          id: "stage-new",
          projectId: "project-new",
          title: "Первый этап",
          startDate: "2026-07-01",
          endDate: "2026-07-31",
        },
      },
      ctx,
    );
    expect(state.stages.find((stage) => stage.id === "stage-new")?.sequence).toBe(1);

    state = applyDomainCommand(
      state,
      {
        type: "ARCHIVE_PROJECT",
        actorId: SEED_IDS.users.alina,
        projectId: "project-new",
      },
      ctx,
    );
    expect(state.projects.find((project) => project.id === "project-new")?.status).toBe(
      "ARCHIVED",
    );
  });

  it("не разрешает Member управлять проектами и этапами", () => {
    const state = seed();
    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "ARCHIVE_PROJECT",
          actorId: SEED_IDS.users.daniyar,
          projectId: SEED_IDS.projects.pmSystem,
        }),
      "FORBIDDEN",
    );
  });

  it("не удаляет этап, который используется иерархией", () => {
    const state = seed();
    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "DELETE_STAGE",
          actorId: SEED_IDS.users.alina,
          stageId: "stage-pm-r0",
        }),
      "ENTITY_IN_USE",
    );
  });

  it("делает архивный проект и всю его работу read-only", () => {
    const archived = applyDomainCommand(
      seed(),
      {
        type: "ARCHIVE_PROJECT",
        actorId: SEED_IDS.users.alina,
        projectId: SEED_IDS.projects.pmSystem,
      },
      context(),
    );

    expectDomainCode(
      () =>
        applyDomainCommand(archived, {
          type: "UPDATE_WORK_ITEM",
          actorId: SEED_IDS.users.alina,
          workItemId: "work-item-pm-2",
          input: { title: "Изменение после архива" },
        }),
      "INVALID_INPUT",
    );
    expectDomainCode(
      () =>
        applyDomainCommand(archived, {
          type: "ADD_COMMENT",
          actorId: SEED_IDS.users.alina,
          workItemId: "work-item-pm-2",
          body: "Комментарий после архива",
        }),
      "INVALID_INPUT",
    );
    expectDomainCode(
      () =>
        applyDomainCommand(archived, {
          type: "CREATE_STAGE",
          actorId: SEED_IDS.users.alina,
          input: {
            projectId: SEED_IDS.projects.pmSystem,
            title: "Этап после архива",
            startDate: "2026-07-12",
            endDate: "2026-07-13",
          },
        }),
      "INVALID_INPUT",
    );
  });
});

describe("work item hierarchy and stage inheritance", () => {
  it("создает Task под Epic и вычисляет унаследованный этап", () => {
    const state = applyDomainCommand(
      seed(),
      {
        type: "CREATE_WORK_ITEM",
        actorId: SEED_IDS.users.daniyar,
        input: {
          id: "work-item-pm-new",
          projectId: SEED_IDS.projects.pmSystem,
          title: "Новая дочерняя задача",
          parentId: "work-item-pm-1",
          planningBucket: "ACTIVE",
        },
      },
      context(),
    );
    const item = getWorkItemOrThrow(state, "work-item-pm-new");
    expect(item.directStageId).toBeUndefined();
    expect(getEffectiveStageId(state, item)).toBe("stage-pm-r0");
    expect(getWorkItemKey(state, item)).toBe("PM-7");
  });

  it("блокирует standalone Subtask и Task под Task", () => {
    const state = seed();
    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "CREATE_WORK_ITEM",
          actorId: SEED_IDS.users.daniyar,
          input: {
            projectId: SEED_IDS.projects.pmSystem,
            title: "Standalone подзадача",
            typeId: SEED_IDS.types.subtask,
          },
        }),
      "INVALID_PARENT",
    );
    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "CREATE_WORK_ITEM",
          actorId: SEED_IDS.users.daniyar,
          input: {
            projectId: SEED_IDS.projects.pmSystem,
            title: "Task под Task",
            typeId: SEED_IDS.types.task,
            parentId: "work-item-pm-2",
          },
        }),
      "INVALID_PARENT",
    );
  });

  it("блокирует cross-project parent и прямой этап у child", () => {
    const state = seed();
    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "UPDATE_WORK_ITEM",
          actorId: SEED_IDS.users.daniyar,
          workItemId: "work-item-pm-6",
          input: { parentId: "work-item-portal-1" },
        }),
      "INVALID_PARENT",
    );
    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "UPDATE_WORK_ITEM",
          actorId: SEED_IDS.users.daniyar,
          workItemId: "work-item-pm-2",
          input: { directStageId: "stage-pm-context" },
        }),
      "STAGE_READ_ONLY",
    );
  });

  it("не переиспользует sequence после архивации", () => {
    const ctx = context();
    let state = applyDomainCommand(
      seed(),
      {
        type: "ARCHIVE_WORK_ITEM",
        actorId: SEED_IDS.users.alina,
        workItemId: "work-item-pm-6",
      },
      ctx,
    );
    state = applyDomainCommand(
      state,
      {
        type: "CREATE_WORK_ITEM",
        actorId: SEED_IDS.users.alina,
        input: {
          id: "work-item-pm-after-archive",
          projectId: SEED_IDS.projects.pmSystem,
          title: "После архивации",
        },
      },
      ctx,
    );
    expect(getWorkItemKey(state, "work-item-pm-after-archive")).toBe("PM-7");
  });

  it("материализует high-watermark для legacy-проекта при создании задачи", () => {
    const before = seed();
    expect(
      before.projects.find(
        (project) => project.id === SEED_IDS.projects.pmSystem,
      )?.nextWorkItemSequence,
    ).toBeUndefined();

    const after = applyDomainCommand(
      before,
      {
        type: "CREATE_WORK_ITEM",
        actorId: SEED_IDS.users.alina,
        input: {
          id: "work-item-pm-legacy-next",
          projectId: SEED_IDS.projects.pmSystem,
          title: "Первая задача после миграции legacy-данных",
        },
      },
      context(),
    );

    expect(getWorkItemKey(after, "work-item-pm-legacy-next")).toBe("PM-7");
    expect(
      after.projects.find(
        (project) => project.id === SEED_IDS.projects.pmSystem,
      )?.nextWorkItemSequence,
    ).toBe(8);
  });

  it("атомарно переносит задачу вместе с дочерней иерархией", () => {
    const before = seed();
    const after = applyDomainCommand(
      before,
      {
        type: "MOVE_WORK_ITEM",
        actorId: SEED_IDS.users.alina,
        workItemId: "work-item-pm-1",
        input: {
          projectId: SEED_IDS.projects.portal,
          typeId: SEED_IDS.types.epic,
          statusId: SEED_IDS.statuses.inProgress,
          directStageId: "stage-portal-mvp",
        },
      },
      context(),
    );

    const movedIds = [
      "work-item-pm-1",
      "work-item-pm-2",
      "work-item-pm-3",
      "work-item-pm-4",
    ];
    expect(
      movedIds.map((id) => getWorkItemOrThrow(after, id).projectId),
    ).toEqual(movedIds.map(() => SEED_IDS.projects.portal));
    expect(
      movedIds.map((id) => getWorkItemOrThrow(after, id).sequence),
    ).toEqual([4, 5, 6, 7]);
    expect(getWorkItemOrThrow(after, "work-item-pm-2").parentId).toBe(
      "work-item-pm-1",
    );
    expect(getWorkItemOrThrow(after, "work-item-pm-4").parentId).toBe(
      "work-item-pm-3",
    );
    expect(getEffectiveStageId(after, "work-item-pm-4")).toBe(
      "stage-portal-mvp",
    );
    expect(after.comments.find((comment) => comment.id === "comment-pm-2")?.workItemId).toBe(
      "work-item-pm-2",
    );
    expect(after.worklogs.filter((worklog) => worklog.workItemId === "work-item-pm-2")).toHaveLength(2);
    expect(after.activityEvents.at(-1)?.eventType).toBe("WORK_ITEM_MOVED");
    expect(after.activityEvents.at(-1)?.metadata?.movedDescendantCount).toBe(3);
  });

  it("переносит подзадачу как самостоятельную задачу и защищает исходный проект", () => {
    const before = seed();
    const moved = applyDomainCommand(
      before,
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
      context(),
    );
    const item = getWorkItemOrThrow(moved, "work-item-pm-4");
    expect(item.projectId).toBe(SEED_IDS.projects.mobile);
    expect(item.typeId).toBe(SEED_IDS.types.task);
    expect(item.parentId).toBeUndefined();
    expect(getWorkItemKey(moved, item)).toBe("MOBILE-3");

    expectDomainCode(
      () =>
        applyDomainCommand(before, {
          type: "MOVE_WORK_ITEM",
          actorId: SEED_IDS.users.alina,
          workItemId: "work-item-pm-4",
          input: {
            projectId: SEED_IDS.projects.pmSystem,
            typeId: SEED_IDS.types.task,
            statusId: SEED_IDS.statuses.todo,
          },
        }),
      "INVALID_INPUT",
    );
  });

  it("не переоткрывает завершённого потомка без безопасного статуса в целевом workflow", () => {
    const before = seed();
    const workflowId = "workflow-without-done";
    const workflowSchemeId = "workflow-scheme-without-done";
    const targetProjectId = "project-without-done";
    const targetStageId = "stage-without-done";
    const targetTodoId = "status-without-done-todo";
    const targetProgressId = "status-without-done-progress";
    const baseWorkflow = before.workflows[0]!;
    const baseScheme = before.workflowSchemes[0]!;
    const baseProject = before.projects.find(
      (project) => project.id === SEED_IDS.projects.portal,
    )!;
    const baseStage = before.stages.find(
      (stage) => stage.projectId === SEED_IDS.projects.portal,
    )!;
    const todo = before.workflowStatuses.find(
      (status) => status.id === SEED_IDS.statuses.todo,
    )!;
    const inProgress = before.workflowStatuses.find(
      (status) => status.id === SEED_IDS.statuses.inProgress,
    )!;
    before.workflowStatuses.push(
      { ...todo, id: targetTodoId, workflowId },
      { ...inProgress, id: targetProgressId, workflowId },
    );
    before.workflows.push({
      ...baseWorkflow,
      id: workflowId,
      name: "Workflow без завершения",
      statusIds: [targetTodoId, targetProgressId],
      transitionIds: [],
    });
    before.workflowSchemes.push({
      ...baseScheme,
      id: workflowSchemeId,
      name: "Схема без завершения",
      typeToWorkflowMap: Object.fromEntries(
        before.workItemTypes.map((type) => [type.id, workflowId]),
      ),
    });
    before.projects.push({
      ...baseProject,
      id: targetProjectId,
      key: "NODONE",
      name: "Проект без статуса Готово",
      workflowSchemeId,
    });
    before.stages.push({
      ...baseStage,
      id: targetStageId,
      projectId: targetProjectId,
    });
    before.workItems = before.workItems.map((item) =>
      item.id === "work-item-pm-4"
        ? {
            ...item,
            statusId: SEED_IDS.statuses.done,
            completedAt: "2026-07-12T12:00:00.000Z",
          }
        : item,
    );
    assertDomainStateIntegrity(before);

    expectDomainCode(
      () =>
        applyDomainCommand(before, {
          type: "MOVE_WORK_ITEM",
          actorId: SEED_IDS.users.alina,
          workItemId: "work-item-pm-1",
          input: {
            projectId: targetProjectId,
            typeId: SEED_IDS.types.epic,
            statusId: targetProgressId,
            directStageId: targetStageId,
          },
        }),
      "INVALID_INPUT",
    );
  });

  it("не переиспользует ключи после переноса всех задач и сохраняет ключ проекта неизменяемым", () => {
    const ctx = context();
    let state = applyDomainCommand(
      seed(),
      {
        type: "MOVE_WORK_ITEM",
        actorId: SEED_IDS.users.alina,
        workItemId: "work-item-pm-1",
        input: {
          projectId: SEED_IDS.projects.portal,
          typeId: SEED_IDS.types.epic,
          statusId: SEED_IDS.statuses.inProgress,
          directStageId: "stage-portal-mvp",
        },
      },
      ctx,
    );
    state = applyDomainCommand(
      state,
      {
        type: "MOVE_WORK_ITEM",
        actorId: SEED_IDS.users.alina,
        workItemId: "work-item-pm-5",
        input: {
          projectId: SEED_IDS.projects.portal,
          typeId: SEED_IDS.types.epic,
          statusId: SEED_IDS.statuses.todo,
          directStageId: "stage-portal-mvp",
        },
      },
      ctx,
    );

    expect(
      state.workItems.filter(
        (item) => item.projectId === SEED_IDS.projects.pmSystem,
      ),
    ).toHaveLength(0);
    expect(
      state.projects.find(
        (project) => project.id === SEED_IDS.projects.pmSystem,
      )?.nextWorkItemSequence,
    ).toBe(7);

    const afterCreate = applyDomainCommand(
      state,
      {
        type: "CREATE_WORK_ITEM",
        actorId: SEED_IDS.users.alina,
        input: {
          id: "work-item-pm-after-move-all",
          projectId: SEED_IDS.projects.pmSystem,
          title: "Задача после переноса всего проекта",
        },
      },
      ctx,
    );
    expect(getWorkItemKey(afterCreate, "work-item-pm-after-move-all")).toBe(
      "PM-7",
    );

    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "UPDATE_PROJECT",
          actorId: SEED_IDS.users.alina,
          projectId: SEED_IDS.projects.pmSystem,
          input: { key: "PMNEW" },
        }),
      "INVALID_INPUT",
    );
  });

  it("отклоняет повреждённый high-watermark проекта", () => {
    const corrupted = seed();
    corrupted.projects = corrupted.projects.map((project) =>
      project.id === SEED_IDS.projects.pmSystem
        ? { ...project, nextWorkItemSequence: 6 }
        : project,
    );

    expectDomainCode(
      () => assertDomainStateIntegrity(corrupted),
      "CORRUPTED_STATE",
    );
  });
});

describe("workflow, planning bucket and activity", () => {
  it("показывает только доступные переходы", () => {
    const state = seed();
    const transitionIds = getAvailableTransitionsForItem(
      state,
      "work-item-pm-3",
      SEED_IDS.users.daniyar,
    ).map((transition) => transition.id);
    expect(transitionIds).toEqual(
      expect.arrayContaining([
        SEED_IDS.transitions.returnToQueue,
        SEED_IDS.transitions.sendToReview,
        SEED_IDS.transitions.complete,
      ]),
    );
    expect(transitionIds).not.toContain(SEED_IDS.transitions.start);
  });

  it("завершает и переоткрывает работу с completedAt и прогрессом", () => {
    const ctx = context();
    const before = seed();
    const progressBefore = getProjectProgress(before, SEED_IDS.projects.pmSystem);
    const completed = applyDomainCommand(
      before,
      {
        type: "TRANSITION_WORK_ITEM",
        actorId: SEED_IDS.users.daniyar,
        workItemId: "work-item-pm-3",
        transitionId: SEED_IDS.transitions.complete,
      },
      ctx,
    );
    expect(getWorkItemOrThrow(completed, "work-item-pm-3").completedAt).toBe(fixedNow);
    expect(getProjectProgress(completed, SEED_IDS.projects.pmSystem)).toBeGreaterThan(
      progressBefore,
    );

    const reopened = applyDomainCommand(
      completed,
      {
        type: "TRANSITION_WORK_ITEM",
        actorId: SEED_IDS.users.daniyar,
        workItemId: "work-item-pm-3",
        transitionId: SEED_IDS.transitions.reopen,
      },
      ctx,
    );
    expect(getWorkItemOrThrow(reopened, "work-item-pm-3").completedAt).toBeUndefined();
  });

  it("меняет planningBucket, не меняя workflow status", () => {
    const before = seed();
    const current = getWorkItemOrThrow(before, "work-item-pm-6");
    const after = applyDomainCommand(
      before,
      {
        type: "SET_PLANNING_BUCKET",
        actorId: SEED_IDS.users.alina,
        workItemId: current.id,
        planningBucket: "ACTIVE",
      },
      context(),
    );
    const updated = getWorkItemOrThrow(after, current.id);
    expect(updated.planningBucket).toBe("ACTIVE");
    expect(updated.statusId).toBe(current.statusId);
    expect(after.activityEvents.at(-1)?.eventType).toBe(
      "WORK_ITEM_PLANNING_BUCKET_CHANGED",
    );
  });

  it("добавляет комментарий и activity, но запрещает это Viewer", () => {
    const state = seed();
    const withComment = applyDomainCommand(
      state,
      {
        type: "ADD_COMMENT",
        actorId: SEED_IDS.users.maria,
        workItemId: "work-item-pm-2",
        body: "  Проверка завершена.  ",
        commentId: "comment-test",
      },
      context(),
    );
    expect(withComment.comments.at(-1)?.body).toBe("Проверка завершена.");
    expect(withComment.activityEvents.at(-1)?.metadata?.commentId).toBe("comment-test");

    expectDomainCode(
      () =>
        applyDomainCommand(state, {
          type: "ADD_COMMENT",
          actorId: SEED_IDS.users.olga,
          workItemId: "work-item-pm-2",
          body: "Комментарий наблюдателя",
        }),
      "FORBIDDEN",
    );
  });

  it("создаёт ответ с семантическим упоминанием пользователя", () => {
    const base = seed();
    const ctx = context();
    const maria = base.users.find((user) => user.id === SEED_IDS.users.maria)!;
    const root = applyDomainCommand(
      base,
      {
        type: "ADD_COMMENT",
        actorId: SEED_IDS.users.daniyar,
        workItemId: "work-item-pm-2",
        body: "Нужна проверка требований.",
        commentId: "comment-thread-root",
      },
      ctx,
    );
    const token = `@${maria.displayName}`;
    const body = `Спасибо, ${token}`;
    const reply = applyDomainCommand(
      root,
      {
        type: "ADD_COMMENT",
        actorId: SEED_IDS.users.daniyar,
        workItemId: "work-item-pm-2",
        body,
        commentId: "comment-thread-reply",
        parentCommentId: "comment-thread-root",
        mentions: [
          {
            userId: maria.id,
            start: body.indexOf(token),
            end: body.indexOf(token) + token.length,
          },
        ],
      },
      ctx,
    );

    expect(reply.comments.at(-1)).toMatchObject({
      id: "comment-thread-reply",
      parentCommentId: "comment-thread-root",
      mentions: [{ userId: maria.id }],
    });
    expect(reply.activityEvents.at(-1)?.metadata?.parentCommentId).toBe(
      "comment-thread-root",
    );

    expectDomainCode(
      () =>
        applyDomainCommand(root, {
          type: "ADD_COMMENT",
          actorId: SEED_IDS.users.daniyar,
          workItemId: "work-item-pm-3",
          body: "Ответ не к этой задаче",
          parentCommentId: "comment-thread-root",
        }),
      "INVALID_INPUT",
    );
  });
});

describe("watchers and notifications", () => {
  it("принимает существующую schema v2 без новых optional-полей", () => {
    const state = seed();
    expect(state.notifications).toBeUndefined();
    expect(state.workItems.every((item) => item.watcherIds === undefined)).toBe(true);
    expect(() => assertDomainStateIntegrity(state)).not.toThrow();
  });

  it("разрешает Viewer подписаться только от собственного имени", () => {
    const watched = applyDomainCommand(
      seed(),
      {
        type: "WATCH_WORK_ITEM",
        actorId: SEED_IDS.users.olga,
        workItemId: "work-item-pm-2",
      },
      context(),
    );
    expect(getWorkItemOrThrow(watched, "work-item-pm-2").watcherIds).toEqual([
      SEED_IDS.users.olga,
    ]);

    const idempotent = applyDomainCommand(
      watched,
      {
        type: "WATCH_WORK_ITEM",
        actorId: SEED_IDS.users.olga,
        workItemId: "work-item-pm-2",
      },
      context(),
    );
    expect(idempotent).toBe(watched);

    const unwatched = applyDomainCommand(
      watched,
      {
        type: "UNWATCH_WORK_ITEM",
        actorId: SEED_IDS.users.olga,
        workItemId: "work-item-pm-2",
      },
      context(),
    );
    expect(getWorkItemOrThrow(unwatched, "work-item-pm-2").watcherIds).toBeUndefined();

    const inactive = seed();
    inactive.users = inactive.users.map((user) =>
      user.id === SEED_IDS.users.olga
        ? { ...user, status: "INACTIVE" as const }
        : user,
    );
    expectDomainCode(
      () =>
        applyDomainCommand(inactive, {
          type: "WATCH_WORK_ITEM",
          actorId: SEED_IDS.users.olga,
          workItemId: "work-item-pm-2",
        }),
      "FORBIDDEN",
    );
  });

  it("создаёт не больше одного comment notification на получателя с приоритетом mention", () => {
    const base = seed();
    base.workItems = base.workItems.map((item) =>
      item.id === "work-item-pm-2"
        ? {
            ...item,
            watcherIds: [
              SEED_IDS.users.alina,
              SEED_IDS.users.alexey,
              SEED_IDS.users.daniyar,
              SEED_IDS.users.maria,
            ],
          }
        : item,
    );
    const daniyar = base.users.find((user) => user.id === SEED_IDS.users.daniyar)!;
    const alexey = base.users.find((user) => user.id === SEED_IDS.users.alexey)!;
    const daniyarToken = `@${daniyar.displayName}`;
    const alexeyToken = `@${alexey.displayName}`;
    const body = `${daniyarToken}, проверьте вместе с ${alexeyToken}`;

    const next = applyDomainCommand(
      base,
      {
        type: "ADD_COMMENT",
        actorId: SEED_IDS.users.alina,
        workItemId: "work-item-pm-2",
        body,
        commentId: "comment-notification-priority",
        parentCommentId: "comment-pm-2",
        mentions: [
          {
            userId: daniyar.id,
            start: body.indexOf(daniyarToken),
            end: body.indexOf(daniyarToken) + daniyarToken.length,
          },
          {
            userId: alexey.id,
            start: body.indexOf(alexeyToken),
            end: body.indexOf(alexeyToken) + alexeyToken.length,
          },
        ],
      },
      context(),
    );

    expect(next.notifications).toHaveLength(3);
    expect(next.notifications).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          userId: SEED_IDS.users.daniyar,
          kind: "MENTION",
          sourceCommentId: "comment-notification-priority",
        }),
        expect.objectContaining({
          userId: SEED_IDS.users.alexey,
          kind: "MENTION",
        }),
        expect.objectContaining({
          userId: SEED_IDS.users.maria,
          kind: "WATCHED_COMMENT",
        }),
      ]),
    );
    expect(
      next.notifications?.some(
        (notification) => notification.userId === SEED_IDS.users.alina,
      ),
    ).toBe(false);
  });

  it("использует reply выше watcher и пропускает inactive recipients", () => {
    const base = seed();
    base.workItems = base.workItems.map((item) =>
      item.id === "work-item-pm-2"
        ? {
            ...item,
            watcherIds: [SEED_IDS.users.daniyar, SEED_IDS.users.maria],
          }
        : item,
    );
    base.users = base.users.map((user) =>
      user.id === SEED_IDS.users.maria
        ? { ...user, status: "INACTIVE" as const }
        : user,
    );

    const next = applyDomainCommand(
      base,
      {
        type: "ADD_COMMENT",
        actorId: SEED_IDS.users.alina,
        workItemId: "work-item-pm-2",
        body: "Ответ без упоминания",
        commentId: "comment-reply-notification",
        parentCommentId: "comment-pm-2",
      },
      context(),
    );
    expect(next.notifications).toEqual([
      expect.objectContaining({
        userId: SEED_IDS.users.daniyar,
        kind: "REPLY",
      }),
    ]);
  });

  it("уведомляет только нового исполнителя при create, update и schedule", () => {
    const ctx = context();
    let state = applyDomainCommand(
      seed(),
      {
        type: "CREATE_WORK_ITEM",
        actorId: SEED_IDS.users.alina,
        input: {
          id: "work-item-assignment-created",
          projectId: SEED_IDS.projects.pmSystem,
          title: "Проверить уведомления",
          assigneeId: SEED_IDS.users.maria,
        },
      },
      ctx,
    );
    expect(state.notifications?.at(-1)).toMatchObject({
      userId: SEED_IDS.users.maria,
      workItemId: "work-item-assignment-created",
      kind: "ASSIGNED",
    });

    state = applyDomainCommand(
      state,
      {
        type: "UPDATE_WORK_ITEM",
        actorId: SEED_IDS.users.alina,
        workItemId: "work-item-pm-2",
        input: { assigneeId: SEED_IDS.users.maria },
      },
      ctx,
    );
    expect(state.notifications?.at(-1)).toMatchObject({
      userId: SEED_IDS.users.maria,
      workItemId: "work-item-pm-2",
      kind: "ASSIGNED",
    });

    state = applyDomainCommand(
      state,
      {
        type: "SCHEDULE_WORK_ITEM",
        actorId: SEED_IDS.users.alina,
        workItemId: "work-item-pm-3",
        assigneeId: SEED_IDS.users.maria,
        startDate: "2026-07-15",
        dueDate: "2026-07-16",
      },
      ctx,
    );
    expect(state.notifications?.at(-1)).toMatchObject({
      userId: SEED_IDS.users.maria,
      workItemId: "work-item-pm-3",
      kind: "ASSIGNED",
    });

    const beforeSelfAssignmentCount = state.notifications?.length;
    state = applyDomainCommand(
      state,
      {
        type: "UPDATE_WORK_ITEM",
        actorId: SEED_IDS.users.alina,
        workItemId: "work-item-pm-3",
        input: { assigneeId: SEED_IDS.users.alina },
      },
      ctx,
    );
    expect(state.notifications).toHaveLength(beforeSelfAssignmentCount ?? 0);
  });

  it("уведомляет watchers о переходе статуса, кроме actor", () => {
    const base = seed();
    base.workItems = base.workItems.map((item) =>
      item.id === "work-item-pm-3"
        ? {
            ...item,
            watcherIds: [SEED_IDS.users.daniyar, SEED_IDS.users.olga],
          }
        : item,
    );
    const next = applyDomainCommand(
      base,
      {
        type: "TRANSITION_WORK_ITEM",
        actorId: SEED_IDS.users.daniyar,
        workItemId: "work-item-pm-3",
        transitionId: SEED_IDS.transitions.sendToReview,
      },
      context(),
    );
    expect(next.notifications).toEqual([
      expect.objectContaining({
        userId: SEED_IDS.users.olga,
        kind: "WATCHED_STATUS",
      }),
    ]);
  });

  it("позволяет Viewer читать и возвращать в непрочитанное только свои уведомления", () => {
    const base = seed();
    base.notifications = [
      {
        id: "notification-olga",
        createdAt: fixedNow,
        updatedAt: fixedNow,
        occurredAt: fixedNow,
        userId: SEED_IDS.users.olga,
        actorId: SEED_IDS.users.alina,
        workItemId: "work-item-pm-2",
        kind: "ASSIGNED",
      },
      {
        id: "notification-maria",
        createdAt: fixedNow,
        updatedAt: fixedNow,
        occurredAt: fixedNow,
        userId: SEED_IDS.users.maria,
        actorId: SEED_IDS.users.alina,
        workItemId: "work-item-pm-2",
        kind: "ASSIGNED",
      },
    ];
    const read = applyDomainCommand(
      base,
      {
        type: "SET_NOTIFICATION_READ",
        actorId: SEED_IDS.users.olga,
        notificationId: "notification-olga",
        read: true,
      },
      context(),
    );
    expect(read.notifications?.[0].readAt).toBe(fixedNow);
    expect(read.notifications?.[1].readAt).toBeUndefined();

    const unread = applyDomainCommand(
      read,
      {
        type: "SET_NOTIFICATION_READ",
        actorId: SEED_IDS.users.olga,
        notificationId: "notification-olga",
        read: false,
      },
      context(),
    );
    expect(unread.notifications?.[0].readAt).toBeUndefined();

    expectDomainCode(
      () =>
        applyDomainCommand(base, {
          type: "SET_NOTIFICATION_READ",
          actorId: SEED_IDS.users.olga,
          notificationId: "notification-maria",
          read: true,
        }),
      "FORBIDDEN",
    );

    const allRead = applyDomainCommand(
      base,
      {
        type: "MARK_ALL_NOTIFICATIONS_READ",
        actorId: SEED_IDS.users.olga,
      },
      context(),
    );
    expect(allRead.notifications?.[0].readAt).toBe(fixedNow);
    expect(allRead.notifications?.[1].readAt).toBeUndefined();
  });

  it("удерживает не больше 200 последних уведомлений на пользователя", () => {
    const base = seed();
    base.notifications = Array.from({ length: 200 }, (_, index) => ({
      id: `notification-retained-${index}`,
      createdAt:
        index === 199 ? "2026-07-01T09:00:00.000Z" : fixedNow,
      updatedAt:
        index === 199 ? "2026-07-01T09:00:00.000Z" : fixedNow,
      occurredAt:
        index === 199 ? "2026-07-01T09:00:00.000Z" : fixedNow,
      userId: SEED_IDS.users.maria,
      actorId: SEED_IDS.users.alina,
      workItemId: "work-item-pm-2",
      kind: "ASSIGNED" as const,
    }));
    const next = applyDomainCommand(
      base,
      {
        type: "UPDATE_WORK_ITEM",
        actorId: SEED_IDS.users.alina,
        workItemId: "work-item-pm-2",
        input: { assigneeId: SEED_IDS.users.maria },
      },
      context(),
    );
    expect(next.notifications).toHaveLength(200);
    expect(
      next.notifications?.some(
        (notification) => notification.id === "notification-retained-199",
      ),
    ).toBe(false);
    expect(
      next.notifications?.some(
        (notification) => notification.id === "notification-retained-0",
      ),
    ).toBe(true);
    expect(next.notifications?.at(-1)?.kind).toBe("ASSIGNED");
  });

  it("отклоняет повреждённых watchers и notifications", () => {
    const badWatchers = seed();
    badWatchers.workItems = badWatchers.workItems.map((item) =>
      item.id === "work-item-pm-2"
        ? { ...item, watcherIds: [SEED_IDS.users.olga, SEED_IDS.users.olga] }
        : item,
    );
    expectDomainCode(
      () => assertDomainStateIntegrity(badWatchers),
      "CORRUPTED_STATE",
    );

    const badNotification = seed();
    badNotification.notifications = [
      {
        id: "notification-bad-source",
        createdAt: fixedNow,
        updatedAt: fixedNow,
        occurredAt: fixedNow,
        userId: SEED_IDS.users.olga,
        actorId: SEED_IDS.users.alina,
        workItemId: "work-item-pm-2",
        kind: "MENTION",
        sourceCommentId: "comment-portal-2",
      },
    ];
    expectDomainCode(
      () => assertDomainStateIntegrity(badNotification),
      "CORRUPTED_STATE",
    );
  });
});
