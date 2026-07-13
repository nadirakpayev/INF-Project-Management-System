import { createHash } from "node:crypto";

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

const DEFAULT_BODY_LIMIT_BYTES = 5 * 1024 * 1024;

export interface BuildAppOptions {
  store: SharedStateStore;
  allowSharedStateReplace?: boolean;
  bodyLimitBytes?: number;
  gitSha?: string;
  logger?: FastifyServerOptions["logger"];
  releaseVersion?: string;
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

export function buildApp(options: BuildAppOptions): FastifyInstance {
  const replaceState = options.allowSharedStateReplace ?? false;
  const app = Fastify({
    logger: options.logger ?? false,
    bodyLimit: options.bodyLimitBytes ?? DEFAULT_BODY_LIMIT_BYTES,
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
          code: status === 413 ? "PAYLOAD_TOO_LARGE" : "INVALID_REQUEST",
          message:
            status === 413
              ? "Тело запроса превышает допустимый размер."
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

  app.get("/api/health/live", async () => ({
    status: "live",
    ...releaseMetadata,
  }));

  app.get("/api/health/ready", async (_request, reply) => {
    try {
      await options.store.read();
      return { status: "ready", ...releaseMetadata };
    } catch (error) {
      app.log.warn({ err: error }, "Shared state store is not ready");
      return reply.code(503).send({ status: "not-ready" });
    }
  });

  app.get("/api/state", async () =>
    apiSnapshot(await options.store.read(), replaceState),
  );

  app.post("/api/commands", async (request, reply) => {
    const commandRequest = validateCommandRequest(request.body);
    const result = await options.store.applyMutation({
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
    });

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

  app.put("/api/state", async (request, reply) => {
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
      throw new ApiInputError("Переданное состояние имеет некорректную структуру.");
    }
    return apiSnapshot(await options.store.replace(state), replaceState);
  });

  app.addHook("onClose", async () => {
    await options.store.close();
  });

  return app;
}
