import { useCallback, useRef, useState } from "react";

import { LocalStorageDomainRepository } from "../data/local-storage-repository";
import { applyDomainCommand, type DomainCommand } from "../domain/commands";
import { DomainError } from "../domain/errors";
import type { DomainState } from "../domain/types";
import type { DomainImportPreview } from "../data/repository";

export interface AppNotice {
  id: number;
  message: string;
  tone: "info" | "success" | "warning" | "danger";
}

const repository = new LocalStorageDomainRepository();
const initialLoad = repository.load();

function errorMessage(error: unknown): string {
  if (error instanceof DomainError || error instanceof Error) {
    return error.message;
  }
  return "Не удалось выполнить действие.";
}

export function useDomainStore() {
  const stateRef = useRef<DomainState>(initialLoad.state);
  const [state, setState] = useState<DomainState>(initialLoad.state);
  const [notice, setNotice] = useState<AppNotice | undefined>(() =>
    initialLoad.warning
      ? { id: 1, message: initialLoad.warning, tone: "warning" }
      : undefined,
  );
  const [recovery, setRecovery] = useState(initialLoad.recovery);
  const noticeId = useRef(1);

  const showNotice = useCallback(
    (message: string, tone: AppNotice["tone"] = "info") => {
      noticeId.current += 1;
      setNotice({ id: noticeId.current, message, tone });
    },
    [],
  );

  const execute = useCallback(
    (command: DomainCommand, successMessage?: string): boolean => {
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
    [showNotice],
  );

  const executeMany = useCallback(
    (commands: DomainCommand[], successMessage?: string): boolean => {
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
    [showNotice],
  );

  const reset = useCallback(() => {
    const result = repository.reset();
    stateRef.current = result.state;
    setState(result.state);
    setRecovery(undefined);
    showNotice(result.warning ?? "Демо-данные восстановлены.", result.warning ? "warning" : "success");
  }, [showNotice]);

  const exportData = useCallback((): string => {
    return repository.exportState(stateRef.current);
  }, []);

  const previewImport = useCallback(
    (raw: string): DomainImportPreview | undefined => {
      try {
        return repository.previewImport(raw);
      } catch (error) {
        showNotice(`Файл не прошел проверку: ${errorMessage(error)}`, "danger");
        return undefined;
      }
    },
    [showNotice],
  );

  const importData = useCallback(
    (raw: string): boolean => {
      try {
        const result = repository.importState(raw, stateRef.current);
        stateRef.current = result.state;
        setState(result.state);
        setRecovery(undefined);
        showNotice(
          result.warning ?? "Данные импортированы. Предыдущее состояние сохранено в backup.",
          result.warning ? "warning" : "success",
        );
        return true;
      } catch (error) {
        showNotice(`Импорт отменен: ${errorMessage(error)}`, "danger");
        return false;
      }
    },
    [showNotice],
  );

  return {
    dismissNotice: () => setNotice(undefined),
    execute,
    executeMany,
    exportData,
    importData,
    notice,
    previewImport,
    recovery,
    reset,
    dismissRecovery: () => setRecovery(undefined),
    showNotice,
    state,
  };
}
