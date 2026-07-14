import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import { createSeedState, SEED_IDS } from "../src/data/seed";
import { buildApp } from "./app";
import { AttachmentBlobStore } from "./attachment-blob-store";
import { InMemorySharedStateStore } from "./shared-state-store";

const apps: ReturnType<typeof buildApp>[] = [];
const roots: string[] = [];

async function createTestApp() {
  const root = await mkdtemp(join(tmpdir(), "inf-attachment-api-"));
  roots.push(root);
  const store = new InMemorySharedStateStore(
    createSeedState(new Date("2026-07-14T00:00:00.000Z")),
  );
  const app = buildApp({ attachmentStorageRoot: root, store });
  apps.push(app);
  await app.ready();
  return { app, root, store };
}

function mutationHeaders(actorId: string, revision: number, key: string) {
  return {
    "content-type": "application/octet-stream",
    "idempotency-key": key,
    "x-inf-actor-id": actorId,
    "x-inf-expected-revision": String(revision),
  };
}

afterEach(async () => {
  await Promise.all(apps.splice(0).map((app) => app.close()));
  await Promise.all(roots.splice(0).map((root) => rm(root, { force: true, recursive: true })));
});

describe("attachment API", () => {
  it("uploads idempotently, downloads as a safe attachment, and retains bytes after metadata deletion", async () => {
    const { app } = await createTestApp();
    const bytes = Buffer.from("pilot feedback");
    const uploadUrl =
      "/api/work-items/work-item-pm-2/attachments?filename=" +
      encodeURIComponent("Отзыв.txt");
    const headers = {
      ...mutationHeaders(SEED_IDS.users.alina, 0, "upload-feedback"),
      "x-inf-content-type": "text/plain",
    };

    const upload = await app.inject({
      method: "POST",
      url: uploadUrl,
      headers,
      payload: bytes,
    });
    expect(upload.statusCode).toBe(200);
    expect(upload.json()).toMatchObject({
      revision: 1,
      attachment: {
        workItemId: "work-item-pm-2",
        uploaderId: SEED_IDS.users.alina,
        fileName: "Отзыв.txt",
        contentType: "text/plain",
        sizeBytes: bytes.length,
      },
      state: { workItemAttachments: [{ fileName: "Отзыв.txt" }] },
    });
    const attachmentId = upload.json().attachment.id as string;

    const replay = await app.inject({
      method: "POST",
      url: uploadUrl,
      headers,
      payload: bytes,
    });
    expect(replay.statusCode).toBe(200);
    expect(replay.headers["idempotency-replayed"]).toBe("true");
    expect(replay.json().revision).toBe(1);

    const download = await app.inject({
      method: "GET",
      url: `/api/work-items/work-item-pm-2/attachments/${attachmentId}/content`,
      headers: { "x-inf-actor-id": SEED_IDS.users.olga },
    });
    expect(download.statusCode).toBe(200);
    expect(download.rawPayload).toEqual(bytes);
    expect(download.headers["content-type"]).toBe("application/octet-stream");
    expect(download.headers["content-disposition"]).toContain("attachment;");
    expect(download.headers["content-disposition"]).toContain("filename*=UTF-8''");
    expect(download.headers["x-content-type-options"]).toBe("nosniff");
    expect(download.headers["content-security-policy"]).toBe("sandbox");
    expect(download.headers["cache-control"]).toBe("no-store");

    const deleted = await app.inject({
      method: "DELETE",
      url: `/api/work-items/work-item-pm-2/attachments/${attachmentId}`,
      headers: mutationHeaders(SEED_IDS.users.alina, 1, "delete-feedback"),
    });
    expect(deleted.statusCode).toBe(200);
    expect(deleted.json()).toMatchObject({
      revision: 2,
      state: { workItemAttachments: [] },
    });
    const afterDelete = await app.inject({
      method: "GET",
      url: `/api/work-items/work-item-pm-2/attachments/${attachmentId}/content`,
      headers: { "x-inf-actor-id": SEED_IDS.users.alina },
    });
    expect(afterDelete.statusCode).toBe(404);
  });

  it("rejects unsafe filenames, non-editors, and reused keys with different bytes", async () => {
    const { app } = await createTestApp();
    const viewerUpload = await app.inject({
      method: "POST",
      url: "/api/work-items/work-item-pm-2/attachments?filename=file.txt",
      headers: mutationHeaders(SEED_IDS.users.olga, 0, "viewer-upload"),
      payload: Buffer.from("x"),
    });
    expect(viewerUpload.statusCode).toBe(403);

    const unsafe = await app.inject({
      method: "POST",
      url: "/api/work-items/work-item-pm-2/attachments?filename=..%2Fsecret",
      headers: mutationHeaders(SEED_IDS.users.alina, 0, "unsafe-name"),
      payload: Buffer.from("x"),
    });
    expect(unsafe.statusCode).toBe(400);

    const url = "/api/work-items/work-item-pm-2/attachments?filename=file.txt";
    const headers = mutationHeaders(SEED_IDS.users.alina, 0, "same-key");
    const first = await app.inject({
      method: "POST",
      url,
      headers,
      payload: Buffer.from("first"),
    });
    expect(first.statusCode).toBe(200);
    const conflicting = await app.inject({
      method: "POST",
      url,
      headers,
      payload: Buffer.from("second"),
    });
    expect(conflicting.statusCode).toBe(409);
    expect(conflicting.json()).toMatchObject({
      error: { code: "ATTACHMENT_BLOB_CONFLICT" },
    });
  });

  it("returns a bounded revision conflict without persisting metadata or blob bytes", async () => {
    const { app, root, store } = await createTestApp();
    const response = await app.inject({
      method: "POST",
      url: "/api/work-items/work-item-pm-2/attachments?filename=file.txt",
      headers: mutationHeaders(SEED_IDS.users.alina, 99, "stale-upload"),
      payload: Buffer.from("stale"),
    });
    expect(response.statusCode).toBe(409);
    expect(response.json()).toMatchObject({
      error: { code: "REVISION_CONFLICT" },
      revision: 0,
    });
    expect((await store.read()).state.workItemAttachments).toEqual([]);
    const blobs = new AttachmentBlobStore(root);
    await blobs.initialize();
    expect(await blobs.reconcile(new Set())).toMatchObject({
      missing: [],
      orphanedMarked: 0,
    });
  });

  it("serializes concurrent uploads so losing CAS requests never allocate orphan blobs", async () => {
    const { app, root, store } = await createTestApp();
    const [first, second] = await Promise.all([
      app.inject({
        method: "POST",
        url: "/api/work-items/work-item-pm-2/attachments?filename=first.txt",
        headers: mutationHeaders(SEED_IDS.users.alina, 0, "concurrent-first"),
        payload: Buffer.from("first"),
      }),
      app.inject({
        method: "POST",
        url: "/api/work-items/work-item-pm-2/attachments?filename=second.txt",
        headers: mutationHeaders(SEED_IDS.users.alina, 0, "concurrent-second"),
        payload: Buffer.from("second"),
      }),
    ]);

    expect([first.statusCode, second.statusCode].toSorted()).toEqual([200, 409]);
    const snapshot = await store.read();
    expect(snapshot.state.workItemAttachments).toHaveLength(1);
    const blobs = new AttachmentBlobStore(root);
    await blobs.initialize();
    expect(
      await blobs.reconcile(
        new Set(
          snapshot.state.workItemAttachments.map(
            (attachment) => attachment.storageKey,
          ),
        ),
      ),
    ).toMatchObject({ missing: [], orphanedMarked: 0 });
  });

  it("reports missing retained bytes without serving metadata as content", async () => {
    const { app, root } = await createTestApp();
    const upload = await app.inject({
      method: "POST",
      url: "/api/work-items/work-item-pm-2/attachments?filename=file.txt",
      headers: mutationHeaders(SEED_IDS.users.alina, 0, "missing-bytes"),
      payload: Buffer.from("bytes"),
    });
    expect(upload.statusCode).toBe(200);
    const attachment = upload.json().attachment as { id: string; storageKey: string };
    const blobs = new AttachmentBlobStore(root);
    await blobs.initialize();
    await blobs.removeNewBlob(attachment.storageKey);

    const response = await app.inject({
      method: "GET",
      url: `/api/work-items/work-item-pm-2/attachments/${attachment.id}/content`,
      headers: { "x-inf-actor-id": SEED_IDS.users.alina },
    });
    expect(response.statusCode).toBe(410);
    expect(response.json()).toEqual({
      error: {
        code: "ATTACHMENT_BYTES_UNAVAILABLE",
        message: "Attachment metadata exists, but its bytes are unavailable.",
      },
    });
  });

  it("does not expose internal blob metadata commands through the generic endpoint", async () => {
    const { app } = await createTestApp();
    const response = await app.inject({
      method: "POST",
      url: "/api/commands",
      payload: {
        requestId: "bypass-attachment-adapter",
        expectedRevision: 0,
        commands: [
          {
            type: "INTERNAL_ADD_WORK_ITEM_ATTACHMENT_METADATA",
            actorId: SEED_IDS.users.alina,
            input: {
              id: "att-00000000000000000000000000000000",
              workItemId: "work-item-pm-2",
              fileName: "missing.txt",
              contentType: "text/plain",
              sizeBytes: 1,
              sha256: "0".repeat(64),
              storageKey: "blobs/00/att-00000000000000000000000000000000.blob",
            },
          },
        ],
      },
    });
    expect(response.statusCode).toBe(400);
  });
});
