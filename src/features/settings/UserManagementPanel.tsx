import CircleCheck from "lucide-react/dist/esm/icons/circle-check.mjs";
import CircleOff from "lucide-react/dist/esm/icons/circle-off.mjs";
import Ellipsis from "lucide-react/dist/esm/icons/ellipsis.mjs";
import Info from "lucide-react/dist/esm/icons/info.mjs";
import ListFilter from "lucide-react/dist/esm/icons/list-filter.mjs";
import Pencil from "lucide-react/dist/esm/icons/pencil.mjs";
import RotateCcw from "lucide-react/dist/esm/icons/rotate-ccw.mjs";
import Search from "lucide-react/dist/esm/icons/search.mjs";
import Trash2 from "lucide-react/dist/esm/icons/trash-2.mjs";
import UserRoundPlus from "lucide-react/dist/esm/icons/user-round-plus.mjs";
import { useEffect, useMemo, useRef, useState } from "react";

import { Avatar } from "../../components/ui/Avatar";
import { Button } from "../../components/ui/Button";
import {
  ChoicePicker,
  type ChoicePickerOption,
} from "../../components/ui/ChoicePicker";
import { IconButton } from "../../components/ui/IconButton";
import { Modal } from "../../components/ui/Modal";
import { TextField } from "../../components/ui/TextField";
import type { ActionResult } from "../../domain/action-result";
import type { EntityId, UserStatus, WorkspaceRole } from "../../domain/types";
import {
  UserDialog,
  type SettingsUserRecord,
  type UserDialogValues,
} from "./UserDialog";
import { ROLE_OPTIONS, STATUS_OPTIONS } from "./user-options";

type RoleFilter = WorkspaceRole | "ALL";
type StatusFilter = UserStatus | "ALL";

export interface UserManagementPanelProps {
  canManage: boolean;
  currentUserId: EntityId;
  onAddUser: (values: UserDialogValues) => ActionResult;
  onSetUserRole: (userId: EntityId, role: WorkspaceRole) => ActionResult;
  onSetUserStatus: (userId: EntityId, status: UserStatus) => ActionResult;
  onUpdateUser: (userId: EntityId, values: UserDialogValues) => ActionResult;
  users: readonly SettingsUserRecord[];
}

interface UserActionsMenuProps {
  canChangeStatus: boolean;
  disabled: boolean;
  onEdit: () => void;
  onRequestStatusChange: () => void;
  status: UserStatus;
  userName: string;
}

const ROLE_FILTER_OPTIONS: readonly ChoicePickerOption<RoleFilter>[] = [
  {
    value: "ALL",
    label: "Все роли",
    description: "Показывать пользователей с любой ролью",
    icon: <ListFilter size={16} />,
  },
  ...ROLE_OPTIONS,
];

const STATUS_FILTER_OPTIONS: readonly ChoicePickerOption<StatusFilter>[] = [
  {
    value: "ALL",
    label: "Все статусы",
    description: "Активные и неактивные пользователи",
    icon: <ListFilter size={16} />,
  },
  ...STATUS_OPTIONS,
];

function formatCapacity(minutes?: number): string {
  if (minutes === undefined) return "Не задана";
  return `${new Intl.NumberFormat("ru", { maximumFractionDigits: 2 }).format(minutes / 60)} ч`;
}

function UserActionsMenu({
  canChangeStatus,
  disabled,
  onEdit,
  onRequestStatusChange,
  status,
  userName,
}: UserActionsMenuProps) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  return (
    <div className="settings-user-actions" ref={rootRef} data-open={open}>
      <IconButton
        label={`Действия: ${userName}`}
        variant="bordered"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((current) => !current)}
      >
        <Ellipsis size={18} aria-hidden="true" />
      </IconButton>
      {open ? (
        <div className="settings-user-actions__menu" role="menu" aria-label={`Действия: ${userName}`}>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false);
              onEdit();
            }}
          >
            <Pencil size={15} aria-hidden="true" />
            Изменить профиль
          </button>
          <button
            type="button"
            role="menuitem"
            className={status === "ACTIVE" ? "settings-user-actions__danger" : undefined}
            disabled={!canChangeStatus}
            onClick={() => {
              setOpen(false);
              onRequestStatusChange();
            }}
          >
            {status === "ACTIVE" ? (
              <Trash2 size={15} aria-hidden="true" />
            ) : (
              <RotateCcw size={15} aria-hidden="true" />
            )}
            {status === "ACTIVE" ? "Деактивировать" : "Восстановить доступ"}
          </button>
        </div>
      ) : null}
    </div>
  );
}

