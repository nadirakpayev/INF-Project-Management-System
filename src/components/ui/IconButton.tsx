import { forwardRef } from "react";
import type { ComponentPropsWithoutRef } from "react";

import { classNames } from "./classNames";

export type IconButtonVariant = "ghost" | "bordered" | "accent" | "danger";
export type IconButtonSize = "sm" | "md" | "lg";

export interface IconButtonProps
  extends Omit<ComponentPropsWithoutRef<"button">, "aria-label"> {
  label: string;
  size?: IconButtonSize;
  variant?: IconButtonVariant;
}

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  function IconButton(
    {
      children,
      className,
      label,
      size = "md",
      title,
      type = "button",
      variant = "ghost",
      ...buttonProps
    },
    ref,
  ) {
    return (
      <button
        {...buttonProps}
        ref={ref}
        type={type}
        className={classNames(
          "ui-icon-button",
          `ui-icon-button--${variant}`,
          `ui-icon-button--${size}`,
          className,
        )}
        aria-label={label}
        title={title ?? label}
      >
        {children}
      </button>
    );
  },
);
