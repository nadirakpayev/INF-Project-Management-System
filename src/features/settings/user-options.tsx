import CircleCheck from "lucide-react/dist/esm/icons/circle-check.mjs";
import CircleOff from "lucide-react/dist/esm/icons/circle-off.mjs";
import Eye from "lucide-react/dist/esm/icons/eye.mjs";
import ShieldCheck from "lucide-react/dist/esm/icons/shield-check.mjs";
import UserRoundPlus from "lucide-react/dist/esm/icons/user-round-plus.mjs";
import UsersRound from "lucide-react/dist/esm/icons/users-round.mjs";

import type { ChoicePickerOption } from "../../components/ui/ChoicePicker";
import type { UserStatus, WorkspaceRole } from "../../domain/types";

export const ROLE_OPTIONS: readonly ChoicePickerOption<WorkspaceRole>[] = [
  {
    value: "ADMIN",
    label: "Администратор",
    description: "Полный доступ к настройкам и пользователям",
    icon: <ShieldCheck size={18} />,
  },
  {
    value: "MANAGER",
    label: "Руководитель",
    description: "Управляет проектами, задачами и временем",
    icon: <UsersRound size={18} />,
  },
  {
    value: "MEMBER",
    label: "Участник",
    description: "Работает с задачами и своим временем",
    icon: <UserRoundPlus size={18} />,
  },
  {
    value: "VIEWER",
    label: "Наблюдатель",
    description: "Просматривает данные без редактирования",
    icon: <Eye size={18} />,
  },
];

export const STATUS_OPTIONS: readonly ChoicePickerOption<UserStatus>[] = [
  {
    value: "ACTIVE",
    label: "Активен",
    description: "Может входить и работать в рабочей области",
    icon: (
      <CircleCheck
        className="settings-status-icon settings-status-icon--active"
        size={16}
      />
    ),
  },
  {
    value: "INACTIVE",
    label: "Неактивен",
    description: "Доступ отключён, история сохраняется",
    icon: <CircleOff className="settings-status-icon" size={16} />,
  },
];
