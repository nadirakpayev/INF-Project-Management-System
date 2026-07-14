import { describe, expect, it } from "vitest";

import {
  assertAttachmentStorageKey,
  computeAttachmentSha256,
} from "./attachment-blob-repository";

describe("attachment blob repository primitives", () => {
  it("accepts opaque storage keys and rejects traversal-like values", () => {
    expect(() => assertAttachmentStorageKey("attachment-7_a9")).not.toThrow();
    expect(() => assertAttachmentStorageKey("../secret")).toThrow();
    expect(() => assertAttachmentStorageKey("folder/file")).toThrow();
    expect(() => assertAttachmentStorageKey("")).toThrow();
  });

  it("computes a stable SHA-256 digest for local attachment bytes", async () => {
    await expect(
      computeAttachmentSha256(new Blob(["INF attachment"])),
    ).resolves.toBe(
      "01ba0ef9df253b0239548fbed8c19c93f254e38962e4e2c67b33df515a946fd2",
    );
  });
});
