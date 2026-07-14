import { describe, expect, it } from "vitest";

import { createSeedState, SEED_IDS } from "../src/data/seed";
import { applyDomainCommand } from "../src/domain/commands";
import type { DomainState } from "../src/domain/types";
import {
  InMemorySharedStateStore,
  type StateMutationRequest,
} from "./shared-state-store";

function renameProject(
  requestId: string,
  requestHash: string,
  expectedRevision: number,
  name: string,
  onApply?: () => void,
): StateMutationRequest {
  return {
    requestId,
    requestHash,
    expectedRevision,
    apply: (state: DomainState) => {
      onApply?.();
      return {
        ...state,
        projects: state.projects.map((project) =>
          project.id === SEED_IDS.projects.pmSystem
            ? { ...project, name }
            : project,
        ),
      };
    },
  };
}

describe("InMemorySharedStateStore receipt bounds", () => {
  it("stores a receipt without advancing revision for a same-value resource update", async () => {
    const store = new InMemorySharedStateStore(
      createSeedState(new Date("2026-07-13T12:00:00.000Z")),
    );
    const before = await store.read();
    const booking = before.state.resourceBookings[0];
    let applyCount = 0;
    const request: StateMutationRequest = {
      requestId: "request-noop-resource-booking",
      requestHash: "hash-noop-resource-booking",
      expectedRevision: 0,
      apply: (state) => {
        applyCount += 1;
        return applyDomainCommand(state, {
          type: "UPDATE_RESOURCE_BOOKING",
          actorId: SEED_IDS.users.alina,
          bookingId: booking.id,
          input: { totalMinutes: booking.totalMinutes },
        });
      },
    };

    const applied = await store.applyMutation(request);
    const replayed = await store.applyMutation(request);

    expect(applied.kind).toBe("applied");
    expect(applied.snapshot.revision).toBe(0);
    expect(applied.snapshot.updatedAt).toBe(before.updatedAt);
    expect(replayed.kind).toBe("replayed");
    expect(replayed.snapshot.revision).toBe(0);
    expect(applyCount).toBe(1);
  });

  it("returns the current snapshot for a replay without reapplying", async () => {
    const store = new InMemorySharedStateStore(
      createSeedState(new Date("2026-07-13T12:00:00.000Z")),
    );
    let firstApplyCount = 0;
    const firstRequest = renameProject(
      "request-first",
      "hash-first",
      0,
      "First",
      () => {
        firstApplyCount += 1;
      },
    );

    await store.applyMutation(firstRequest);
    await store.applyMutation(renameProject("request-second", "hash-second", 1, "Second"));
    const replay = await store.applyMutation(firstRequest);

    expect(replay.kind).toBe("replayed");
    expect(replay.snapshot.revision).toBe(2);
    expect(firstApplyCount).toBe(1);
    expect(
      replay.snapshot.state.projects.find(
        (project) => project.id === SEED_IDS.projects.pmSystem,
      )?.name,
    ).toBe("Second");
  });

  it("expires receipt metadata after the retention window", async () => {
    let nowMs = Date.parse("2026-07-13T12:00:00.000Z");
    const store = new InMemorySharedStateStore(createSeedState(new Date(nowMs)), {
      receiptRetentionMs: 1_000,
      receiptMaxRows: 10,
      now: () => new Date(nowMs),
    });
    let applyCount = 0;
    const firstRequest = renameProject(
      "request-expiring",
      "hash-expiring",
      0,
      "First",
      () => {
        applyCount += 1;
      },
    );

    await store.applyMutation(firstRequest);
    nowMs += 2_000;
    await store.applyMutation(renameProject("request-cleanup", "hash-cleanup", 1, "Second"));
    const afterExpiry = await store.applyMutation({
      ...firstRequest,
      expectedRevision: 2,
    });

    expect(afterExpiry.kind).toBe("applied");
    expect(afterExpiry.snapshot.revision).toBe(3);
    expect(applyCount).toBe(2);
  });

  it("evicts the oldest metadata above the configured count", async () => {
    let nowMs = Date.parse("2026-07-13T12:00:00.000Z");
    const store = new InMemorySharedStateStore(createSeedState(new Date(nowMs)), {
      receiptRetentionMs: 60_000,
      receiptMaxRows: 1,
      now: () => new Date(nowMs),
    });
    let firstApplyCount = 0;
    const firstRequest = renameProject(
      "request-oldest",
      "hash-oldest",
      0,
      "First",
      () => {
        firstApplyCount += 1;
      },
    );

    await store.applyMutation(firstRequest);
    nowMs += 1;
    await store.applyMutation(renameProject("request-newest", "hash-newest", 1, "Second"));
    nowMs += 1;
    const afterEviction = await store.applyMutation({
      ...firstRequest,
      expectedRevision: 2,
    });

    expect(afterEviction.kind).toBe("applied");
    expect(afterEviction.snapshot.revision).toBe(3);
    expect(firstApplyCount).toBe(2);
  });
});
