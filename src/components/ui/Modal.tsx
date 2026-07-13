import { useEffect, useId, useRef } from "react";
import type {
  ComponentPropsWithoutRef,
  MouseEvent,
  ReactNode,
  RefObject,
} from "react";
import X from "lucide-react/dist/esm/icons/x.mjs";

import { classNames } from "./classNames";
import { IconButton } from "./IconButton";

export type ModalSize = "sm" | "md" | "lg";

export interface ModalProps
  extends Omit<
    ComponentPropsWithoutRef<"dialog">,
    "children" | "onCancel" | "onClose" | "open"
  > {
  children: ReactNode;
  closeLabel?: string;
  description?: string;
  footer?: ReactNode;
  initialFocusRef?: RefObject<HTMLElement | null>;
  onDismiss: () => void;
  open: boolean;
  size?: ModalSize;
  title: string;
}

export function Modal({
  children,
  className,
  closeLabel = "Закрыть",
  description,
  footer,
  initialFocusRef,
  onClick,
  onDismiss,
  open,
  size = "md",
  title,
  ...dialogProps
}: ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    if (open && !dialog.open) {
      dialog.showModal();
      initialFocusRef?.current?.focus();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [initialFocusRef, open]);

  function handleBackdropClick(event: MouseEvent<HTMLDialogElement>) {
    onClick?.(event);

    if (!event.defaultPrevented && event.target === event.currentTarget) {
      onDismiss();
    }
  }

  return (
    <dialog
      {...dialogProps}
      ref={dialogRef}
      className={classNames("ui-modal", `ui-modal--${size}`, className)}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onClick={handleBackdropClick}
      onCancel={(event) => {
        event.preventDefault();
        onDismiss();
      }}
    >
      <div className="ui-modal__surface">
        <header className="ui-modal__header">
          <div className="ui-modal__heading">
            <h2 className="ui-modal__title" id={titleId}>
              {title}
            </h2>
            {description ? (
              <p className="ui-modal__description" id={descriptionId}>
                {description}
              </p>
            ) : null}
          </div>

          <IconButton label={closeLabel} size="sm" onClick={onDismiss}>
            <X size={18} strokeWidth={1.8} />
          </IconButton>
        </header>

        <div className="ui-modal__body">{children}</div>

        {footer ? <footer className="ui-modal__footer">{footer}</footer> : null}
      </div>
    </dialog>
  );
}
