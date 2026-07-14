import type { DomainCommand } from "../domain/commands";
import { assertDomainStateIntegrity } from "../domain/invariants";
import type { DomainState } from "../domain/types";

export interface SharedStateCapabilities {
  replaceState: boolean;
}

export interface SharedStateSnapshot {
  capabilities: SharedStateCapabilities;
  revision: number;
  state: DomainState;
  updatedAt: string;
}

interface ApiErrorPayload {
  error?: {
    code?: string;
    message?: string;
  };
  snapshot?: SharedStateSnapshot;
}

export class SharedStateApiError extends Error {
  readonly code?: string;
  readonly snapshot?: SharedStateSnapshot;
  readonly status: number;

  constructor(
    message: string,
    options: { code?: string; snapshot?: SharedStateSnapshot; status: number },
  ) {
    super(message);
    this.name = "SharedStateApiError";
    this.code = options.code;
    this.snapshot = options.snapshot;
    this.status = options.status;
  }
}

export interface SharedStateApiOptions {
  baseUrl?: string;
  fetcher?: typeof fetch;
  timeoutMs?: number;
}

function normalizeBaseUrl(value: string): string {
  const normalized = value.trim().replace(/\/$/, "");
  return normalized || "/api";
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function assertSnapshot(value: unknown): asserts value is SharedStateSnapshot {
  if (!isRecord(value) || !isRecord(value.capabilities)) {
    throw new Error("Сервер вернул некорректный снимок данных.");
  }
  if (
    typeof value.revision !== "number" ||
    !Number.isSafeInteger(value.revision) ||
    value.revision < 0 ||
    typeof value.updatedAt !== "string" ||
    typeof value.capabilities.replaceState !== "boolean"
  ) {
    throw new Error("Сервер вернул некорректную метаинформацию снимка.");
  }
  assertDomainStateIntegrity(value.state as DomainState);
}

async function readJson(response: Response): Promise<unknown> {
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return undefined;
  return response.json();
}

export class SharedStateApi {
  private readonly baseUrl: string;
  private readonly fetcher: typeof fetch;
  private readonly timeoutMs: number;

  constructor(options: SharedStateApiOptions = {}) {
    this.baseUrl = normalizeBaseUrl(options.baseUrl ?? "/api");
    this.fetcher = options.fetcher ?? globalThis.fetch.bind(globalThis);
    this.timeoutMs = options.timeoutMs ?? 12_000;
  }

  getState(signal?: AbortSignal): Promise<SharedStateSnapshot> {
    return this.request("/state", { method: "GET", signal });
  }

  executeCommands(
    commands: DomainCommand[],
    expectedRevision: number,
    requestId: string,
  ): Promise<SharedStateSnapshot> {
    return this.request("/commands", {
      body: JSON.stringify({ commands, expectedRevision, requestId }),
      headers: { "content-type": "application/json" },
      method: "POST",
    });
  }

  uploadWorkItemAttachment(
    workItemId: string,
    actorId: string,
    file: File,
    expectedRevision: number,
    requestId: string,
  ): Promise<SharedStateSnapshot> {
    const path = `/work-items/${encodeURIComponent(workItemId)}/attachments?filename=${encodeURIComponent(file.name)}`;
    return this.request(
      path,
      {
        body: file,
        headers: {
          "content-type": "application/octet-stream",
          "idempotency-key": requestId,
          "x-inf-actor-id": actorId,
          "x-inf-content-type": file.type || "application/octet-stream",
          "x-inf-expected-revision": String(expectedRevision),
        },
        method: "POST",
      },
      Math.max(this.timeoutMs, 60_000),
    );
  }

  deleteWorkItemAttachment(
    workItemId: string,
    attachmentId: string,
    actorId: string,
    expectedRevision: number,
    requestId: string,
  ): Promise<SharedStateSnapshot> {
    return this.request(
      `/work-items/${encodeURIComponent(workItemId)}/attachments/${encodeURIComponent(attachmentId)}`,
      {
        headers: {
          "idempotency-key": requestId,
          "x-inf-actor-id": actorId,
          "x-inf-expected-revision": String(expectedRevision),
        },
        method: "DELETE",
      },
      Math.max(this.timeoutMs, 30_000),
    );
  }

  async downloadWorkItemAttachment(
    workItemId: string,
    attachmentId: string,
    actorId: string,
    signal?: AbortSignal,
  ): Promise<Blob> {
    const controller = new AbortController();
    const timeout = globalThis.setTimeout(
      () => controller.abort(),
      Math.max(this.timeoutMs, 60_000),
    );
    const abortFromCaller = () => controller.abort();
    signal?.addEventListener("abort", abortFromCaller, { once: true });

    try {
      const response = await this.fetcher(
        `${this.baseUrl}/work-items/${encodeURIComponent(workItemId)}/attachments/${encodeURIComponent(attachmentId)}/content`,
        {
          headers: {
            accept: "application/octet-stream",
            "x-inf-actor-id": actorId,
          },
          method: "GET",
          signal: controller.signal,
        },
      );
      if (!response.ok) {
        const payload = await readJson(response);
        const errorPayload = isRecord(payload)
          ? (payload as ApiErrorPayload)
          : undefined;
        throw new SharedStateApiError(
          errorPayload?.error?.message ??
            `Сервер отклонил скачивание (${response.status}).`,
          {
            code: errorPayload?.error?.code,
            status: response.status,
          },
        );
      }
      return await response.blob();
    } catch (error) {
      if (error instanceof SharedStateApiError) throw error;
      if (controller.signal.aborted) {
        throw new SharedStateApiError("Сервер не ответил вовремя.", {
          code: "REQUEST_TIMEOUT",
          status: 0,
        });
      }
      throw new SharedStateApiError("Нет соединения с сервером.", {
        code: "NETWORK_ERROR",
        status: 0,
      });
    } finally {
      globalThis.clearTimeout(timeout);
      signal?.removeEventListener("abort", abortFromCaller);
    }
  }

  replaceState(state: DomainState): Promise<SharedStateSnapshot> {
    return this.request("/state", {
      body: JSON.stringify({ state }),
      headers: { "content-type": "application/json" },
      method: "PUT",
    });
  }

  private async request(
    path: string,
    init: RequestInit,
    timeoutMs = this.timeoutMs,
  ): Promise<SharedStateSnapshot> {
    const controller = new AbortController();
    const timeout = globalThis.setTimeout(() => controller.abort(), timeoutMs);
    const abortFromCaller = () => controller.abort();
    init.signal?.addEventListener("abort", abortFromCaller, { once: true });

    try {
      const response = await this.fetcher(`${this.baseUrl}${path}`, {
        ...init,
        headers: { accept: "application/json", ...init.headers },
        signal: controller.signal,
      });
      const payload = await readJson(response);
      if (!response.ok) {
        const errorPayload = isRecord(payload) ? (payload as ApiErrorPayload) : undefined;
        const snapshot =
          errorPayload?.snapshot ??
          (isRecord(payload) && "state" in payload
            ? (payload as unknown as SharedStateSnapshot)
            : undefined);
        if (snapshot) assertSnapshot(snapshot);
        throw new SharedStateApiError(
          errorPayload?.error?.message ?? `Сервер отклонил запрос (${response.status}).`,
          {
            code: errorPayload?.error?.code,
            snapshot,
            status: response.status,
          },
        );
      }
      assertSnapshot(payload);
      return payload;
    } catch (error) {
      if (error instanceof SharedStateApiError) throw error;
      if (controller.signal.aborted) {
        throw new SharedStateApiError("Сервер не ответил вовремя.", {
          code: "REQUEST_TIMEOUT",
          status: 0,
        });
      }
      throw new SharedStateApiError("Нет соединения с сервером.", {
        code: "NETWORK_ERROR",
        status: 0,
      });
    } finally {
      globalThis.clearTimeout(timeout);
      init.signal?.removeEventListener("abort", abortFromCaller);
    }
  }
}
