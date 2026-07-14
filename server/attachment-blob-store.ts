import { constants, type ReadStream } from "node:fs";
import {
  link,
  lstat,
  mkdir,
  open,
  readdir,
  readFile,
  realpath,
  rm,
  unlink,
  writeFile,
} from "node:fs/promises";
import { dirname, relative, resolve, sep } from "node:path";
import { createHash, randomUUID } from "node:crypto";
import { platform } from "node:os";

const STORAGE_KEY_PATTERN = /^blobs\/[a-f0-9]{2}\/att-[a-f0-9]{32}\.blob$/;
const GC_MARKER_PATTERN = /^[a-f0-9]{64}\.json$/;

export const DEFAULT_ATTACHMENT_RETENTION_HOURS = 24 * 7;

interface GcMarker {
  storageKey: string;
  deleteAfter: string;
}

export interface BlobWriteResult {
  created: boolean;
}

export interface AttachmentBlobReconcileResult {
  expiredDeleted: number;
  missing: string[];
  orphanedMarked: number;
}

export class AttachmentBlobError extends Error {
  readonly code:
    | "INVALID_STORAGE_KEY"
    | "UNSAFE_STORAGE_ROOT"
    | "BLOB_CONFLICT"
    | "BLOB_MISSING"
    | "BLOB_CORRUPTED";

  constructor(
    code: AttachmentBlobError["code"],
    message: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "AttachmentBlobError";
    this.code = code;
  }
}

function isMissing(error: unknown): boolean {
  return (
    error !== null &&
    typeof error === "object" &&
    "code" in error &&
    error.code === "ENOENT"
  );
}

function isAlreadyExists(error: unknown): boolean {
  return (
    error !== null &&
    typeof error === "object" &&
    "code" in error &&
    error.code === "EEXIST"
  );
}

function isWithin(parent: string, candidate: string): boolean {
  const child = relative(parent, candidate);
  return child === "" || (!child.startsWith(`..${sep}`) && child !== "..");
}

async function sha256File(filePath: string): Promise<{ sha256: string; size: number }> {
  const handle = await open(
    filePath,
    constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0),
  );
  try {
    const stat = await handle.stat();
    if (!stat.isFile()) {
      throw new AttachmentBlobError("BLOB_CONFLICT", "Attachment blob is not a regular file.");
    }
    const bytes = await handle.readFile();
    return {
      sha256: createHash("sha256").update(bytes).digest("hex"),
      size: stat.size,
    };
  } finally {
    await handle.close();
  }
}

async function syncDirectory(directory: string): Promise<void> {
  // Windows does not support opening a directory handle through fs.open in the
  // same way Linux does. PREPROD is Linux, where syncing the parent directory
  // makes the newly linked blob durable across a host/power failure.
  if (platform() === "win32") return;
  const handle = await open(
    directory,
    constants.O_RDONLY | (constants.O_DIRECTORY ?? 0),
  );
  try {
    await handle.sync();
  } finally {
    await handle.close();
  }
}

/**
 * Filesystem adapter for attachment bytes. Metadata remains in DomainState;
 * callers must persist metadata only after write() has completed.
 */
export class AttachmentBlobStore {
  private readonly configuredRoot: string;
  private readonly retentionMs: number;
  private root = "";
  private blobsRoot = "";
  private gcRoot = "";

  constructor(root: string, retentionHours = DEFAULT_ATTACHMENT_RETENTION_HOURS) {
    this.configuredRoot = resolve(root);
    if (!Number.isSafeInteger(retentionHours) || retentionHours < 1) {
      throw new Error("Attachment retention hours must be a positive integer.");
    }
    this.retentionMs = retentionHours * 60 * 60 * 1_000;
  }

  static storageKeyFor(attachmentId: string): string {
    if (!/^att-[a-f0-9]{32}$/.test(attachmentId)) {
      throw new AttachmentBlobError(
        "INVALID_STORAGE_KEY",
        "Attachment id cannot be converted to a storage key.",
      );
    }
    return `blobs/${attachmentId.slice(4, 6)}/${attachmentId}.blob`;
  }

  async initialize(): Promise<void> {
    await mkdir(this.configuredRoot, { recursive: true, mode: 0o700 });
    const rootStat = await lstat(this.configuredRoot);
    if (rootStat.isSymbolicLink() || !rootStat.isDirectory()) {
      throw new AttachmentBlobError(
        "UNSAFE_STORAGE_ROOT",
        "Attachment storage root must be a real directory.",
      );
    }
    this.root = await realpath(this.configuredRoot);
    this.blobsRoot = await this.ensureDirectory("blobs");
    this.gcRoot = await this.ensureDirectory(".gc");
  }

