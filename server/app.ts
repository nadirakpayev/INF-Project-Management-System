import { createHash } from "node:crypto";

import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import Fastify, {
  type FastifyInstance,
  type FastifyServerOptions,
} from "fastify";

import { applyDomainCommand, type DomainCommand } from "../src/domain/commands";
import { DomainError, isDomainError } from "../src/domain/errors";
import { assertDomainStateIntegrity } from "../src/domain/invariants";
import type { DomainState } from "../src/domain/types";
import {
  ApiInputError,
  validateCommandRequest,
  validateReplacementBody,
} from "./command-validation";
import type {
  SharedStateSnapshot,
  SharedStateStore,
} from "./shared-state-store";
import {
  AttachmentBlobStore,
  DEFAULT_ATTACHMENT_RETENTION_HOURS,
} from "./attachment-blob-store";
import { registerAttachmentRoutes } from "./attachment-routes";

const DEFAULT_BODY_LIMIT_BYTES = 5 * 1024 * 1024;
const DEFAULT_CONNECTION_TIMEOUT_MS = 15_000;
const DEFAULT_MAX_HEADER_SIZE_BYTES = 16 * 1024;
const DEFAULT_MAX_REQUESTS_PER_SOCKET = 1_000;
const DEFAULT_RATE_LIMIT_MAX = 300;
const DEFAULT_RATE_LIMIT_WINDOW_MS = 60_000;
const DEFAULT_REQUEST_TIMEOUT_MS = 30_000;
const DEFAULT_TRUSTED_PROXY_HOPS = 2;

export interface BuildAppOptions {
  store: SharedStateStore;
  allowSharedStateReplace?: boolean;
  attachmentRetentionHours?: number;
  attachmentStorageRoot?: string;
  bodyLimitBytes?: number;
  connectionTimeoutMs?: number;
  gitSha?: string;
  logger?: FastifyServerOptions["logger"];
  maxHeaderSizeBytes?: number;
  maxRequestsPerSocket?: number;
  rateLimitMax?: number;
  rateLimitWindowMs?: number;
  releaseVersion?: string;
  requestTimeoutMs?: number;
  trustedProxyHops?: number;
}

type RunMutationExclusive = <T>(operation: () => Promise<T>) => Promise<T>;

function createMutationRunner(): RunMutationExclusive {
  let tail = Promise.resolve();
  return async <T>(operation: () => Promise<T>): Promise<T> => {
    const previous = tail;
    let release!: () => void;
    tail = new Promise<void>((resolve) => {
      release = resolve;
    });
    await previous;
    try {
      return await operation();
    } finally {
      release();
    }
  };
}

interface ApiSnapshot {
  state: DomainState;
  revision: number;
  updatedAt: string;
  capabilities: {
    replaceState: boolean;
  };
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(canonicalize);
  }
  if (value !== null && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, entry]) => [key, canonicalize(entry)]),
    );
  }
  return value;
}

function hashCommandRequest(
  expectedRevision: number,
  commands: DomainCommand[],
): string {
  const canonical = JSON.stringify(canonicalize({ expectedRevision, commands }));
  return createHash("sha256").update(canonical).digest("hex");
}

function isValidAnchor(state: DomainState, userId: string): boolean {
  const user = state.users.find((candidate) => candidate.id === userId);
  return Boolean(
    user?.status === "ACTIVE" &&
      state.workspaceMembers.some((member) => member.userId === userId),
  );
}

function applyCommandBatch(
  state: DomainState,
  commands: DomainCommand[],
  actorId: string,
): DomainState {
  if (!isValidAnchor(state, actorId)) {
    throw new DomainError(
      "NOT_FOUND",
      "Указанный участник недоступен для выполнения команд.",
    );
  }

  const originalAnchorId = state.currentUserId;
  let workingState: DomainState = { ...state, currentUserId: actorId };

  for (const command of commands) {
    try {
      workingState = applyDomainCommand(workingState, command);
    } catch (error) {
      if (isDomainError(error)) {
        throw error;
      }
      if (error instanceof TypeError) {
        throw new ApiInputError("Команда содержит некорректные поля.");
      }
      throw error;
    }
  }

  const persistedAnchorId = [originalAnchorId, actorId]
    .concat(workingState.users.map((user) => user.id))
    .find((candidate) => isValidAnchor(workingState, candidate));
  if (!persistedAnchorId) {
    throw new DomainError(
      "CORRUPTED_STATE",
      "После выполнения команд не осталось активного участника рабочей области.",
    );
  }

  const persistedState = {
    ...workingState,
    currentUserId: persistedAnchorId,
  };
  assertDomainStateIntegrity(persistedState);
  return persistedState;
}

