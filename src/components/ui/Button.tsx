import { forwardRef } from "react";
import type { ComponentPropsWithoutRef } from "react";

import { classNames } from "./classNames";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends ComponentPropsWithoutRef<"button"> {
  fullWidth?: boolean;
  loading?: boolean;
  size?: ButtonSize;
  variant?: ButtonVariant;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  function Button(
    {
      children,
      className,
      disabled,
      fullWidth = false,
      loading = false,
      size = "md",
      type = "button",
      variant = "secondary",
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
          "ui-button",
          `ui-button--${variant}`,
          `ui-button--${size}`,
          fullWidth && "ui-button--full",
          className,
        )}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
      >
        {loading ? <span className="ui-button__spinner" aria-hidden="true" /> : null}
        {children}
      </button>
    );
  },
);