  async write(
    storageKey: string,
    bytes: Buffer,
    expectedSha256: string,
  ): Promise<BlobWriteResult> {
    if (!STORAGE_KEY_PATTERN.test(storageKey)) {
      throw new AttachmentBlobError("INVALID_STORAGE_KEY", "Attachment storage key is invalid.");
    }
    const actualSha256 = createHash("sha256").update(bytes).digest("hex");
    if (actualSha256 !== expectedSha256) {
      throw new AttachmentBlobError(
        "BLOB_CONFLICT",
        "Attachment bytes do not match their expected digest.",
      );
    }
    const target = await this.resolveBlobPath(storageKey, true);
    const temporary = resolve(dirname(target), `.upload-${randomUUID()}.tmp`);
    if (!isWithin(this.root, temporary)) {
      throw new AttachmentBlobError("INVALID_STORAGE_KEY", "Temporary blob path escaped its root.");
    }

    const handle = await open(
      temporary,
      constants.O_WRONLY |
        constants.O_CREAT |
        constants.O_EXCL |
        (constants.O_NOFOLLOW ?? 0),
      0o600,
    );
    try {
      await handle.writeFile(bytes);
      await handle.sync();
    } finally {
      await handle.close();
    }

    try {
      await link(temporary, target);
      await unlink(temporary);
      await syncDirectory(dirname(target));
      return { created: true };
    } catch (error) {
      await rm(temporary, { force: true });
      if (!isAlreadyExists(error)) throw error;
      const existing = await sha256File(target);
      if (existing.size !== bytes.byteLength || existing.sha256 !== expectedSha256) {
        throw new AttachmentBlobError(
          "BLOB_CONFLICT",
          "The idempotent attachment key already contains different bytes.",
        );
      }
      return { created: false };
    }
  }

  async removeNewBlob(storageKey: string): Promise<void> {
    const target = await this.resolveBlobPath(storageKey, false);
    await rm(target, { force: true });
  }

