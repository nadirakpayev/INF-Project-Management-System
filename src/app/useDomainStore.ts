import { useCallback, useEffect, useRef, useState } from "react";

import { LocalStorageDomainRepository } from "../data/local-storage-repository";
import {
  AttachmentBlobRepository,
  computeAttachmentSha256,
} from "../data/attachment-blob-repository";
import type { DomainImportPreview } from "../data/repository";
import {
  SharedStateApi,
  SharedStateApiError,
  type SharedStateSnapshot,
} from "../data/shared-state-api";
import { createSeedState } from "../data/seed";
import { applyDomainCommand, type DomainCommand } from "../domain/commands";
import { DomainError } from "../domain/errors";
import {
  MAX_WORK_ITEM_ATTACHMENTS,
  MAX_WORK_ITEM_ATTACHMENT_SIZE_BYTES,
  MAX_WORK_ITEM_ATTACHMENTS_SIZE_BYTES,
  type DomainState,
  type EntityId,
  type WorkItemAttachment,
} from "../domain/types";
import {
  loadCurrentUserPreference,
  saveCurrentUserPreference,
} from "./current-user-preference";

export interface AppNotice {
  id: number;
  message: string;
  tone: "info" | "success" | "warning" | "danger";
}

export type DataMode = "LOCAL" | "SHARED";
export type SyncStatus = "LOCAL" | "CONNECTING" | "SYNCING" | "ONLINE" | "OFFLINE";

const dataMode: DataMode = import.meta.env.VITE_DATA_MODE === "shared" ? "SHARED" : "LOCAL";
const repository = new LocalStorageDomainRepository();
const attachmentBlobRepository = new AttachmentBlobRepository();
const localInitialLoad = dataMode === "LOCAL" ? repository.load() : undefined;
const initialState =
  dataMode === "SHARED" ? createSeedState() : localInitialLoad!.state;
const initialPreferredUserId =
  dataMode === "SHARED" ? loadCurrentUserPreference() : undefined;
const initialBrowserState =
  dataMode === "SHARED"
    ? withBrowserCurrentUser(initialState, initialPreferredUserId)
    : initialState;
const sharedApi = new SharedStateApi({ baseUrl: import.meta.env.VITE_API_BASE_URL });

function errorMessage(error: unknown): string {
  if (error instanceof DomainError || error instanceof Error) {
    return error.message;
  }
  return "Не удалось выполнить действие.";
}

function isActiveWorkspaceUser(state: DomainState, userId: EntityId | undefined): boolean {
  if (!userId) return false;
  return Boolean(
    state.users.some((user) => user.id === userId && user.status === "ACTIVE") &&
      state.workspaceMembers.some((member) => member.userId === userId),
  );
}

function withBrowserCurrentUser(
  state: DomainState,
  preferredUserId: EntityId | undefined,
): DomainState {
  const currentUserId = isActiveWorkspaceUser(state, preferredUserId)
    ? preferredUserId!
    : isActiveWorkspaceUser(state, state.currentUserId)
      ? state.currentUserId
      : state.users.find(
          (user) =>
            user.status === "ACTIVE" &&
            state.workspaceMembers.some((member) => member.userId === user.id),
        )?.id;

  if (!currentUserId) {
    throw new Error("В общей рабочей области нет активного пользователя.");
  }
  return state.currentUserId === currentUserId ? state : { ...state, currentUserId };
}

