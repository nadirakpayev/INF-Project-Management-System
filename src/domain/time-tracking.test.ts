import { describe, expect, it } from "vitest";
import { createSeedState, SEED_IDS } from "../data/seed";
import {
  applyDomainCommand,
  type CommandExecutionContext,
} from "./commands";
import { DomainError } from "./errors";
import { assertDomainStateIntegrity } from "./invariants";
import {
  getActiveTimerForUser,
  getActivityWorkItemId,
  getWorkItemOrThrow,
  getWorkItemTimeSpentMinutes,
} from "./selectors";

const seedDate = new Date("2026-07-11T09:00:00.000Z");

function seed() {
  return createSeedState(seedDate);
}

function context(now: string, suffix: string): CommandExecutionContext {
  let counter = 0;
  return {
    now: () => now,
    createId: (prefix) => `${prefix}-${suffix}-${++counter}`,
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

describe("worklog commands", () => {
  it("связывает activity worklog с задачей даже после удаления записи", () => {
    const created = applyDomainCommand(
      seed(),
      {
        type: "LOG_WORK",
        actorId: SEED_IDS.users.daniyar,
        workItemId: "work-item-pm-2",
        input: {
          id: "worklog-activity-link",
          workDate: "2026-07-11",
          durationMinutes: 30,
          remainingEstimateMode: "KEEP",
        },
      },
      context("2026-07-11T10:00:00.000Z", "activity-create"),
    );
    const createEvent = created.activityEvents.at(-1)!;
    expect(getActivityWorkItemId(created, createEvent)).toBe("work-item-pm-2");

    const deleted = applyDomainCommand(
      created,
      {
        type: "DELETE_WORKLOG",
        actorId: SEED_IDS.users.daniyar,
        worklogId: "worklog-activity-link",
      },
      context("2026-07-11T10:30:00.000Z", "activity-delete"),
    );
    const deleteEvent = deleted.activityEvents.at(-1)!;
    expect(getActivityWorkItemId(deleted, deleteEvent)).toBe("work-item-pm-2");
  });

  it("логирует работу, автоматически уменьшает remaining и оставляет timeSpent derived", () => {
    const state = applyDomainCommand(
      seed(),
      {
        type: "LOG_WORK",
        actorId: SEED_IDS.users.daniyar,
        workItemId: "work-item-pm-2",
        input: {
          id: "worklog-manual-test",
          workDate: "2026-07-11",
          durationMinutes: 60,
          description: "  Финальная проверка доменных правил.  ",
          remainingEstimateMode: "AUTO",
        },
      },
      context("2026-07-11T12:00:00.000Z", "manual"),
    );

    expect(getWorkItemTimeSpentMinutes(state, "work-item-pm-2")).toBe(840);
    expect(getWorkItemOrThrow(state, "work-item-pm-2")).toMatchObject({
      remainingEstimateMinutes: 360,
    });
    expect(getWorkItemOrThrow(state, "work-item-pm-2")).not.toHaveProperty(
      "timeSpentMinutes",
    );
    expect(state.worklogs.at(-1)).toMatchObject({
      id: "worklog-manual-test",
      authorId: SEED_IDS.users.daniyar,
      durationMinutes: 60,
      description: "Финальная проверка доменных правил.",
    });
    expect(state.activityEvents.at(-1)?.eventType).toBe("WORKLOG_CREATED");
  });

  it("поддерживает KEEP и SET и проверяет входные минуты", () => {
    const kept = applyDomainCommand(
      seed(),
      {
        type: "LOG_WORK",
        actorId: SEED_IDS.users.daniyar,
        workItemId: "work-item-pm-3",
        input: {
          id: "worklog-keep",
          workDate: "2026-07-11",
          durationMinutes: 30,
          remainingEstimateMode: "KEEP",
        },
      },
      context("2026-07-11T12:00:00.000Z", "keep"),
    );
    expect(getWorkItemOrThrow(kept, "work-item-pm-3").remainingEstimateMinutes).toBe(
      420,
    );

    const set = applyDomainCommand(
      kept,
      {
        type: "LOG_WORK",
        actorId: SEED_IDS.users.daniyar,
        workItemId: "work-item-pm-3",
        input: {
          id: "worklog-set",
          workDate: "2026-07-11",
          durationMinutes: 15,
          remainingEstimateMode: "SET",
          remainingEstimateMinutes: 75,
        },
      },
      context("2026-07-11T12:15:00.000Z", "set"),
    );
    expect(getWorkItemOrThrow(set, "work-item-pm-3").remainingEstimateMinutes).toBe(
      75,
    );

    expectDomainCode(
      () =>
        applyDomainCommand(seed(), {
          type: "LOG_WORK",
          actorId: SEED_IDS.users.daniyar,
          workItemId: "work-item-pm-3",
          input: {
            workDate: "2026-07-11",
            durationMinutes: 0,
            remainingEstimateMode: "KEEP",
          },
        }),
      "INVALID_INPUT",
    );
    expectDomainCode(
      () =>
        applyDomainCommand(seed(), {
          type: "LOG_WORK",
          actorId: SEED_IDS.users.daniyar,
          workItemId: "work-item-pm-3",
          input: {
            workDate: "2026-07-11",
            durationMinutes: 15,
            remainingEstimateMode: "SET",
          },
        }),
      "INVALID_INPUT",
    );
  });

  it("AUTO выводит remaining из original и суммы worklogs, если remaining еще не задан", () => {
    const before = seed();
    delete getWorkItemOrThrow(before, "work-item-pm-3").remainingEstimateMinutes;

    const state = applyDomainCommand(
      before,
      {
        type: "LOG_WORK",
        actorId: SEED_IDS.users.daniyar,
        workItemId: "work-item-pm-3",
        input: {
          id: "worklog-auto-from-original",
          workDate: "2026-07-11",
          durationMinutes: 60,
          remainingEstimateMode: "AUTO",
        },
      },
      context("2026-07-11T12:30:00.000Z", "auto-original"),
    );

    expect(getWorkItemTimeSpentMinutes(state, "work-item-pm-3")).toBe(240);
    expect(getWorkItemOrThrow(state, "work-item-pm-3").remainingEstimateMinutes).toBe(
      360,
    );
  });

  it("позволяет Member менять и удалять свои worklogs, но чужие — только Manager", () => {
    const ownUpdated = applyDomainCommand(
      seed(),
      {
        type: "UPDATE_WORKLOG",
        actorId: SEED_IDS.users.daniyar,
        worklogId: SEED_IDS.worklogs.pmDomainAnalysis,
        input: {
          durationMinutes: 360,
          description: "Уточненная запись",
          remainingEstimateMode: "AUTO",
        },
      },
      context("2026-07-11T13:00:00.000Z", "own-update"),
    );
    expect(
      ownUpdated.worklogs.find(
        (worklog) => worklog.id === SEED_IDS.worklogs.pmDomainAnalysis,
      ),
    ).toMatchObject({ durationMinutes: 360, description: "Уточненная запись" });
    expect(getWorkItemOrThrow(ownUpdated, "work-item-pm-2").remainingEstimateMinutes).toBe(
      360,
    );

    const ownDeleted = applyDomainCommand(
      ownUpdated,
      {
        type: "DELETE_WORKLOG",
        actorId: SEED_IDS.users.daniyar,
        worklogId: SEED_IDS.worklogs.pmDomainAnalysis,
      },
      context("2026-07-11T13:05:00.000Z", "own-delete"),
    );
    expect(
      ownDeleted.worklogs.some(
        (worklog) => worklog.id === SEED_IDS.worklogs.pmDomainAnalysis,
      ),
    ).toBe(false);

    expectDomainCode(
      () =>
        applyDomainCommand(seed(), {
          type: "DELETE_WORKLOG",
          actorId: SEED_IDS.users.daniyar,
          worklogId: SEED_IDS.worklogs.portalPrototype,
        }),
      "FORBIDDEN",
    );
    const managed = applyDomainCommand(
      seed(),
      {
        type: "UPDATE_WORKLOG",
        actorId: SEED_IDS.users.alina,
        worklogId: SEED_IDS.worklogs.portalPrototype,
        input: { durationMinutes: 450 },
      },
      context("2026-07-11T13:10:00.000Z", "managed"),
    );
    expect(
      managed.worklogs.find(
        (worklog) => worklog.id === SEED_IDS.worklogs.portalPrototype,
      )?.durationMinutes,
    ).toBe(450);
  });

  it("не разрешает Viewer учитывать время", () => {
    expectDomainCode(
      () =>
        applyDomainCommand(seed(), {
          type: "LOG_WORK",
          actorId: SEED_IDS.users.olga,
          workItemId: "work-item-pm-2",
          input: {
            workDate: "2026-07-11",
            durationMinutes: 15,
            remainingEstimateMode: "KEEP",
          },
        }),
      "FORBIDDEN",
    );
  });
});

describe("active timer commands", () => {
  it("держит один таймер на пользователя и STOP округляет минуты вверх", () => {
    const started = applyDomainCommand(
      seed(),
      {
        type: "START_TIMER",
        actorId: SEED_IDS.users.daniyar,
        workItemId: "work-item-pm-3",
      },
      context("2026-07-11T12:00:00.000Z", "timer-start"),
    );
    expect(getActiveTimerForUser(started, SEED_IDS.users.daniyar)).toMatchObject({
      workItemId: "work-item-pm-3",
      startedAt: "2026-07-11T12:00:00.000Z",
    });
    expectDomainCode(
      () =>
        applyDomainCommand(started, {
          type: "START_TIMER",
          actorId: SEED_IDS.users.daniyar,
          workItemId: "work-item-pm-2",
        }),
      "INVALID_INPUT",
    );

    const stopped = applyDomainCommand(
      started,
      {
        type: "STOP_TIMER",
        actorId: SEED_IDS.users.daniyar,
        description: "Исправление и проверка",
      },
      context("2026-07-11T12:02:01.000Z", "timer-stop"),
    );
    expect(getActiveTimerForUser(stopped, SEED_IDS.users.daniyar)).toBeUndefined();
    expect(stopped.worklogs.at(-1)).toMatchObject({
      workItemId: "work-item-pm-3",
      durationMinutes: 3,
      description: "Исправление и проверка",
    });
    expect(getWorkItemOrThrow(stopped, "work-item-pm-3").remainingEstimateMinutes).toBe(
      417,
    );
    expect(stopped.activityEvents.at(-1)?.eventType).toBe("TIMER_STOPPED");
  });

  it("создает минимум одну минуту и DISCARD не создает worklog", () => {
    const started = applyDomainCommand(
      seed(),
      {
        type: "START_TIMER",
        actorId: SEED_IDS.users.maria,
        workItemId: "work-item-mobile-2",
      },
      context("2026-07-11T12:00:00.000Z", "min-start"),
    );
    const stopped = applyDomainCommand(
      started,
      { type: "STOP_TIMER", actorId: SEED_IDS.users.maria },
      context("2026-07-11T12:00:00.000Z", "min-stop"),
    );
    expect(stopped.worklogs.at(-1)?.durationMinutes).toBe(1);

    const restarted = applyDomainCommand(
      stopped,
      {
        type: "START_TIMER",
        actorId: SEED_IDS.users.maria,
        workItemId: "work-item-mobile-2",
      },
      context("2026-07-11T13:00:00.000Z", "discard-start"),
    );
    const worklogCount = restarted.worklogs.length;
    const discarded = applyDomainCommand(
      restarted,
      { type: "DISCARD_TIMER", actorId: SEED_IDS.users.maria },
      context("2026-07-11T13:05:00.000Z", "discard"),
    );
    expect(discarded.activeTimers).toHaveLength(0);
    expect(discarded.worklogs).toHaveLength(worklogCount);
    expect(discarded.activityEvents.at(-1)?.eventType).toBe("TIMER_DISCARDED");
  });
});

describe("task scheduling and time invariants", () => {
  it("атомарно назначает исполнителя и диапазон дат", () => {
    const before = seed();
    expectDomainCode(
      () =>
        applyDomainCommand(before, {
          type: "SCHEDULE_WORK_ITEM",
          actorId: SEED_IDS.users.alina,
          workItemId: "work-item-pm-6",
          assigneeId: SEED_IDS.users.daniyar,
          startDate: "2026-07-25",
          dueDate: "2026-07-20",
        }),
      "INVALID_DATE_RANGE",
    );
    expect(getWorkItemOrThrow(before, "work-item-pm-6").assigneeId).toBe(
      SEED_IDS.users.maria,
    );

    const scheduled = applyDomainCommand(
      before,
      {
        type: "SCHEDULE_WORK_ITEM",
        actorId: SEED_IDS.users.alina,
        workItemId: "work-item-pm-6",
        assigneeId: SEED_IDS.users.daniyar,
        startDate: "2026-07-20",
        dueDate: "2026-07-25",
      },
      context("2026-07-11T14:00:00.000Z", "schedule"),
    );
    expect(getWorkItemOrThrow(scheduled, "work-item-pm-6")).toMatchObject({
      assigneeId: SEED_IDS.users.daniyar,
      startDate: "2026-07-20",
      dueDate: "2026-07-25",
    });
    expect(scheduled.activityEvents.at(-1)?.eventType).toBe(
      "WORK_ITEM_SCHEDULED",
    );
  });

  it("не создаёт повторное событие при планировании в ту же ячейку", () => {
    const scheduled = applyDomainCommand(
      seed(),
      {
        type: "SCHEDULE_WORK_ITEM",
        actorId: SEED_IDS.users.alina,
        workItemId: "work-item-pm-6",
        assigneeId: SEED_IDS.users.daniyar,
        startDate: "2026-07-20",
        dueDate: "2026-07-25",
      },
      context("2026-07-11T14:00:00.000Z", "schedule-first"),
    );
    const activityCount = scheduled.activityEvents.length;
    const notificationCount = scheduled.notifications?.length ?? 0;
    const updatedAt = getWorkItemOrThrow(scheduled, "work-item-pm-6").updatedAt;

    const repeated = applyDomainCommand(
      scheduled,
      {
        type: "SCHEDULE_WORK_ITEM",
        actorId: SEED_IDS.users.alina,
        workItemId: "work-item-pm-6",
        assigneeId: SEED_IDS.users.daniyar,
        startDate: "2026-07-20",
        dueDate: "2026-07-25",
      },
      context("2026-07-11T15:00:00.000Z", "schedule-repeat"),
    );

    expect(repeated).toBe(scheduled);
    expect(repeated.activityEvents).toHaveLength(activityCount);
    expect(repeated.notifications ?? []).toHaveLength(notificationCount);
    expect(getWorkItemOrThrow(repeated, "work-item-pm-6").updatedAt).toBe(
      updatedAt,
    );
  });

  it("UPDATE_WORK_ITEM поддерживает даты и оценки и отклоняет отрицательные минуты", () => {
    const updated = applyDomainCommand(
      seed(),
      {
        type: "UPDATE_WORK_ITEM",
        actorId: SEED_IDS.users.daniyar,
        workItemId: "work-item-pm-3",
        input: {
          startDate: "2026-07-10",
          dueDate: "2026-07-12",
          originalEstimateMinutes: 720,
          remainingEstimateMinutes: 300,
        },
      },
      context("2026-07-11T14:30:00.000Z", "estimate"),
    );
    expect(getWorkItemOrThrow(updated, "work-item-pm-3")).toMatchObject({
      startDate: "2026-07-10",
      dueDate: "2026-07-12",
      originalEstimateMinutes: 720,
      remainingEstimateMinutes: 300,
    });
    expectDomainCode(
      () =>
        applyDomainCommand(seed(), {
          type: "UPDATE_WORK_ITEM",
          actorId: SEED_IDS.users.daniyar,
          workItemId: "work-item-pm-3",
          input: { remainingEstimateMinutes: -1 },
        }),
      "INVALID_INPUT",
    );
  });

  it("integrity проверяет capacity, worklog duration и уникальный timer пользователя", () => {
    const badCapacity = seed();
    badCapacity.users[0].capacityMinutesPerDay = 0;
    expect(() => assertDomainStateIntegrity(badCapacity)).toThrow(/доступность/i);

    const badWorklog = seed();
    badWorklog.worklogs[0].durationMinutes = 0;
    expect(() => assertDomainStateIntegrity(badWorklog)).toThrow(/затраченное время/i);

    const duplicateTimer = seed();
    duplicateTimer.activeTimers = [
      {
        userId: SEED_IDS.users.daniyar,
        workItemId: "work-item-pm-2",
        startedAt: "2026-07-11T10:00:00.000Z",
      },
      {
        userId: SEED_IDS.users.daniyar,
        workItemId: "work-item-pm-3",
        startedAt: "2026-07-11T11:00:00.000Z",
      },
    ];
    expect(() => assertDomainStateIntegrity(duplicateTimer)).toThrow(/один активный/i);

    const storedTimeSpent = seed();
    const persistedItem = storedTimeSpent.workItems[0] as unknown as Record<
      string,
      unknown
    >;
    persistedItem.timeSpentMinutes = 10;
    expect(() => assertDomainStateIntegrity(storedTimeSpent)).toThrow(
      /вычисляться из worklogs/i,
    );
  });
});
