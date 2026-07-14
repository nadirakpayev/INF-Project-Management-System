import Check from "lucide-react/dist/esm/icons/check.mjs";
import Eye from "lucide-react/dist/esm/icons/eye.mjs";
import Info from "lucide-react/dist/esm/icons/info.mjs";
import Minus from "lucide-react/dist/esm/icons/minus.mjs";
import ShieldCheck from "lucide-react/dist/esm/icons/shield-check.mjs";
import UserRoundPlus from "lucide-react/dist/esm/icons/user-round-plus.mjs";
import UsersRound from "lucide-react/dist/esm/icons/users-round.mjs";
import type { ReactNode } from "react";

import {
  PERMISSION_ACTIONS,
  ROLE_PERMISSION_MATRIX,
  type PermissionAction,
  type RolePermissionMatrix,
} from "../../domain/permissions";
import { WORKSPACE_ROLES, type WorkspaceRole } from "../../domain/types";

export interface RoleAccessPanelProps {
  matrix?: RolePermissionMatrix;
}

const ROLE_COPY: Record<
  WorkspaceRole,
  { description: string; icon: ReactNode; label: string }
> = {
  ADMIN: {
    label: "Администратор",
    description: "Управляет рабочей областью и доступом",
    icon: <ShieldCheck size={18} />,
  },
  MANAGER: {
    label: "Руководитель",
    description: "Отвечает за проекты и работу команды",
    icon: <UsersRound size={18} />,
  },
  MEMBER: {
    label: "Участник",
    description: "Работает с задачами и временем",
    icon: <UserRoundPlus size={18} />,
  },
  VIEWER: {
    label: "Наблюдатель",
    description: "Имеет доступ только для просмотра",
    icon: <Eye size={18} />,
  },
};

const PERMISSION_COPY: Record<
  PermissionAction,
  { description: string; label: string }
> = {
  READ: {
    label: "Просмотр рабочей области",
    description: "Проекты, задачи и общая информация",
  },
  MANAGE_WORKSPACE: {
    label: "Настройки рабочей области",
    description: "Пользователи, роли и данные",
  },
  MANAGE_PROJECTS: {
    label: "Управление проектами",
    description: "Создание, изменение и архивирование",
  },
  MANAGE_STAGES: {
    label: "Планирование этапов",
    description: "Этапы, сроки и порядок работ",
  },
  CREATE_WORK_ITEMS: {
    label: "Создание задач",
    description: "Новые задачи во всех доступных проектах",
  },
  EDIT_WORK_ITEMS: {
    label: "Редактирование задач",
    description: "Поля, исполнители и оценки",
  },
  TRANSITION_WORK_ITEMS: {
    label: "Изменение статуса задач",
    description: "Перемещение задач по процессу",
  },
  ARCHIVE_WORK_ITEMS: {
    label: "Архивирование задач",
    description: "Удаление задач из активной работы",
  },
  ADD_COMMENTS: {
    label: "Комментарии",
    description: "Обсуждение работы в задачах",
  },
  TRACK_TIME: {
    label: "Учёт времени",
    description: "Таймер и собственные записи времени",
  },
  MANAGE_WORKLOGS: {
    label: "Управление журналом времени",
    description: "Изменение записей времени команды",
  },
  MANAGE_RESOURCES: {
    label: "Управление ресурсами",
    description: "Бронирования, доступность и отсутствия команды",
  },
};

export function RoleAccessPanel({
  matrix = ROLE_PERMISSION_MATRIX,
}: RoleAccessPanelProps) {
  return (
    <section className="settings-panel settings-roles" aria-labelledby="settings-roles-title">
      <header className="settings-panel__header">
        <div>
          <h1 id="settings-roles-title">Роли и доступ</h1>
          <p>Сравните возможности стандартных ролей рабочей области.</p>
        </div>
      </header>

      <div className="settings-role-cards" aria-label="Роли рабочей области">
        {WORKSPACE_ROLES.map((role) => (
          <article key={role}>
            <span aria-hidden="true">{ROLE_COPY[role].icon}</span>
            <div>
              <strong>{ROLE_COPY[role].label}</strong>
              <small>{ROLE_COPY[role].description}</small>
            </div>
          </article>
        ))}
      </div>

      <div className="settings-permissions-wrap">
        <table className="settings-permissions">
          <thead>
            <tr>
              <th scope="col">Возможность</th>
              {WORKSPACE_ROLES.map((role) => (
                <th scope="col" key={role}>
                  {ROLE_COPY[role].label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PERMISSION_ACTIONS.map((action) => (
              <tr key={action}>
                <th scope="row">
                  <strong>{PERMISSION_COPY[action].label}</strong>
                  <small>{PERMISSION_COPY[action].description}</small>
                </th>
                {WORKSPACE_ROLES.map((role) => {
                  const allowed = matrix[role][action];
                  return (
                    <td key={role}>
                      <span
                        className="settings-permission-mark"
                        data-allowed={allowed}
                        aria-label={allowed ? "Разрешено" : "Недоступно"}
                      >
                        {allowed ? (
                          <Check size={16} aria-hidden="true" />
                        ) : (
                          <Minus size={16} aria-hidden="true" />
                        )}
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="settings-roles__notice" role="note">
        <Info size={19} aria-hidden="true" />
        <span>
          Матрица доступна только для просмотра. В этом релизе используются четыре
          стандартные роли без пользовательских наборов прав.
        </span>
      </div>
    </section>
  );
}