  async openReadStream(
    storageKey: string,
    expectedSize?: number,
    expectedSha256?: string,
  ): Promise<ReadStream> {
    const target = await this.resolveBlobPath(storageKey, false);
    try {
      if (expectedSize !== undefined || expectedSha256 !== undefined) {
        const actual = await sha256File(target);
        if (
          (expectedSize !== undefined && actual.size !== expectedSize) ||
          (expectedSha256 !== undefined && actual.sha256 !== expectedSha256)
        ) {
          throw new AttachmentBlobError(
            "BLOB_CORRUPTED",
            "Attachment bytes do not match their persisted metadata.",
          );
        }
      }
      const handle = await open(
        target,
        constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0),
      );
      const stat = await handle.stat();
      if (!stat.isFile()) {
        await handle.close();
        throw new AttachmentBlobError("BLOB_MISSING", "Attachment bytes are unavailable.");
      }
      return handle.createReadStream({ autoClose: true });
    } catch (error) {
      if (isMissing(error)) {
        throw new AttachmentBlobError("BLOB_MISSING", "Attachment bytes are unavailable.", {
          cause: error,
        });
      }
      throw error;
    }
  }

  async markForGc(storageKey: string, now = new Date()): Promise<void> {
    await this.resolveBlobPath(storageKey, false);
    const marker: GcMarker = {
      storageKey,
      deleteAfter: new Date(now.getTime() + this.retentionMs).toISOString(),
    };
    await this.writeMarker(marker);
  }

  async reconcile(
    knownStorageKeys: ReadonlySet<string>,
    now = new Date(),
  ): Promise<AttachmentBlobReconcileResult> {
    const result: AttachmentBlobReconcileResult = {
      expiredDeleted: 0,
      missing: [],
      orphanedMarked: 0,
    };
    const files = await this.listBlobFiles(this.blobsRoot);
    const existingKeys = new Set<string>();
    for (const filePath of files) {
      const key = relative(this.root, filePath).split(sep).join("/");
      if (!STORAGE_KEY_PATTERN.test(key)) continue;
      existingKeys.add(key);
      if (!knownStorageKeys.has(key) && !(await this.hasMarker(key))) {
        await this.writeMarker({
          storageKey: key,
          deleteAfter: new Date(now.getTime() + this.retentionMs).toISOString(),
        });
        result.orphanedMarked += 1;
      }
    }
    for (const key of knownStorageKeys) {
      if (!STORAGE_KEY_PATTERN.test(key) || !existingKeys.has(key)) {
        result.missing.push(key);
      }
    }

    for (const name of await readdir(this.gcRoot)) {
      if (!GC_MARKER_PATTERN.test(name)) continue;
      const markerPath = resolve(this.gcRoot, name);
      try {
        const marker = JSON.parse(await readFile(markerPath, "utf8")) as Partial<GcMarker>;
        if (
          typeof marker.storageKey !== "string" ||
          !STORAGE_KEY_PATTERN.test(marker.storageKey) ||
          typeof marker.deleteAfter !== "string"
        ) {
          continue;
        }
        const deleteAfter = Date.parse(marker.deleteAfter);
        if (!Number.isFinite(deleteAfter) || deleteAfter > now.getTime()) continue;
        if (knownStorageKeys.has(marker.storageKey)) {
          await rm(markerPath, { force: true });
          continue;
        }
        const target = await this.resolveBlobPath(marker.storageKey, false);
        await rm(target, { force: true });
        await rm(markerPath, { force: true });
        result.expiredDeleted += 1;
      } catch (error) {
        if (!isMissing(error)) throw error;
      }
    }
    return result;
  }

  private async ensureDirectory(relativePath: string): Promise<string> {
    const candidate = resolve(this.root, relativePath);
    if (!isWithin(this.root, candidate)) {
      throw new AttachmentBlobError("UNSAFE_STORAGE_ROOT", "Attachment directory escaped its root.");
    }
    await mkdir(candidate, { recursive: true, mode: 0o700 });
    const stat = await lstat(candidate);
    if (stat.isSymbolicLink() || !stat.isDirectory()) {
      throw new AttachmentBlobError(
        "UNSAFE_STORAGE_ROOT",
        "Attachment storage contains an unsafe directory.",
      );
    }
    const canonical = await realpath(candidate);
    if (!isWithin(this.root, canonical)) {
      throw new AttachmentBlobError("UNSAFE_STORAGE_ROOT", "Attachment directory escaped its root.");
    }
    return canonical;
  }

  private async resolveBlobPath(storageKey: string, createParent: boolean): Promise<string> {
    if (!STORAGE_KEY_PATTERN.test(storageKey)) {
      throw new AttachmentBlobError("INVALID_STORAGE_KEY", "Attachment storage key is invalid.");
    }
    const prefix = storageKey.split("/")[1];
    const parent = createParent
      ? await this.ensureDirectory(`blobs/${prefix}`)
      : resolve(this.blobsRoot, prefix);
    if (!createParent) {
      try {
        const stat = await lstat(parent);
        if (stat.isSymbolicLink() || !stat.isDirectory()) {
          throw new AttachmentBlobError(
            "UNSAFE_STORAGE_ROOT",
            "Attachment blob directory is unsafe.",
          );
        }
        const canonical = await realpath(parent);
        if (!isWithin(this.blobsRoot, canonical)) {
          throw new AttachmentBlobError("UNSAFE_STORAGE_ROOT", "Attachment blob escaped its root.");
        }
      } catch (error) {
        if (!isMissing(error)) throw error;
      }
    }
    const target = resolve(parent, storageKey.split("/")[2]);
    if (!isWithin(this.blobsRoot, target)) {
      throw new AttachmentBlobError("INVALID_STORAGE_KEY", "Attachment blob escaped its root.");
    }
    try {
      const stat = await lstat(target);
      if (stat.isSymbolicLink() || !stat.isFile()) {
        throw new AttachmentBlobError("UNSAFE_STORAGE_ROOT", "Attachment blob path is unsafe.");
      }
    } catch (error) {
      if (!isMissing(error)) throw error;
    }
    return target;
  }

  private markerName(storageKey: string): string {
    return `${createHash("sha256").update(storageKey).digest("hex")}.json`;
  }

  private async hasMarker(storageKey: string): Promise<boolean> {
    try {
      const stat = await lstat(resolve(this.gcRoot, this.markerName(storageKey)));
      return stat.isFile() && !stat.isSymbolicLink();
    } catch (error) {
      if (isMissing(error)) return false;
      throw error;
    }
  }

  private async writeMarker(marker: GcMarker): Promise<void> {
    const markerPath = resolve(this.gcRoot, this.markerName(marker.storageKey));
    const temporary = resolve(this.gcRoot, `.marker-${randomUUID()}.tmp`);
    await writeFile(temporary, JSON.stringify(marker), {
      encoding: "utf8",
      flag: "wx",
      mode: 0o600,
    });
    try {
      await rm(markerPath, { force: true });
      await link(temporary, markerPath);
    } finally {
      await rm(temporary, { force: true });
    }
  }

  private async listBlobFiles(directory: string): Promise<string[]> {
    const result: string[] = [];
    for (const entry of await readdir(directory, { withFileTypes: true })) {
      const path = resolve(directory, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        result.push(...(await this.listBlobFiles(path)));
      } else if (entry.isFile()) {
        result.push(path);
      }
    }
    return result;
  }
}