export function UserManagementPanel({
  canManage,
  currentUserId,
  onAddUser,
  onSetUserRole,
  onSetUserStatus,
  onUpdateUser,
  users,
}: UserManagementPanelProps) {
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<RoleFilter>("ALL");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("ALL");
  const [editor, setEditor] = useState<{ mode: "ADD" | "EDIT"; userId?: EntityId }>();
  const [pendingStatus, setPendingStatus] = useState<{
    record: SettingsUserRecord;
    status: UserStatus;
  }>();

  const userById = useMemo(
    () => new Map(users.map((record) => [record.user.id, record])),
    [users],
  );
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const visibleUsers = useMemo(
    () =>
      users.filter(({ role, user }) => {
        if (roleFilter !== "ALL" && role !== roleFilter) return false;
        if (statusFilter !== "ALL" && user.status !== statusFilter) return false;
        if (!normalizedQuery) return true;
        return [user.displayName, user.email, user.jobTitle ?? ""]
          .join(" ")
          .toLocaleLowerCase()
          .includes(normalizedQuery);
      }),
    [normalizedQuery, roleFilter, statusFilter, users],
  );

  const editedRecord = editor?.userId ? userById.get(editor.userId) : undefined;

  function requestStatusChange(record: SettingsUserRecord, status: UserStatus) {
    setEditor(undefined);
    setPendingStatus({ record, status });
  }

  async function handleDialogSubmit(values: UserDialogValues): Promise<boolean> {
    if (editor?.mode === "ADD") {
      const saved = await onAddUser(values);
      if (saved) setEditor(undefined);
      return saved;
    }
    if (!editedRecord) return false;

    const saved = await onUpdateUser(editedRecord.user.id, values);
    if (!saved) return false;

    setEditor(undefined);
    if (values.status !== editedRecord.user.status) {
      setPendingStatus({ record: editedRecord, status: values.status });
    }
    return true;
  }

  return (
    <section className="settings-panel settings-users" aria-labelledby="settings-users-title">
      <header className="settings-panel__header">
        <div>
          <h1 id="settings-users-title">Пользователи</h1>
          <p>Управляйте доступом, ролями и рабочей ёмкостью команды.</p>
        </div>
        <Button
          variant="primary"
          disabled={!canManage}
          onClick={() => setEditor({ mode: "ADD" })}
        >
          <UserRoundPlus size={17} aria-hidden="true" />
          Добавить пользователя
        </Button>
      </header>

      {!canManage ? (
        <div className="settings-users__access-note" role="note">
          <Info size={18} aria-hidden="true" />
          <span>
            Управление пользователями доступно администратору. В демо можно
            переключить профиль в нижней части боковой панели.
          </span>
        </div>
      ) : null}

      <div className="settings-users__filters" aria-label="Фильтры пользователей">
        <TextField
          className="settings-users__search"
          label="Поиск пользователей"
          hideLabel
          type="search"
          value={query}
          leadingIcon={<Search size={17} />}
          placeholder="Поиск по имени, почте или должности"
          onChange={(event) => setQuery(event.target.value)}
        />
        <ChoicePicker
          ariaLabel="Фильтр по роли"
          className="settings-choice-picker settings-filter-picker"
          options={ROLE_FILTER_OPTIONS}
          value={roleFilter}
          onChange={setRoleFilter}
        />
        <ChoicePicker
          ariaLabel="Фильтр по статусу"
          className="settings-choice-picker settings-filter-picker"
          options={STATUS_FILTER_OPTIONS}
          value={statusFilter}
          onChange={setStatusFilter}
        />
        <span className="settings-users__count">
          {visibleUsers.length === users.length
            ? `Всего: ${users.length}`
            : `Найдено: ${visibleUsers.length} из ${users.length}`}
        </span>
      </div>

      <div className="settings-users__table-wrap">
        <table className="settings-users__table">
          <thead>
            <tr>
              <th scope="col">Пользователь</th>
              <th scope="col">Роль</th>
              <th scope="col">Статус</th>
              <th scope="col">Ёмкость в день</th>
              <th scope="col" className="settings-users__actions-heading">
                Действия
              </th>
            </tr>
          </thead>
          <tbody>
            {visibleUsers.map((record) => {
              const { role, user } = record;
              const isCurrentUser = user.id === currentUserId;
              return (
                <tr key={user.id} data-inactive={user.status === "INACTIVE"}>
                  <td data-label="Пользователь">
                    <div className="settings-user-identity">
                      <Avatar name={user.displayName} size="lg" />
                      <div>
                        <strong>
                          {user.displayName}
                          {isCurrentUser ? <span>Вы</span> : null}
                        </strong>
                        <small>{user.email}</small>
                        {user.jobTitle ? <small>{user.jobTitle}</small> : null}
                      </div>
                    </div>
                  </td>
                  <td data-label="Роль">
                    <ChoicePicker
                      ariaLabel={`Роль: ${user.displayName}`}
                      className="settings-choice-picker settings-table-picker settings-table-picker--role"
                      disabled={!canManage}
                      options={ROLE_OPTIONS}
                      value={role}
                      onChange={(value) => onSetUserRole(user.id, value)}
                    />
                  </td>
                  <td data-label="Статус">
                    <ChoicePicker
                      ariaLabel={`Статус: ${user.displayName}`}
                      className="settings-choice-picker settings-table-picker settings-table-picker--status"
                      disabled={!canManage || isCurrentUser}
                      options={STATUS_OPTIONS}
                      value={user.status}
                      onChange={(value) => requestStatusChange(record, value)}
                    />
                  </td>
                  <td data-label="Ёмкость в день" className="settings-users__capacity">
                    {formatCapacity(user.capacityMinutesPerDay)}
                  </td>
                  <td data-label="Действия" className="settings-users__actions-cell">
                    <UserActionsMenu
                      canChangeStatus={!isCurrentUser}
                      disabled={!canManage}
                      status={user.status}
                      userName={user.displayName}
                      onEdit={() => setEditor({ mode: "EDIT", userId: user.id })}
                      onRequestStatusChange={() =>
                        requestStatusChange(
                          record,
                          user.status === "ACTIVE" ? "INACTIVE" : "ACTIVE",
                        )
                      }
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>

        {visibleUsers.length === 0 ? (
          <div className="settings-users__empty">
            <Search size={22} aria-hidden="true" />
            <strong>Пользователи не найдены</strong>
            <span>Измените запрос или сбросьте фильтры.</span>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setQuery("");
                setRoleFilter("ALL");
                setStatusFilter("ALL");
              }}
            >
              Сбросить фильтры
            </Button>
          </div>
        ) : null}
      </div>

      <div className="settings-users__notice" role="note">
        <Info size={19} aria-hidden="true" />
        <span>
          Неактивные пользователи сохраняют авторство в задачах, комментариях и
          журнале времени, но не имеют доступа к рабочей области.
        </span>
      </div>

      {editor ? (
        <UserDialog
          key={`${editor.mode}-${editor.userId ?? "new"}`}
          mode={editor.mode}
          record={editedRecord}
          canChangeStatus={editedRecord?.user.id !== currentUserId}
          onDismiss={() => setEditor(undefined)}
          onSubmit={handleDialogSubmit}
          onRequestStatusChange={
            editedRecord
              ? (status) => requestStatusChange(editedRecord, status)
              : undefined
          }
        />
      ) : null}

      {pendingStatus ? (
        <Modal
          open
          size="sm"
          title={
            pendingStatus.status === "INACTIVE"
              ? "Деактивировать пользователя?"
              : "Восстановить доступ?"
          }
          description={pendingStatus.record.user.displayName}
          onDismiss={() => setPendingStatus(undefined)}
          footer={
            <>
              <Button variant="ghost" onClick={() => setPendingStatus(undefined)}>
                Отменить
              </Button>
              <Button
                variant={pendingStatus.status === "INACTIVE" ? "danger" : "primary"}
                onClick={async () => {
                  if (
                    await onSetUserStatus(
                      pendingStatus.record.user.id,
                      pendingStatus.status,
                    )
                  ) {
                    setPendingStatus(undefined);
                  }
                }}
              >
                {pendingStatus.status === "INACTIVE" ? (
                  <Trash2 size={16} aria-hidden="true" />
                ) : (
                  <CircleCheck size={16} aria-hidden="true" />
                )}
                {pendingStatus.status === "INACTIVE"
                  ? "Деактивировать"
                  : "Восстановить"}
              </Button>
            </>
          }
        >
          <div className="settings-status-confirm">
            {pendingStatus.status === "INACTIVE" ? (
              <CircleOff size={22} aria-hidden="true" />
            ) : (
              <CircleCheck size={22} aria-hidden="true" />
            )}
            <p>
              {pendingStatus.status === "INACTIVE"
                ? "Пользователь потеряет доступ к рабочей области. Его задачи, комментарии и записи времени останутся на месте."
                : "Пользователь снова сможет входить в рабочую область и работать в рамках назначенной роли."}
            </p>
          </div>
        </Modal>
      ) : null}
    </section>
  );
}