function createRequestId(): string {
  return globalThis.crypto?.randomUUID?.() ??
    `request-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function downloadBlob(fileName: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

export function useDomainStore() {
  const preferredUserIdRef = useRef<EntityId | undefined>(initialPreferredUserId);
  const stateRef = useRef<DomainState>(initialBrowserState);
  const revisionRef = useRef(-1);
  const pendingMutationsRef = useRef(0);
  const mutationQueueRef = useRef<Promise<boolean>>(Promise.resolve(true));
  const inFlightIntentsRef = useRef(new Map<string, Promise<boolean>>());
  const ambiguousIntentsRef = useRef(
    new Map<string, { expectedRevision: number; requestId: string }>(),
  );
  const sharedSyncPausedRef = useRef(false);
  const connectionFailedRef = useRef(false);
  const [state, setState] = useState<DomainState>(initialBrowserState);
  const [notice, setNotice] = useState<AppNotice | undefined>(() =>
    dataMode === "LOCAL" && localInitialLoad?.warning
      ? { id: 1, message: localInitialLoad.warning, tone: "warning" }
      : undefined,
  );
  const [recovery, setRecovery] = useState(
    dataMode === "LOCAL" ? localInitialLoad?.recovery : undefined,
  );
  const [isReady, setIsReady] = useState(dataMode === "LOCAL");
  const [syncStatus, setSyncStatus] = useState<SyncStatus>(
    dataMode === "LOCAL" ? "LOCAL" : "CONNECTING",
  );
  const [canReplaceSharedState, setCanReplaceSharedState] = useState(false);
  const noticeId = useRef(1);

  const showNotice = useCallback(
    (message: string, tone: AppNotice["tone"] = "info") => {
      noticeId.current += 1;
      setNotice({ id: noticeId.current, message, tone });
    },
    [],
  );

  const applySnapshot = useCallback((snapshot: SharedStateSnapshot): boolean => {
    if (snapshot.revision < revisionRef.current) return false;
    const next = withBrowserCurrentUser(snapshot.state, preferredUserIdRef.current);
    preferredUserIdRef.current = next.currentUserId;
    saveCurrentUserPreference(next.currentUserId);
    revisionRef.current = snapshot.revision;
    stateRef.current = next;
    setState(next);
    setCanReplaceSharedState(snapshot.capabilities.replaceState);
    setIsReady(true);
    return true;
  }, []);

  const refreshSharedState = useCallback(
    async (signal?: AbortSignal, announceRecovery = true): Promise<boolean> => {
      try {
        const snapshot = await sharedApi.getState(signal);
        if (sharedSyncPausedRef.current && revisionRef.current >= 0) {
          return false;
        }
        applySnapshot(snapshot);
        setSyncStatus(pendingMutationsRef.current > 0 ? "SYNCING" : "ONLINE");
        if (connectionFailedRef.current && announceRecovery) {
          showNotice("Соединение восстановлено.", "success");
        }
        connectionFailedRef.current = false;
        return true;
      } catch (error) {
        if (signal?.aborted) return false;
        setSyncStatus("OFFLINE");
        if (!connectionFailedRef.current) {
          showNotice(errorMessage(error), "danger");
        }
        connectionFailedRef.current = true;
        return false;
      }
    },
    [applySnapshot, showNotice],
  );

  useEffect(() => {
    if (dataMode !== "SHARED") return;
    const controller = new AbortController();
    const initialRefresh = window.setTimeout(() => {
      void refreshSharedState(controller.signal, false);
    }, 0);

    const interval = window.setInterval(() => {
      if (
        document.visibilityState === "visible" &&
        !sharedSyncPausedRef.current &&
        pendingMutationsRef.current === 0
      ) {
        void refreshSharedState(undefined, true);
      }
    }, 5_000);

    return () => {
      controller.abort();
      window.clearTimeout(initialRefresh);
      window.clearInterval(interval);
    };
  }, [refreshSharedState]);

  const setSharedSyncPaused = useCallback(
    (paused: boolean) => {
      if (sharedSyncPausedRef.current === paused) return;
      sharedSyncPausedRef.current = paused;
      if (
        !paused &&
        dataMode === "SHARED" &&
        pendingMutationsRef.current === 0
      ) {
        void refreshSharedState(undefined, true);
      }
    },
    [refreshSharedState],
  );

  const runSharedMutation = useCallback(
    (
      operation: (expectedRevision: number, requestId: string) => Promise<SharedStateSnapshot>,
      successMessage?: string,
      intentKey?: string,
    ): Promise<boolean> => {
      if (intentKey) {
        const existing = inFlightIntentsRef.current.get(intentKey);
        if (existing) return existing;
      }

      const run = async (): Promise<boolean> => {
        if (revisionRef.current < 0) {
          showNotice("Общие данные ещё не загружены. Дождитесь соединения с сервером.", "warning");
          return false;
        }

        pendingMutationsRef.current += 1;
        setSyncStatus("SYNCING");
        const transportIdentity =
          (intentKey ? ambiguousIntentsRef.current.get(intentKey) : undefined) ?? {
            expectedRevision: revisionRef.current,
            requestId: createRequestId(),
          };
        try {
          let snapshot: SharedStateSnapshot;
          try {
            snapshot = await operation(
              transportIdentity.expectedRevision,
              transportIdentity.requestId,
            );
          } catch (error) {
            if (!(error instanceof SharedStateApiError) || error.status !== 0) {
              throw error;
            }
            snapshot = await operation(
              transportIdentity.expectedRevision,
              transportIdentity.requestId,
            );
          }
          if (intentKey) ambiguousIntentsRef.current.delete(intentKey);
          applySnapshot(snapshot);
          connectionFailedRef.current = false;
          if (successMessage) showNotice(successMessage, "success");
          return true;
        } catch (error) {
          if (intentKey) {
            if (error instanceof SharedStateApiError && error.status === 0) {
              ambiguousIntentsRef.current.set(intentKey, transportIdentity);
            } else {
              ambiguousIntentsRef.current.delete(intentKey);
            }
          }
          const isRevisionConflict =
            error instanceof SharedStateApiError &&
            error.status === 409 &&
            error.code === "REVISION_CONFLICT";
          if (isRevisionConflict && error.snapshot) {
            applySnapshot(error.snapshot);
          } else if (!isRevisionConflict) {
            await refreshSharedState(undefined, false);
          }

          const message =
            isRevisionConflict
              ? "Данные изменил другой участник. Актуальная версия загружена — проверьте форму и повторите действие."
              : errorMessage(error);
          showNotice(message, isRevisionConflict ? "warning" : "danger");
          return false;
        } finally {
          pendingMutationsRef.current -= 1;
          setSyncStatus(connectionFailedRef.current ? "OFFLINE" : "ONLINE");
        }
      };

      const queued = mutationQueueRef.current.then(run, run);
      mutationQueueRef.current = queued;
      if (!intentKey) return queued;

      const tracked = queued.finally(() => {
        if (inFlightIntentsRef.current.get(intentKey) === tracked) {
          inFlightIntentsRef.current.delete(intentKey);
        }
      });
      inFlightIntentsRef.current.set(intentKey, tracked);
      return tracked;
    },
    [applySnapshot, refreshSharedState, showNotice],
  );

  const execute = useCallback(
    async (command: DomainCommand, successMessage?: string): Promise<boolean> => {
      if (command.type === "SET_CURRENT_USER") {
        try {
          const next = applyDomainCommand(stateRef.current, command);
          stateRef.current = next;
          setState(next);
          if (dataMode === "SHARED") {
            preferredUserIdRef.current = command.userId;
            saveCurrentUserPreference(command.userId);
          } else {
            const saveResult = repository.save(next);
            if (saveResult.warning) showNotice(saveResult.warning, "warning");
          }
          if (successMessage) showNotice(successMessage, "success");
          return true;
        } catch (error) {
          showNotice(errorMessage(error), "danger");
          return false;
        }
      }

      if (dataMode === "SHARED") {
        return runSharedMutation(
          (expectedRevision, requestId) =>
            sharedApi.executeCommands([command], expectedRevision, requestId),
          successMessage,
          `command:${JSON.stringify(command)}`,
        );
      }

      try {
        const next = applyDomainCommand(stateRef.current, command);
        stateRef.current = next;
        setState(next);
        const saveResult = repository.save(next);
        if (saveResult.warning) {
          showNotice(saveResult.warning, "warning");
        } else if (successMessage) {
          showNotice(successMessage, "success");
        }
        return true;
      } catch (error) {
        showNotice(errorMessage(error), "danger");
        return false;
      }
    },
    [runSharedMutation, showNotice],
  );

  const executeMany = useCallback(
    async (commands: DomainCommand[], successMessage?: string): Promise<boolean> => {
      if (commands.some((command) => command.type === "SET_CURRENT_USER")) {
        showNotice("Переключение демо-пользователя нельзя объединять с другими действиями.", "danger");
        return false;
      }

      if (dataMode === "SHARED") {
        return runSharedMutation(
          (expectedRevision, requestId) =>
            sharedApi.executeCommands(commands, expectedRevision, requestId),
          successMessage,
          `commands:${JSON.stringify(commands)}`,
        );
      }

      try {
        const next = commands.reduce(
          (current, command) => applyDomainCommand(current, command),
          stateRef.current,
        );
        stateRef.current = next;
        setState(next);
        const saveResult = repository.save(next);
        if (saveResult.warning) {
          showNotice(saveResult.warning, "warning");
        } else if (successMessage) {
          showNotice(successMessage, "success");
        }
        return true;
      } catch (error) {
        showNotice(errorMessage(error), "danger");
        return false;
      }
    },
    [runSharedMutation, showNotice],
  );

  const reset = useCallback(async (): Promise<boolean> => {
    if (dataMode === "SHARED") {
      if (!canReplaceSharedState) {
        showNotice("Сброс общих данных отключён.", "warning");
        return false;
      }
      return runSharedMutation(
        () => sharedApi.replaceState(createSeedState()),
        "Демо-данные восстановлены.",
      );
    }

    const result = repository.reset();
    stateRef.current = result.state;
    setState(result.state);
    setRecovery(undefined);
    showNotice(
      result.warning ?? "Демо-данные восстановлены.",
      result.warning ? "warning" : "success",
    );
    return true;
  }, [canReplaceSharedState, runSharedMutation, showNotice]);

  const exportData = useCallback((): string => {
    if (stateRef.current.workItemAttachments.length > 0) {
      showNotice(
        "JSON-экспорт недоступен, пока в задачах есть бинарные вложения.",
        "warning",
      );
      return "";
    }
    return repository.exportState(stateRef.current);
  }, [showNotice]);

  const previewImport = useCallback(
    (raw: string): DomainImportPreview | undefined => {
      try {
        const preview = repository.previewImport(raw);
        if (preview.state.workItemAttachments.length > 0) {
          showNotice(
            "Этот JSON содержит метаданные вложений без самих файлов. Импорт отменён.",
            "warning",
          );
          return undefined;
        }
        return preview;
      } catch (error) {
        showNotice(`Файл не прошёл проверку: ${errorMessage(error)}`, "danger");
        return undefined;
      }
    },
    [showNotice],
  );

  const importData = useCallback(
    async (raw: string): Promise<boolean> => {
      if (stateRef.current.workItemAttachments.length > 0) {
        showNotice(
          "Импорт JSON заблокирован, чтобы не потерять существующие вложения.",
          "warning",
        );
        return false;
      }
      if (dataMode === "SHARED") {
        if (!canReplaceSharedState) {
          showNotice("Импорт с заменой общих данных отключён.", "warning");
          return false;
        }
        try {
          const preview = repository.previewImport(raw);
          if (preview.state.workItemAttachments.length > 0) {
            showNotice(
              "Импорт JSON с метаданными вложений без файлов не поддерживается.",
              "warning",
            );
            return false;
          }
          return runSharedMutation(
            () => sharedApi.replaceState(preview.state),
            "Общие данные импортированы.",
          );
        } catch (error) {
          showNotice(`Импорт отменён: ${errorMessage(error)}`, "danger");
          return false;
        }
      }

      try {
        const preview = repository.previewImport(raw);
        if (preview.state.workItemAttachments.length > 0) {
          showNotice(
            "Импорт JSON с метаданными вложений без файлов не поддерживается.",
            "warning",
          );
          return false;
        }
        const result = repository.importState(raw, stateRef.current);
        stateRef.current = result.state;
        setState(result.state);
        setRecovery(undefined);
        showNotice(
          result.warning ??
            "Данные импортированы. Предыдущее состояние сохранено в backup.",
          result.warning ? "warning" : "success",
        );
        return true;
      } catch (error) {
        showNotice(`Импорт отменён: ${errorMessage(error)}`, "danger");
        return false;
      }
    },
    [canReplaceSharedState, runSharedMutation, showNotice],
  );

  const uploadAttachment = useCallback(
    async (
      workItemId: EntityId,
      actorId: EntityId,
      file: File,
    ): Promise<boolean> => {
      const existing = stateRef.current.workItemAttachments.filter(
        (attachment) => attachment.workItemId === workItemId,
      );
      const existingBytes = existing.reduce(
        (total, attachment) => total + attachment.sizeBytes,
        0,
      );
      if (file.size <= 0 || file.size > MAX_WORK_ITEM_ATTACHMENT_SIZE_BYTES) {
        showNotice("Размер вложения должен быть от 1 байта до 25 МиБ.", "warning");
        return false;
      }
      if (
        existing.length >= MAX_WORK_ITEM_ATTACHMENTS ||
        existingBytes + file.size > MAX_WORK_ITEM_ATTACHMENTS_SIZE_BYTES
      ) {
        showNotice(
          "Для задачи превышён лимит: 20 файлов или 200 МиБ суммарно.",
          "warning",
        );
        return false;
      }

      if (dataMode === "SHARED") {
        return runSharedMutation(
          (expectedRevision, requestId) =>
            sharedApi.uploadWorkItemAttachment(
              workItemId,
              actorId,
              file,
              expectedRevision,
              requestId,
            ),
          `Вложение «${file.name}» добавлено.`,
          `attachment:add:${workItemId}:${file.name}:${file.size}:${file.lastModified}`,
        );
      }

      const identifier = `attachment-${createRequestId()}`;
      const storageKey = identifier;
      try {
        const sha256 = await computeAttachmentSha256(file);
        await attachmentBlobRepository.put(storageKey, file);
        const saved = await execute(
          {
            type: "INTERNAL_ADD_WORK_ITEM_ATTACHMENT_METADATA",
            actorId,
            input: {
              id: identifier,
              contentType: file.type || "application/octet-stream",
              fileName: file.name,
              sha256,
              sizeBytes: file.size,
              storageKey,
              workItemId,
            },
          },
          `Вложение «${file.name}» добавлено.`,
        );
        if (!saved) await attachmentBlobRepository.delete(storageKey);
        return saved;
      } catch (error) {
        try {
          await attachmentBlobRepository.delete(storageKey);
        } catch {
          // An inaccessible orphan is harmless and can be removed by a future GC pass.
        }
        showNotice(errorMessage(error), "danger");
        return false;
      }
    },
    [execute, runSharedMutation, showNotice],
  );

  const downloadAttachment = useCallback(
    async (attachment: WorkItemAttachment): Promise<boolean> => {
      try {
        const blob =
          dataMode === "SHARED"
            ? await sharedApi.downloadWorkItemAttachment(
                attachment.workItemId,
                attachment.id,
                stateRef.current.currentUserId,
              )
            : await attachmentBlobRepository.get(attachment.storageKey);
        if (!blob) {
          throw new Error("Файл вложения не найден в хранилище.");
        }
        const sha256 = await computeAttachmentSha256(blob);
        if (sha256 !== attachment.sha256) {
          throw new Error("Проверка целостности вложения не пройдена.");
        }
        downloadBlob(attachment.fileName, blob);
        return true;
      } catch (error) {
        showNotice(errorMessage(error), "danger");
        return false;
      }
    },
    [showNotice],
  );

  const deleteAttachment = useCallback(
    async (
      attachment: WorkItemAttachment,
      actorId: EntityId,
    ): Promise<boolean> => {
      if (dataMode === "SHARED") {
        return runSharedMutation(
          (expectedRevision, requestId) =>
            sharedApi.deleteWorkItemAttachment(
              attachment.workItemId,
              attachment.id,
              actorId,
              expectedRevision,
              requestId,
            ),
          `Вложение «${attachment.fileName}» удалено.`,
          `attachment:delete:${attachment.id}`,
        );
      }

      const deleted = await execute(
        {
          type: "INTERNAL_DELETE_WORK_ITEM_ATTACHMENT_METADATA",
          actorId,
          attachmentId: attachment.id,
        },
        `Вложение «${attachment.fileName}» удалено.`,
      );
      if (!deleted) return false;
      try {
        await attachmentBlobRepository.delete(attachment.storageKey);
      } catch {
        showNotice(
          "Метаданные удалены; локальный файл будет очищен позднее.",
          "warning",
        );
      }
      return true;
    },
    [execute, runSharedMutation, showNotice],
  );

  return {
    canReplaceSharedState,
    dataMode,
    dismissNotice: () => setNotice(undefined),
    dismissRecovery: () => setRecovery(undefined),
    deleteAttachment,
    downloadAttachment,
    execute,
    executeMany,
    exportData,
    importData,
    isReady,
    notice,
    previewImport,
    recovery,
    reset,
    setSharedSyncPaused,
    showNotice,
    state,
    syncStatus,
    uploadAttachment,
  };
}
