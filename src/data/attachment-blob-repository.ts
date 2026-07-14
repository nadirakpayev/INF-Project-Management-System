const ATTACHMENT_DATABASE_NAME = "inf-project-attachments";
const ATTACHMENT_DATABASE_VERSION = 1;
const ATTACHMENT_STORE_NAME = "blobs";
const STORAGE_KEY_PATTERN = /^[a-z0-9][a-z0-9_-]{0,127}$/i;

interface StoredAttachmentBlob {
  blob: Blob;
  storageKey: string;
}
export function assertAttachmentStorageKey(storageKey: string): void {
  if (!STORAGE_KEY_PATTERN.test(storageKey)) {
    throw new Error("Некорректный ключ хранилища вложения.");
  }
}

export async function computeAttachmentSha256(blob: Blob): Promise<string> {
  if (!globalThis.crypto?.subtle) {
    throw new Error("Браузер не поддерживает проверку SHA-256.");
  }
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    await blob.arrayBuffer(),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

function requestResult<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    request.addEventListener("success", () => resolve(request.result), {
      once: true,
    });
    request.addEventListener(
      "error",
      () => reject(request.error ?? new Error("Операция IndexedDB завершилась ошибкой.")),
      { once: true },
    );
  });
}

function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    transaction.addEventListener("complete", () => resolve(), { once: true });
    transaction.addEventListener(
      "abort",
      () => reject(transaction.error ?? new Error("Транзакция IndexedDB отменена.")),
      { once: true },
    );
    transaction.addEventListener(
      "error",
      () => reject(transaction.error ?? new Error("Транзакция IndexedDB завершилась ошибкой.")),
      { once: true },
    );
  });
}

export class AttachmentBlobRepository {
  private databasePromise?: Promise<IDBDatabase>;

  constructor(
    private readonly indexedDb: IDBFactory | undefined = globalThis.indexedDB,
    private readonly databaseName = ATTACHMENT_DATABASE_NAME,
  ) {}

  async put(storageKey: string, blob: Blob): Promise<void> {
    assertAttachmentStorageKey(storageKey);
    const database = await this.open();
    const transaction = database.transaction(ATTACHMENT_STORE_NAME, "readwrite");
    transaction.objectStore(ATTACHMENT_STORE_NAME).put({ blob, storageKey });
    await transactionDone(transaction);
  }

  async get(storageKey: string): Promise<Blob | undefined> {
    assertAttachmentStorageKey(storageKey);
    const database = await this.open();
    const transaction = database.transaction(ATTACHMENT_STORE_NAME, "readonly");
    const record = await requestResult(
      transaction
        .objectStore(ATTACHMENT_STORE_NAME)
        .get(storageKey) as IDBRequest<StoredAttachmentBlob | undefined>,
    );
    await transactionDone(transaction);
    return record?.blob;
  }

  async delete(storageKey: string): Promise<void> {
    assertAttachmentStorageKey(storageKey);
    const database = await this.open();
    const transaction = database.transaction(ATTACHMENT_STORE_NAME, "readwrite");
    transaction.objectStore(ATTACHMENT_STORE_NAME).delete(storageKey);
    await transactionDone(transaction);
  }

  private open(): Promise<IDBDatabase> {
    if (!this.indexedDb) {
      return Promise.reject(
        new Error("Локальное хранилище вложений недоступно в этом браузере."),
      );
    }
    this.databasePromise ??= new Promise<IDBDatabase>((resolve, reject) => {
      const request = this.indexedDb!.open(
        this.databaseName,
        ATTACHMENT_DATABASE_VERSION,
      );
      request.addEventListener(
        "upgradeneeded",
        () => {
          const database = request.result;
          if (!database.objectStoreNames.contains(ATTACHMENT_STORE_NAME)) {
            database.createObjectStore(ATTACHMENT_STORE_NAME, {
              keyPath: "storageKey",
            });
          }
        },
        { once: true },
      );
      request.addEventListener("success", () => resolve(request.result), {
        once: true,
      });
      request.addEventListener(
        "error",
        () =>
          reject(
            request.error ??
              new Error("Не удалось открыть локальное хранилище вложений."),
          ),
        { once: true },
      );
      request.addEventListener(
        "blocked",
        () => reject(new Error("Обновление хранилища вложений заблокировано.")),
        { once: true },
      );
    });
    return this.databasePromise;
  }
}
