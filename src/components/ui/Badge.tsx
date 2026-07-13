import type { ComponentPropsWithoutRef } from "react";

import { classNames } from "./classNames";

export type StatusTone = "neutral" | "accent" | "success" | "warning" | "danger";
export type StatusDotSize = "sm" | "md" | "lg";

export interface BadgeProps extends ComponentPropsWithoutRef<"span"> {
  tone?: StatusTone;
  withDot?: boolean;
}

export function Badge({
  children,
  className,
  tone = "neutral",
  withDot = false,
  ...spanProps
}: BadgeProps) {
  return (
    <span
      {...spanProps}
      className={classNames("ui-badge", `ui-badge--${tone}`, className)}
    >
      {withDot ? <StatusDot tone={tone} /> : null}
      {children}
    </span>
  );
}

export interface StatusDotProps
  extends Omit<ComponentPropsWithoutRef<"span">, "children"> {
  label?: string;
  size?: StatusDotSize;
  tone?: StatusTone;
}

export function StatusDot({
  className,
  label,
  size = "md",
  tone = "neutral",
  title,
  ...spanProps
}: StatusDotProps) {
  return (
    <span
      {...spanProps}
      className={classNames(
        "ui-status-dot",
        `ui-status-dot--${tone}`,
        `ui-status-dot--${size}`,
        className,
      )}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      title={title ?? label}
    />
  );
}
