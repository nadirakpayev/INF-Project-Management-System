import AlertTriangle from "lucide-react/dist/esm/icons/triangle-alert.mjs";
import DatabaseBackup from "lucide-react/dist/esm/icons/database-backup.mjs";
import Download from "lucide-react/dist/esm/icons/download.mjs";
import FileCheck2 from "lucide-react/dist/esm/icons/file-check-2.mjs";
import Upload from "lucide-react/dist/esm/icons/upload.mjs";
import { useRef, useState, type ChangeEvent } from "react";

import { Button } from "../../components/ui/Button";
import { Modal } from "../../components/ui/Modal";
import type { ActionResult } from "../../domain/action-result";
import { DOMAIN_SCHEMA_VERSION, type DomainState } from "../../domain/types";
import type {
  DomainImportPreview,
  RepositoryRecoveryInfo,
} from "../../data/repository";

interface ImportCandidate {
  fileName: string;
  preview: DomainImportPreview;
  raw: string;
}

interface DataManagementDialogProps {
  allowImport?: boolean;
  onDismiss: () => void;
  onDismissRecovery: () => void;
  onExportData: () => string;
  onImportData: (raw: string) => ActionResult;
  onImported: () => void;
  onPreviewImport: (raw: string) => DomainImportPreview | undefined;
  recovery?: RepositoryRecoveryInfo;
  state: DomainState;
}

function downloadText(fileName: string, contents: string): void {
  const blob = new Blob([contents], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function exportFileName(): string {
  const now = new Date();
  const date = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
  return `inf-project-backup-${date}.json`;
}

function formatSavedAt(value?: string): string {
  if (!value) return "Дата сохранения не указана";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Дата сохранения не распознана";
  return new Intl.DateTimeFormat("ru", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function DataManagementDialog({
  allowImport = true,
  onDismiss,
  onDismissRecovery,
  onExportData,
  onImportData,
  onImported,
  onPreviewImport,
  recovery,
  state,
}: DataManagementDialogProps) {
  const [candidate, setCandidate] = useState<ImportCandidate>();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const hasAttachments = state.workItemAttachments.length > 0;

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const raw = await file.text();
    const preview = onPreviewImport(raw);
    if (!preview) {
      setCandidate(undefined);
      event.target.value = "";
      return;
    }
    setCandidate({ fileName: file.name, preview, raw });
  }

  async function handleImport() {
    if (
      !candidate ||
      !allowImport ||
      hasAttachments ||
      !(await onImportData(candidate.raw))
    ) return;
    onImported();
    onDismiss();
  }

  return (
    <Modal
      open
      size="lg"
      title="Данные и резервные копии"
      description="Экспортируйте локальную рабочую область или проверьте файл перед заменой текущих данных."
      onDismiss={onDismiss}
      footer={
        <>
          <Button variant="ghost" onClick={onDismiss}>
            Закрыть
          </Button>
          <Button
            variant="primary"
            disabled={!candidate || !allowImport || hasAttachments}
            onClick={handleImport}
          >
            <Upload size={16} aria-hidden="true" />
            Импортировать проверенный файл
          </Button>
        </>
      }
    >
      <div className="data-management">
        {recovery ? (
          <section className="data-recovery" role="alert">
            <AlertTriangle size={21} aria-hidden="true" />
            <div>
              <h3>Приложение восстановило демо-данные</h3>
              <p>
                Предыдущее локальное состояние не прошло проверку: {recovery.reason}
                . Исходный payload сохранен отдельно и доступен для скачивания.
              </p>
              <div className="data-management__actions">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    downloadText("inf-project-corrupt-backup.json", recovery.rawData)
                  }
                >
                  <Download size={15} aria-hidden="true" />
                  Скачать исходную копию
                </Button>
                <Button size="sm" variant="ghost" onClick={onDismissRecovery}>
                  Скрыть предупреждение
                </Button>
              </div>
            </div>
          </section>
        ) : null}

        <section className="data-management__section">
          <div className="data-management__section-copy">
            <span className="data-management__icon">
              <DatabaseBackup size={20} aria-hidden="true" />
            </span>
            <div>
              <h3>Текущее состояние</h3>
              <p>Полная копия проектов, задач, комментариев и истории действий.</p>
            </div>
          </div>
          <dl className="data-management__summary">
            <div>
              <dt>Проекты</dt>
              <dd>{state.projects.length}</dd>
            </div>
            <div>
              <dt>Задачи</dt>
              <dd>{state.workItems.length}</dd>
            </div>
            <div>
              <dt>Комментарии</dt>
              <dd>{state.comments.length}</dd>
            </div>
            <div>
              <dt>События</dt>
              <dd>{state.activityEvents.length}</dd>
            </div>
            <div>
              <dt>Вложения</dt>
              <dd>{state.workItemAttachments.length}</dd>
            </div>
          </dl>
          <Button
            variant="secondary"
            disabled={hasAttachments}
            onClick={() => {
              if (!hasAttachments) downloadText(exportFileName(), onExportData());
            }}
          >
            <Download size={16} aria-hidden="true" />
            Скачать JSON-копию
          </Button>
          {hasAttachments ? (
            <p className="data-management__hint" role="status">
              JSON-копия недоступна, пока в задачах есть вложения: обычный JSON не
              содержит бинарные файлы. Пакетный экспорт появится в следующем этапе
              развития резервных копий.
            </p>
          ) : null}
        </section>

        <section className="data-management__section">
          <div className="data-management__section-copy">
            <span className="data-management__icon">
              <Upload size={20} aria-hidden="true" />
            </span>
            <div>
              <h3>Импорт из JSON</h3>
              <p>
                Файл сначала проверяется. Перед заменой система автоматически сохранит
                текущее состояние в локальный backup.
              </p>
            </div>
          </div>

          <label className="data-management__file">
            <Upload size={16} aria-hidden="true" />
            <span>{candidate ? "Выбрать другой файл" : "Выбрать JSON-файл"}</span>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              disabled={!allowImport || hasAttachments}
              onChange={handleFileChange}
            />
          </label>

          {hasAttachments ? (
            <p className="data-management__hint">
              Импорт JSON заблокирован, чтобы не потерять существующие бинарные
              вложения.
            </p>
          ) : !allowImport ? (
            <p className="data-management__hint">
              Импорт с заменой общих данных отключён до появления авторизации и резервного копирования.
            </p>
          ) : candidate ? (
            <div className="data-import-preview" aria-live="polite">
              <FileCheck2 size={20} aria-hidden="true" />
              <div>
                <strong>{candidate.fileName}</strong>
                <span>
                  Проверен · {formatSavedAt(candidate.preview.savedAt)} · {candidate.preview.summary.projects} проектов · {candidate.preview.summary.workItems} задач
                </span>
              </div>
            </div>
          ) : (
            <p className="data-management__hint">
              Экспорт использует schema v{DOMAIN_SCHEMA_VERSION}. При импорте валидные
              schema v1–v4 и ранний raw state безопасно мигрируют без потери
              существующих данных.
            </p>
          )}
        </section>
      </div>
    </Modal>
  );
}