function domainErrorStatus(error: DomainError): number {
  switch (error.code) {
    case "FORBIDDEN":
      return 403;
    case "NOT_FOUND":
      return 404;
    case "DUPLICATE_KEY":
    case "ENTITY_IN_USE":
      return 409;
    default:
      return 422;
  }
}

function apiSnapshot(
  snapshot: SharedStateSnapshot,
  replaceState: boolean,
): ApiSnapshot {
  return {
    state: snapshot.state,
    revision: snapshot.revision,
    updatedAt: snapshot.updatedAt,
    capabilities: { replaceState },
  };
}

function clientErrorStatus(error: unknown): number | undefined {
  if (
    error !== null &&
    typeof error === "object" &&
    "statusCode" in error &&
    typeof error.statusCode === "number" &&
    error.statusCode >= 400 &&
    error.statusCode < 500
  ) {
    return error.statusCode;
  }
  return undefined;
}

function isPrivateProxyAddress(address: string): boolean {
  const normalized = address.toLocaleLowerCase().replace(/^::ffff:/, "");
  if (normalized === "::1" || normalized === "127.0.0.1") return true;
  if (normalized.startsWith("10.") || normalized.startsWith("192.168.")) {
    return true;
  }
  const private172 = /^172\.(\d{1,2})\./.exec(normalized);
  if (private172) {
    const secondOctet = Number(private172[1]);
    return secondOctet >= 16 && secondOctet <= 31;
  }
  return normalized.startsWith("fc") || normalized.startsWith("fd");
}

