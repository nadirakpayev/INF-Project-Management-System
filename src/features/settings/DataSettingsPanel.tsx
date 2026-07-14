import AlertTriangle from "lucide-react/dist/esm/icons/triangle-alert.mjs";
import DatabaseBackup from "lucide-react/dist/esm/icons/database-backup.mjs";
import Download from "lucide-react/dist/esm/icons/download.mjs";
import FileJson from "lucide-react/dist/esm/icons/file-json.mjs";
import Info from "lucide-react/dist/esm/icons/info.mjs";
import RotateCcw from "lucide-react/dist/esm/icons/rotate-ccw.mjs";
import Upload from "lucide-react/dist/esm/icons/upload.mjs";
import { useState } from "react";

import { Button } from "../../components/ui/Button";
import { Modal } from "../../components/ui/Modal";
import { DOMAIN_SCHEMA_VERSION } from "../../domain/types";

export interface SettingsDataSummary {
  activityEvents: number;
  comments: number;
  projects: number;
  schemaVersion?: number;
  users: number;
  workItems: number;
  worklogs: number;
}

export interface DataSettingsPanelProps {
  canReplaceData?: boolean;
  canManage: boolean;
  dataSummary: SettingsDataSummary;
  hasRecovery?: boolean;
  onOpenDataManagement: () => void;
  onResetDemo: () => void;
  sharedMode?: boolean;
}

export function DataSettingsPanel({
  canReplaceData = true,
  canManage,
  dataSummary,
  hasRecovery = false,
  onOpenDataManagement,
  onResetDemo,
  sharedMode = false,
}: DataSettingsPanelProps) {
  const [resetOpen, setResetOpen] = useState(false);

  return (
    <section className="settings-panel settings-data" aria-labelledby="settings-data-title">
      <header className="settings-panel__header">
        <div>
          <h1 id="settings-data-title">Данные</h1>
          <p>
            {sharedMode
              ? "Общие данные рабочей области и экспорт текущего состояния."
              : "Резервные копии, импорт и восстановление локальной рабочей области."}
          </p>
        </div>
      </header>

      {hasRecovery ? (
        <div className="settings-data__recovery" role="alert">
          <AlertTriangle size={20} aria-hidden="true" />
          <div>
            <strong>Есть сохранённая копия повреждённых данных</strong>
            <span>
              Откройте управление данными, чтобы скачать исходный файл или скрыть
              предупреждение.
            </span>
          </div>
          <Button
            size="sm"
            variant="secondary"
            disabled={!canManage}
            onClick={onOpenDataManagement}
          >
            Открыть
          </Button>
        </div>
      ) : null}

      <section className="settings-data__section">
        <div className="settings-data__section-heading">
          <span className="settings-data__icon" aria-hidden="true">
            <DatabaseBackup size={20} />
          </span>
          <div>
            <h2>Текущее состояние</h2>
            <p>Сводка данных, которые войдут в полную JSON-копию.</p>
          </div>
          <span className="settings-data__schema">
            Schema v{dataSummary.schemaVersion ?? DOMAIN_SCHEMA_VERSION}
          </span>
        </div>
        <dl className="settings-data__summary">
          <div>
            <dt>Пользователи</dt>
            <dd>{dataSummary.users}</dd>
          </div>
          <div>
            <dt>Проекты</dt>
            <dd>{dataSummary.projects}</dd>
          </div>
          <div>
            <dt>Задачи</dt>
            <dd>{dataSummary.workItems}</dd>
          </div>
          <div>
            <dt>Записи времени</dt>
            <dd>{dataSummary.worklogs}</dd>
          </div>
          <div>
            <dt>Комментарии</dt>
            <dd>{dataSummary.comments}</dd>
          </div>
          <div>
            <dt>События</dt>
            <dd>{dataSummary.activityEvents}</dd>
          </div>
        </dl>
      </section>

      <div className="settings-data__actions-grid">
        <article>
          <span className="settings-data__icon" aria-hidden="true">
            <Download size={20} />
          </span>
          <div>
            <h2>Экспорт</h2>
            <p>Скачайте полную копию проектов, задач, пользователей и истории.</p>
          </div>
          <Button
            variant="secondary"
            disabled={!canManage}
            onClick={onOpenDataManagement}
          >
            <FileJson size={16} aria-hidden="true" />
            Скачать JSON-копию
          </Button>
        </article>
        <article>
          <span className="settings-data__icon" aria-hidden="true">
            <Upload size={20} />
          </span>
          <div>
            <h2>Импорт</h2>
            <p>Проверьте JSON-файл перед безопасной заменой текущих данных.</p>
          </div>
          <Button
            variant="secondary"
            disabled={!canManage || (sharedMode && !canReplaceData)}
            onClick={onOpenDataManagement}
          >
            <Upload size={16} aria-hidden="true" />
            Выбрать файл
          </Button>
        </article>
      </div>

      <section className="settings-data__danger-zone">
        <div>
          <h2>Сбросить демо-данные</h2>
          <p>
            Текущее локальное состояние будет заменено исходным набором данных.
            Экспортируйте копию, если хотите сохранить изменения.
          </p>
        </div>
        <Button
          variant="danger"
          disabled={!canManage || !canReplaceData}
          onClick={() => setResetOpen(true)}
        >
          <RotateCcw size={16} aria-hidden="true" />
          Сбросить данные
        </Button>
      </section>

      <div className="settings-data__notice" role="note">
        <Info size={19} aria-hidden="true" />
        <span>
          {sharedMode
            ? "Данные хранятся централизованно в PostgreSQL. Импорт и сброс отключены для защиты общей рабочей области."
            : "Данные хранятся локально в этом браузере. Импорт автоматически создаёт резервную копию текущего состояния."}
        </span>
      </div>

      {resetOpen ? (
        <Modal
          open
          size="sm"
          title="Сбросить демо-данные?"
          description="Это действие заменит текущее локальное состояние."
          onDismiss={() => setResetOpen(false)}
          footer={
            <>
              <Button variant="ghost" onClick={() => setResetOpen(false)}>
                Отменить
              </Button>
              <Button
                variant="danger"
                onClick={() => {
                  setResetOpen(false);
                  onResetDemo();
                }}
              >
                <RotateCcw size={16} aria-hidden="true" />
                Сбросить данные
              </Button>
            </>
          }
        >
          <p className="settings-data__reset-copy">
            Проекты, задачи, записи времени и настройки пользователей вернутся к
            исходному демо-состоянию.
          </p>
        </Modal>
      ) : null}
    </section>
  );
}
