import { createHash } from "node:crypto";

import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";

import { applyDomainCommand, type DomainCommand } from "../src/domain/commands";
import { DomainError } from "../src/domain/errors";
import { assertPermission } from "../src/domain/permissions";
import {
  MAX_WORK_ITEM_ATTACHMENT_FILE_NAME_LENGTH,
  MAX_WORK_ITEM_ATTACHMENT_SIZE_BYTES,
  type DomainState,
  type WorkItemAttachment,
} from "../src/domain/types";
import type { SharedStateSnapshot, SharedStateStore } from "./shared-state-store";
import {
  AttachmentBlobError,
  AttachmentBlobStore,
} from "./attachment-blob-store";
import { ApiInputError } from "./command-validation";

const MAX_HEADER_VALUE_LENGTH = 512;
const MAX_IDEMPOTENCY_KEY_LENGTH = 128;
const CONTENT_TYPE_PATTERN =
  /^[!#$%&'*+.^_`|~0-9A-Za-z-]+\/[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;

export interface AttachmentRouteOptions {
  blobStore: AttachmentBlobStore;
  replaceState: boolean;
  runMutationExclusive: <T>(operation: () => Promise<T>) => Promise<T>;
  store: SharedStateStore;
}

interface MutationHeaders {
  actorId: string;
  expectedRevision: number;
  idempotencyKey: string;
}

interface AttachmentParams {
  attachmentId?: string;
  workItemId?: string;
}

function snapshotResponse(snapshot: SharedStateSnapshot, replaceState: boolean) {
  return {
    state: snapshot.state,
    revision: snapshot.revision,
    updatedAt: snapshot.updatedAt,
    capabilities: { replaceState },
  };
}

function singleHeader(request: FastifyRequest, name: string): string | undefined {
  const value = request.headers[name];
  return typeof value === "string" ? value : value?.[0];
}

function requiredHeader(request: FastifyRequest, name: string): string {
  const value = singleHeader(request, name)?.trim();
  if (!value || value.length > MAX_HEADER_VALUE_LENGTH) {
    throw new ApiInputError(`Header ${name} is required and must be bounded.`);
  }
  return value;
}

function mutationHeaders(request: FastifyRequest): MutationHeaders {
  const actorId = requiredHeader(request, "x-inf-actor-id");
  const idempotencyKey = requiredHeader(request, "idempotency-key");
  if (idempotencyKey.length > MAX_IDEMPOTENCY_KEY_LENGTH) {
    throw new ApiInputError("Idempotency-Key is too long.");
  }
  const revisionRaw = requiredHeader(request, "x-inf-expected-revision");
  if (!/^(0|[1-9][0-9]*)$/.test(revisionRaw)) {
    throw new ApiInputError("X-INF-Expected-Revision must be a non-negative integer.");
  }
  const expectedRevision = Number(revisionRaw);
  if (!Number.isSafeInteger(expectedRevision)) {
    throw new ApiInputError("X-INF-Expected-Revision is outside the supported range.");
  }
  return { actorId, expectedRevision, idempotencyKey };
}

function hasControlCharacter(value: string): boolean {
  return [...value].some((character) => {
    const code = character.charCodeAt(0);
    return code <= 31 || code === 127;
  });
}

function requiredParam(request: FastifyRequest, name: keyof AttachmentParams): string {
  const value = (request.params as AttachmentParams)[name]?.trim();
  if (!value || value.length > MAX_HEADER_VALUE_LENGTH || hasControlCharacter(value)) {
    throw new ApiInputError(`Path parameter ${name} is invalid.`);
  }
  return value;
}

function uploadFileName(request: FastifyRequest): string {
  const value = (request.query as { filename?: unknown }).filename;
  if (
    typeof value !== "string" ||
    value.trim().length === 0 ||
    value.length > MAX_WORK_ITEM_ATTACHMENT_FILE_NAME_LENGTH ||
    value !== value.trim() ||
    value === "." ||
    value === ".." ||
    /[\\/]/.test(value) ||
    hasControlCharacter(value)
  ) {
    throw new ApiInputError(
      `filename must be a safe file name up to ${MAX_WORK_ITEM_ATTACHMENT_FILE_NAME_LENGTH} characters.`,
    );
  }
  return value;
}

function uploadContentType(request: FastifyRequest): string {
  const value = singleHeader(request, "x-inf-content-type")?.trim() || "application/octet-stream";
  if (value.length > 127 || !CONTENT_TYPE_PATTERN.test(value)) {
    throw new ApiInputError("X-INF-Content-Type must contain a valid media type without parameters.");
  }
  return value.toLowerCase();
}

function attachmentIdFor(workItemId: string, actorId: string, key: string): string {
  const digest = createHash("sha256")
    .update("inf-attachment-v1\0")
    .update(workItemId)
    .update("\0")
    .update(actorId)
    .update("\0")
    .update(key)
    .digest("hex");
  return `att-${digest.slice(0, 32)}`;
}

function mutationHash(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function receiptId(operation: "create" | "delete", actorId: string, key: string): string {
  const scope = createHash("sha256")
    .update(actorId)
    .update("\0")
    .update(key)
    .digest("hex");
  return `attachment:${operation}:${scope}`;
}

function attachmentFrom(
  state: DomainState,
  workItemId: string,
  attachmentId: string,
): WorkItemAttachment | undefined {
  return state.workItemAttachments.find(
    (candidate) =>
      candidate.id === attachmentId && candidate.workItemId === workItemId,
  );
}

function assertCanReadAttachment(
  state: DomainState,
  actorId: string,
  workItemId: string,
): void {
  const workItem = state.workItems.find((candidate) => candidate.id === workItemId);
  const project = workItem
    ? state.projects.find((candidate) => candidate.id === workItem.projectId)
    : undefined;
  if (!workItem || !project) {
    throw new DomainError("NOT_FOUND", "Task was not found.", { workItemId });
  }
  assertPermission(state, actorId, "READ", project.workspaceId);
}

function contentDisposition(fileName: string): string {
  const fallback = fileName
    .normalize("NFKD")
    .replace(/[^\x20-\x7e]/g, "_")
    .replace(/["\\]/g, "_") || "attachment";
  const encoded = encodeURIComponent(fileName).replace(
    /['()*]/g,
    (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

function sendMutationConflict(
  reply: FastifyReply,
  kind: "revision-conflict" | "request-id-conflict",
  snapshot: SharedStateSnapshot,
  replaceState: boolean,
) {
  const requestIdConflict = kind === "request-id-conflict";
  return reply.code(409).send({
    error: {
      code: requestIdConflict ? "IDEMPOTENCY_KEY_REUSED" : "REVISION_CONFLICT",
      message: requestIdConflict
        ? "Idempotency-Key was already used for a different attachment operation."
        : "The shared state changed. Use the returned current revision and retry.",
    },
    ...snapshotResponse(snapshot, replaceState),
  });
}

export function registerAttachmentRoutes(
  api: FastifyInstance,
  options: AttachmentRouteOptions,
): void {
  api.addContentTypeParser(
    "application/octet-stream",
    { parseAs: "buffer" },
    (_request, body, done) => done(null, body),
  );

  api.addHook("onReady", async () => {
    await options.blobStore.initialize();
    const snapshot = await options.store.read();
    const result = await options.blobStore.reconcile(
      new Set(snapshot.state.workItemAttachments.map((entry) => entry.storageKey)),
    );
    if (result.missing.length > 0) {
      api.log.warn(
        { missingAttachmentBlobCount: result.missing.length },
        "Attachment metadata references unavailable blobs",
      );
    }
    if (result.expiredDeleted > 0 || result.orphanedMarked > 0) {
      api.log.info(
        {
          expiredAttachmentBlobsDeleted: result.expiredDeleted,
          orphanedAttachmentBlobsMarked: result.orphanedMarked,
        },
        "Attachment blob reconciliation completed",
      );
    }
  });

  api.post(
    "/api/work-items/:workItemId/attachments",
    {
      bodyLimit: MAX_WORK_ITEM_ATTACHMENT_SIZE_BYTES,
      config: { rateLimit: { max: 10, timeWindow: 60_000 } },
    },
    async (request, reply) =>
      options.runMutationExclusive(async () => {
      const headers = mutationHeaders(request);
      const workItemId = requiredParam(request, "workItemId");
      const fileName = uploadFileName(request);
      const contentType = uploadContentType(request);
      if (!Buffer.isBuffer(request.body)) {
        throw new ApiInputError("Attachment body must use application/octet-stream.");
      }
      const bytes = request.body;
      if (bytes.byteLength > MAX_WORK_ITEM_ATTACHMENT_SIZE_BYTES) {
        return reply.code(413).send({
          error: {
            code: "PAYLOAD_TOO_LARGE",
            message: "Attachment exceeds the 25 MiB file limit.",
          },
        });
      }

      const attachmentId = attachmentIdFor(
        workItemId,
        headers.actorId,
        headers.idempotencyKey,
      );
      const storageKey = AttachmentBlobStore.storageKeyFor(attachmentId);
      const sha256 = createHash("sha256").update(bytes).digest("hex");
      const command: DomainCommand = {
        type: "INTERNAL_ADD_WORK_ITEM_ATTACHMENT_METADATA",
        actorId: headers.actorId,
        input: {
          id: attachmentId,
          workItemId,
          fileName,
          contentType,
          sizeBytes: bytes.byteLength,
          sha256,
          storageKey,
        },
      };

      const before = await options.store.read();
      const existing = attachmentFrom(before.state, workItemId, attachmentId);
      // A new upload must never allocate blob storage for a request that is
      // already known to be stale. Existing metadata is allowed through so an
      // ambiguous network retry can still be replayed idempotently.
      if (!existing && before.revision !== headers.expectedRevision) {
        return sendMutationConflict(
          reply,
          "revision-conflict",
          before,
          options.replaceState,
        );
      }
      if (!existing) {
        // Fail obvious permission, task, quota and metadata validation before
        // creating bytes. The transactional mutation repeats this check.
        applyDomainCommand(before.state, command);
      }

      try {
        await options.blobStore.write(storageKey, bytes, sha256);
      } catch (error) {
        if (error instanceof AttachmentBlobError && error.code === "BLOB_CONFLICT") {
          return reply.code(409).send({
            error: {
              code: "ATTACHMENT_BLOB_CONFLICT",
              message: "This idempotency key already belongs to different file bytes.",
            },
          });
        }
        throw error;
      }

      let result;
      try {
        result = await options.store.applyMutation({
          requestId: receiptId("create", headers.actorId, headers.idempotencyKey),
          requestHash: mutationHash({
            operation: "create",
            actorId: headers.actorId,
            attachmentId,
            workItemId,
            fileName,
            contentType,
            sizeBytes: bytes.byteLength,
            sha256,
          }),
          expectedRevision: headers.expectedRevision,
          apply: (state) => applyDomainCommand(state, command),
        });
      } catch (error) {
        await options.blobStore.markForGc(storageKey).catch(() => undefined);
        throw error;
      }

      if (result.kind === "revision-conflict" || result.kind === "request-id-conflict") {
        await options.blobStore.markForGc(storageKey).catch(() => undefined);
        return sendMutationConflict(
          reply,
          result.kind,
          result.snapshot,
          options.replaceState,
        );
      }
      const attachment = attachmentFrom(result.snapshot.state, workItemId, attachmentId);
      if (!attachment) {
        await options.blobStore.markForGc(storageKey).catch(() => undefined);
        return reply.code(409).send({
          error: {
            code: "IDEMPOTENCY_RESULT_GONE",
            message: "The original idempotent upload result no longer exists.",
          },
          ...snapshotResponse(result.snapshot, options.replaceState),
        });
      }
      if (result.kind === "replayed") reply.header("Idempotency-Replayed", "true");
      return {
        ...snapshotResponse(result.snapshot, options.replaceState),
        attachment,
      };
      }),
  );

  api.get(
    "/api/work-items/:workItemId/attachments/:attachmentId/content",
    async (request, reply) => {
      const actorId = requiredHeader(request, "x-inf-actor-id");
      const workItemId = requiredParam(request, "workItemId");
      const attachmentId = requiredParam(request, "attachmentId");
      const snapshot = await options.store.read();
      assertCanReadAttachment(snapshot.state, actorId, workItemId);
      const attachment = attachmentFrom(snapshot.state, workItemId, attachmentId);
      if (!attachment) {
        throw new DomainError("NOT_FOUND", "Attachment was not found.", {
          attachmentId,
          workItemId,
        });
      }
      try {
        const stream = await options.blobStore.openReadStream(
          attachment.storageKey,
          attachment.sizeBytes,
          attachment.sha256,
        );
        return reply
          .header("Cache-Control", "no-store")
          .header("Content-Disposition", contentDisposition(attachment.fileName))
          .header("Content-Length", String(attachment.sizeBytes))
          .header("Content-Security-Policy", "sandbox")
          .header("Content-Type", "application/octet-stream")
          .header("X-Content-Type-Options", "nosniff")
          .send(stream);
      } catch (error) {
        if (
          error instanceof AttachmentBlobError &&
          (error.code === "BLOB_MISSING" || error.code === "BLOB_CORRUPTED")
        ) {
          return reply.code(410).send({
            error: {
              code: "ATTACHMENT_BYTES_UNAVAILABLE",
              message: "Attachment metadata exists, but its bytes are unavailable.",
            },
          });
        }
        throw error;
      }
    },
  );

  api.delete(
    "/api/work-items/:workItemId/attachments/:attachmentId",
    async (request, reply) =>
      options.runMutationExclusive(async () => {
      const headers = mutationHeaders(request);
      const workItemId = requiredParam(request, "workItemId");
      const attachmentId = requiredParam(request, "attachmentId");
      const before = await options.store.read();
      const attachment = attachmentFrom(before.state, workItemId, attachmentId);
      const command: DomainCommand = {
        type: "INTERNAL_DELETE_WORK_ITEM_ATTACHMENT_METADATA",
        actorId: headers.actorId,
        attachmentId,
      };
      if (attachment) applyDomainCommand(before.state, command);

      const result = await options.store.applyMutation({
        requestId: receiptId("delete", headers.actorId, headers.idempotencyKey),
        requestHash: mutationHash({
          operation: "delete",
          actorId: headers.actorId,
          attachmentId,
          workItemId,
        }),
        expectedRevision: headers.expectedRevision,
        apply: (state) => {
          const current = attachmentFrom(state, workItemId, attachmentId);
          if (!current) {
            throw new DomainError("NOT_FOUND", "Attachment was not found.", {
              attachmentId,
              workItemId,
            });
          }
          return applyDomainCommand(state, command);
        },
      });
      if (result.kind === "revision-conflict" || result.kind === "request-id-conflict") {
        return sendMutationConflict(
          reply,
          result.kind,
          result.snapshot,
          options.replaceState,
        );
      }

      const storageKey = attachment?.storageKey ?? (() => {
        try {
          return AttachmentBlobStore.storageKeyFor(attachmentId);
        } catch {
          return undefined;
        }
      })();
      if (storageKey) {
        await options.blobStore.markForGc(storageKey).catch((error: unknown) => {
          api.log.error(
            { err: error, attachmentId },
            "Attachment metadata was deleted but blob retention marking failed",
          );
        });
      }
      if (result.kind === "replayed") reply.header("Idempotency-Replayed", "true");
      return snapshotResponse(result.snapshot, options.replaceState);
      }),
  );
}