export function buildApp(options: BuildAppOptions): FastifyInstance {
  const replaceState = options.allowSharedStateReplace ?? false;
  const runMutationExclusive = createMutationRunner();
  const trustedProxyHops =
    options.trustedProxyHops ?? DEFAULT_TRUSTED_PROXY_HOPS;
  const app = Fastify({
    logger: options.logger ?? false,
    bodyLimit: options.bodyLimitBytes ?? DEFAULT_BODY_LIMIT_BYTES,
    connectionTimeout:
      options.connectionTimeoutMs ?? DEFAULT_CONNECTION_TIMEOUT_MS,
    http: {
      maxHeaderSize:
        options.maxHeaderSizeBytes ?? DEFAULT_MAX_HEADER_SIZE_BYTES,
    },
    maxRequestsPerSocket:
      options.maxRequestsPerSocket ?? DEFAULT_MAX_REQUESTS_PER_SOCKET,
    requestTimeout: options.requestTimeoutMs ?? DEFAULT_REQUEST_TIMEOUT_MS,
    trustProxy:
      trustedProxyHops === 0
        ? false
        : (address, hop) =>
            hop < trustedProxyHops && isPrivateProxyAddress(address),
  });
  const releaseMetadata = {
    ...(options.releaseVersion ? { version: options.releaseVersion } : {}),
    ...(options.gitSha ? { gitSha: options.gitSha } : {}),
  };

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof ApiInputError) {
      void reply.code(400).send({
        error: { code: error.code, message: error.message },
      });
      return;
    }
    if (isDomainError(error)) {
      void reply.code(domainErrorStatus(error)).send({
        error: { code: error.code, message: error.message },
      });
      return;
    }

    const status = clientErrorStatus(error);
    if (status) {
      void reply.code(status).send({
        error: {
          code:
            status === 413
              ? "PAYLOAD_TOO_LARGE"
              : status === 429
                ? "RATE_LIMIT_EXCEEDED"
                : "INVALID_REQUEST",
          message:
            status === 413
              ? "Тело запроса превышает допустимый размер."
              : status === 429
                ? "Слишком много запросов. Повторите попытку позже."
                : "Запрос не удалось разобрать.",
        },
      });
      return;
    }

    request.log.error({ err: error }, "Unhandled API request error");
    void reply.code(500).send({
      error: {
        code: "INTERNAL_ERROR",
        message: "Внутренняя ошибка сервера.",
      },
    });
  });

  void app.register(async (api) => {
    await api.register(helmet, { global: true });
    await api.register(rateLimit, {
      global: true,
      hook: "onRequest",
      max: options.rateLimitMax ?? DEFAULT_RATE_LIMIT_MAX,
      timeWindow: options.rateLimitWindowMs ?? DEFAULT_RATE_LIMIT_WINDOW_MS,
    });

    api.addHook("onRequest", async (request, reply) => {
      const contentType = request.headers["content-type"];
      if (
        typeof contentType === "string" &&
        (contentType.startsWith(" ") || contentType.includes("\t"))
      ) {
        return reply.code(400).send({
          error: {
            code: "INVALID_CONTENT_TYPE",
            message: "Заголовок Content-Type имеет недопустимый формат.",
          },
        });
      }
    });

    api.get(
      "/api/health/live",
      { config: { rateLimit: false } },
      async () => ({
        status: "live",
        ...releaseMetadata,
      }),
    );

    api.get(
      "/api/health/ready",
      { config: { rateLimit: false } },
      async (_request, reply) => {
        try {
          await options.store.read();
          return { status: "ready", ...releaseMetadata };
        } catch (error) {
          api.log.warn({ err: error }, "Shared state store is not ready");
          return reply.code(503).send({ status: "not-ready" });
        }
      },
    );

    api.get("/api/state", async () =>
      apiSnapshot(await options.store.read(), replaceState),
    );

    if (options.attachmentStorageRoot) {
      registerAttachmentRoutes(api, {
        blobStore: new AttachmentBlobStore(
          options.attachmentStorageRoot,
          options.attachmentRetentionHours ?? DEFAULT_ATTACHMENT_RETENTION_HOURS,
        ),
        replaceState,
        runMutationExclusive,
        store: options.store,
      });
    }

    api.post("/api/commands", async (request, reply) => {
      const commandRequest = validateCommandRequest(request.body);
      const result = await runMutationExclusive(() =>
        options.store.applyMutation({
          requestId: commandRequest.requestId,
          requestHash: hashCommandRequest(
            commandRequest.expectedRevision,
            commandRequest.commands,
          ),
          expectedRevision: commandRequest.expectedRevision,
          apply: (state) =>
            applyCommandBatch(
              state,
              commandRequest.commands,
              commandRequest.actorId,
            ),
        }),
      );

      const operation = {
        actorId: commandRequest.actorId,
        commandCount: commandRequest.commands.length,
        commandRequestId: commandRequest.requestId,
        expectedRevision: commandRequest.expectedRevision,
        resultingRevision: result.snapshot.revision,
        result: result.kind,
      };
      if (
        result.kind === "revision-conflict" ||
        result.kind === "request-id-conflict"
      ) {
        request.log.warn(operation, "Command batch rejected");
      } else {
        request.log.info(operation, "Command batch processed");
      }

      if (result.kind === "revision-conflict") {
        return reply.code(409).send({
          error: {
            code: "REVISION_CONFLICT",
            message: "Данные уже изменились. Получено актуальное состояние.",
          },
          ...apiSnapshot(result.snapshot, replaceState),
        });
      }
      if (result.kind === "request-id-conflict") {
        return reply.code(409).send({
          error: {
            code: "IDEMPOTENCY_KEY_REUSED",
            message: "requestId уже использован для другого набора команд.",
          },
          ...apiSnapshot(result.snapshot, replaceState),
        });
      }

      if (result.kind === "replayed") {
        reply.header("Idempotency-Replayed", "true");
      }
      return apiSnapshot(result.snapshot, replaceState);
    });

    api.put("/api/state", async (request, reply) => {
      if (!replaceState) {
        return reply.code(403).send({
          error: {
            code: "SHARED_STATE_REPLACE_DISABLED",
            message: "Замена общего состояния отключена для этой среды.",
          },
        });
      }

      const state = validateReplacementBody(request.body);
      try {
        assertDomainStateIntegrity(state);
      } catch (error) {
        if (isDomainError(error)) {
          throw error;
        }
        throw new ApiInputError(
          "Переданное состояние имеет некорректную структуру.",
        );
      }
      return apiSnapshot(
        await runMutationExclusive(() => options.store.replace(state)),
        replaceState,
      );
    });
  });

  app.addHook("onClose", async () => {
    await options.store.close();
  });

  return app;
}
