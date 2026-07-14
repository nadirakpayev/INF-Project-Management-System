import { createHash } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { afterEach, describe, expect, it } from "vitest";

import {
  AttachmentBlobError,
  AttachmentBlobStore,
} from "./attachment-blob-store";

const roots: string[] = [];

async function createStore(retentionHours = 168): Promise<AttachmentBlobStore> {
  const root = await mkdtemp(join(tmpdir(), "inf-attachments-"));
  roots.push(root);
  const store = new AttachmentBlobStore(root, retentionHours);
  await store.initialize();
  return store;
}

afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { force: true, recursive: true })));
});

describe("AttachmentBlobStore", () => {
  it("atomically writes and idempotently reuses only identical bytes", async () => {
    const store = await createStore();
    const id = "att-0123456789abcdef0123456789abcdef";
    const key = AttachmentBlobStore.storageKeyFor(id);
    const bytes = Buffer.from("release attachment");
    const digest = createHash("sha256").update(bytes).digest("hex");

    await expect(store.write(key, bytes, digest)).resolves.toEqual({ created: true });
    await expect(store.write(key, bytes, digest)).resolves.toEqual({ created: false });
    await expect(
      store.write(key, Buffer.from("different"), digest),
    ).rejects.toMatchObject({ code: "BLOB_CONFLICT" });

    const stream = await store.openReadStream(key);
    const chunks: Buffer[] = [];
    for await (const chunk of stream) chunks.push(Buffer.from(chunk));
    expect(Buffer.concat(chunks)).toEqual(bytes);
  });

  it("rejects traversal and malformed storage keys", async () => {
    const store = await createStore();
    await expect(
      store.write("../../outside", Buffer.from("x"), "0".repeat(64)),
    ).rejects.toMatchObject({
      code: "INVALID_STORAGE_KEY",
    });
    expect(() => AttachmentBlobStore.storageKeyFor("../escape")).toThrow(
      AttachmentBlobError,
    );
  });

  it("marks orphans and removes retained blobs only after their deadline", async () => {
    const store = await createStore(1);
    const id = "att-fedcba9876543210fedcba9876543210";
    const key = AttachmentBlobStore.storageKeyFor(id);
    const bytes = Buffer.from("retained");
    const digest = createHash("sha256").update(bytes).digest("hex");
    await store.write(key, bytes, digest);

    const now = new Date("2026-07-14T00:00:00.000Z");
    await expect(store.reconcile(new Set(), now)).resolves.toMatchObject({
      orphanedMarked: 1,
      expiredDeleted: 0,
    });
    await expect(
      store.reconcile(new Set(), new Date("2026-07-14T00:59:59.000Z")),
    ).resolves.toMatchObject({ expiredDeleted: 0 });
    await expect(
      store.reconcile(new Set(), new Date("2026-07-14T01:00:00.000Z")),
    ).resolves.toMatchObject({ expiredDeleted: 1 });
    await expect(store.openReadStream(key)).rejects.toMatchObject({
      code: "BLOB_MISSING",
    });
  });

  it("reports metadata records whose bytes are missing", async () => {
    const store = await createStore();
    const key = AttachmentBlobStore.storageKeyFor(
      "att-11111111111111111111111111111111",
    );
    await expect(store.reconcile(new Set([key]))).resolves.toEqual({
      expiredDeleted: 0,
      missing: [key],
      orphanedMarked: 0,
    });
  });
});
