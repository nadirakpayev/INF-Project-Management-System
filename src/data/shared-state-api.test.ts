import { afterEach, describe, expect, it, vi } from "vitest";

import { createSeedState, SEED_IDS } from "./seed";
import {
  SharedStateApi,
  SharedStateApiError,
  type SharedStateSnapshot,
} from "./shared-state-api";

function snapshot(revision = 3): SharedStateSnapshot {
  return {
    capabilities: { replaceState: false },
    revision,
    state: createSeedState(new Date("2026-07-13T09:00:00.000Z")),
    updatedAt: "2026-07-13T09:00:00.000Z",
  };
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    headers: { "content-type": "application/json" },
    status,
  });
}

describe("SharedStateApi", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("binds the browser fetch receiver when no fetcher is injected", async () => {
    const expected = snapshot(4);
    const nativeLikeFetch = vi.fn<typeof fetch>(function (this: unknown) {
      if (this !== globalThis) throw new TypeError("Illegal invocation");
      return Promise.resolve(jsonResponse(expected));
    });
    vi.stubGlobal("fetch", nativeLikeFetch);
    const api = new SharedStateApi();

    await expect(api.getState()).resolves.toEqual(expected);
    expect(nativeLikeFetch.mock.contexts[0]).toBe(globalThis);
  });

  it("sends revision and idempotency key with a command batch", async () => {
    const expected = snapshot(4);
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(expected));
    const api = new SharedStateApi({ baseUrl: "/api/", fetcher });
    const command = {
      type: "START_TIMER" as const,
      actorId: SEED_IDS.users.alina,
      workItemId: "work-item-pm-2",
    };

    await expect(api.executeCommands([command], 3, "request-1")).resolves.toEqual(
      expected,
    );
    expect(fetcher).toHaveBeenCalledWith(
      "/api/commands",
      expect.objectContaining({ method: "POST" }),
    );
    const init = fetcher.mock.calls[0]?.[1];
    expect(JSON.parse(String(init?.body))).toEqual({
      commands: [command],
      expectedRevision: 3,
      requestId: "request-1",
    });
  });

  it("exposes the current snapshot from a revision conflict", async () => {
    const current = snapshot(8);
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(
      jsonResponse(
        {
          error: { code: "REVISION_CONFLICT", message: "conflict" },
          ...current,
        },
        409,
      ),
    );
    const api = new SharedStateApi({ fetcher });

    const error = await api
      .executeCommands(
        [
          {
            type: "DISCARD_TIMER",
            actorId: SEED_IDS.users.alina,
          },
        ],
        7,
        "request-conflict",
      )
      .catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(SharedStateApiError);
    expect(error).toMatchObject({
      code: "REVISION_CONFLICT",
      snapshot: current,
      status: 409,
    });
  });

  it("sends only the validated state for an explicitly enabled replacement", async () => {
    const expected = snapshot(5);
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(jsonResponse(expected));
    const api = new SharedStateApi({ fetcher });

    await api.replaceState(expected.state);

    const init = fetcher.mock.calls[0]?.[1];
    expect(JSON.parse(String(init?.body))).toEqual({ state: expected.state });
  });
});
