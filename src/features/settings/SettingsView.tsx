import Building2 from "lucide-react/dist/esm/icons/building-2.mjs";
import Database from "lucide-react/dist/esm/icons/database.mjs";
import Info from "lucide-react/dist/esm/icons/info.mjs";
import Settings from "lucide-react/dist/esm/icons/settings.mjs";
import ShieldCheck from "lucide-react/dist/esm/icons/shield-check.mjs";
import Users from "lucide-react/dist/esm/icons/users.mjs";
import { useState, type FormEvent, type ReactNode } from "react";

import { Button } from "../../components/ui/Button";
import { TextField } from "../../components/ui/TextField";
import type { ActionResult } from "../../domain/action-result";
import type { EntityId, UserStatus, Workspace, WorkspaceRole } from "../../domain/types";
import {
  DataSettingsPanel,
  type SettingsDataSummary,
} from "./DataSettingsPanel";
import { RoleAccessPanel } from "./RoleAccessPanel";
import {
  UserManagementPanel,
  type UserManagementPanelProps,
} from "./UserManagementPanel";
import type { SettingsUserRecord, UserDialogValues } from "./UserDialog";

import "./settings.css";

const SETTINGS_TABS = ["WORKSPACE", "USERS", "ROLES", "DATA"] as const;
export type SettingsTab = (typeof SETTINGS_TABS)[number];

export interface WorkspaceSettingsValues {
  name: string;
  slug: string;
}

export interface SettingsViewProps {
  canReplaceData?: boolean;
  canManage: boolean;
  currentUserId: EntityId;
  dataSummary: SettingsDataSummary;
  defaultTab?: SettingsTab;
  hasRecovery?: boolean;
  onAddUser: UserManagementPanelProps["onAddUser"];
  onOpenDataManagement: () => void;
  onResetDemo: () => void;
  onSaveWorkspace?: (values: WorkspaceSettingsValues) => void;
  onSetUserRole: (userId: EntityId, role: WorkspaceRole) => ActionResult;
  onSetUserStatus: (userId: EntityId, status: UserStatus) => ActionResult;
  onUpdateUser: (userId: EntityId, values: UserDialogValues) => ActionResult;
  users: readonly SettingsUserRecord[];
  workspace: Workspace;
  sharedMode?: boolean;
}

const TAB_COPY: Record<SettingsTab, { icon: ReactNode; label: string }> = {
  WORKSPACE: { label: "Рабочая область", icon: <Building2 size={19} /> },
  USERS: { label: "Пользователи", icon: <Users size={19} /> },
  ROLES: { label: "Роли и доступ", icon: <ShieldCheck size={19} /> },
  DATA: { label: "Данные", icon: <Database size={19} /> },
};

interface WorkspacePanelProps {
  canManage: boolean;
  onSave?: (values: WorkspaceSettingsValues) => void;
  workspace: Workspace;
}

function WorkspacePanel({ canManage, onSave, workspace }: WorkspacePanelProps) {
  const [name, setName] = useState(workspace.name);
  const [slug, setSlug] = useState(workspace.slug);
  const [error, setError] = useState<string>();
  const effectiveCanEdit = canManage && Boolean(onSave);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const normalizedName = name.trim();
    const normalizedSlug = slug.trim().toLocaleLowerCase();
    if (!normalizedName || !normalizedSlug) {
      setError("Заполните название и идентификатор рабочей области.");
      return;
    }
    setError(undefined);
    onSave?.({ name: normalizedName, slug: normalizedSlug });
  }

  return (
    <section className="settings-panel settings-workspace" aria-labelledby="settings-workspace-title">
      <header className="settings-panel__header">
        <div>
          <h1 id="settings-workspace-title">Рабочая область</h1>
          <p>Основные сведения и идентификатор пространства команды.</p>
        </div>
      </header>

      <form className="settings-workspace__form" onSubmit={handleSubmit}>
        <div className="settings-workspace__mark" aria-hidden="true">
          {workspace.name.trim().charAt(0).toLocaleUpperCase() || "I"}
        </div>
        <div className="settings-workspace__fields">
          <TextField
            label="Название рабочей области"
            value={name}
            disabled={!effectiveCanEdit}
            required
            onChange={(event) => setName(event.target.value)}
          />
          <TextField
            label="Идентификатор"
            value={slug}
            disabled={!effectiveCanEdit}
            hint="Используется во внутренних ссылках и экспорте данных."
            required
            onChange={(event) => setSlug(event.target.value)}
          />
          {error ? (
            <p className="settings-workspace__error" role="alert">
              {error}
            </p>
          ) : null}
          <div className="settings-workspace__actions">
            <Button
              type="submit"
              variant="primary"
              disabled={!effectiveCanEdit}
            >
              Сохранить изменения
            </Button>
          </div>
        </div>
      </form>

      <div className="settings-workspace__notice" role="note">
        <Info size={19} aria-hidden="true" />
        <span>
          Изменять рабочую область, пользователей и роли может только администратор.
        </span>
      </div>
    </section>
  );
}

export function SettingsView({
  canReplaceData = true,
  canManage,
  currentUserId,
  dataSummary,
  defaultTab = "USERS",
  hasRecovery = false,
  onAddUser,
  onOpenDataManagement,
  onResetDemo,
  onSaveWorkspace,
  onSetUserRole,
  onSetUserStatus,
  onUpdateUser,
  users,
  workspace,
  sharedMode = false,
}: SettingsViewProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>(defaultTab);

  return (
    <div className="settings-view">
      <header className="settings-view__topbar">
        <Settings size={18} strokeWidth={1.8} aria-hidden="true" />
        <strong>Настройки</strong>
      </header>
      <nav className="settings-view__nav" aria-label="Разделы настроек">
        {SETTINGS_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            data-active={activeTab === tab}
            aria-current={activeTab === tab ? "page" : undefined}
            onClick={() => setActiveTab(tab)}
          >
            <span aria-hidden="true">{TAB_COPY[tab].icon}</span>
            {TAB_COPY[tab].label}
          </button>
        ))}
      </nav>

      <div className="settings-view__content">
        {activeTab === "WORKSPACE" ? (
          <WorkspacePanel
            canManage={canManage}
            workspace={workspace}
            onSave={onSaveWorkspace}
          />
        ) : activeTab === "USERS" ? (
          <UserManagementPanel
            canManage={canManage}
            currentUserId={currentUserId}
            users={users}
            onAddUser={onAddUser}
            onUpdateUser={onUpdateUser}
            onSetUserRole={onSetUserRole}
            onSetUserStatus={onSetUserStatus}
          />
        ) : activeTab === "ROLES" ? (
          <RoleAccessPanel />
        ) : (
          <DataSettingsPanel
            canReplaceData={canReplaceData}
            canManage={canManage}
            dataSummary={dataSummary}
            hasRecovery={hasRecovery}
            onOpenDataManagement={onOpenDataManagement}
            onResetDemo={onResetDemo}
            sharedMode={sharedMode}
          />
        )}
      </div>
    </div>
  );
}
