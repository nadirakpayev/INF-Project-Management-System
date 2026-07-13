import LockKeyhole from "lucide-react/dist/esm/icons/lock-keyhole.mjs";
import Pencil from "lucide-react/dist/esm/icons/pencil.mjs";
import type { ReactNode } from "react";

interface WorkItemFieldProps {
  children: ReactNode;
  editable: boolean;
  icon?: ReactNode;
  label: string;
  readOnlyReason?: string;
}

export function WorkItemField({
  children,
  editable,
  icon,
  label,
  readOnlyReason,
}: WorkItemFieldProps) {
  const reason = readOnlyReason ?? "Поле доступно только для чтения.";

  return (
    <div
      className="work-item-field"
      data-editable={editable}
      title={editable ? `Редактировать: ${label}` : reason}
    >
      <div className="work-item-field__label">
        {icon ? <span aria-hidden="true">{icon}</span> : null}
        <span>{label}</span>
      </div>
      <div className="work-item-field__value">{children}</div>
      {editable ? (
        <Pencil
          className="work-item-field__affordance"
          size={14}
          aria-hidden="true"
        />
      ) : readOnlyReason ? (
        <span
          className="work-item-field__lock"
          role="img"
          aria-label={reason}
          title={reason}
        >
          <LockKeyhole size={14} aria-hidden="true" />
        </span>
      ) : null}
    </div>
  );
}
