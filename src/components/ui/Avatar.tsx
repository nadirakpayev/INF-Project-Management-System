import type { ComponentPropsWithoutRef } from "react";

import { classNames } from "./classNames";

export type AvatarSize = "sm" | "md" | "lg";

export interface AvatarProps extends ComponentPropsWithoutRef<"span"> {
  initials?: string;
  name: string;
  size?: AvatarSize;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/u).filter(Boolean);

  if (parts.length === 0) {
    return "?";
  }

  return parts
    .slice(0, 2)
    .map((part) => Array.from(part)[0] ?? "")
    .join("")
    .toLocaleUpperCase();
}

function getTone(name: string): string {
  let hash = 0;

  for (const character of name) {
    hash = (hash * 31 + (character.codePointAt(0) ?? 0)) >>> 0;
  }

  return String((hash % 5) + 1);
}

export function Avatar({
  className,
  initials,
  name,
  size = "md",
  title,
  ...spanProps
}: AvatarProps) {
  return (
    <span
      {...spanProps}
      className={classNames("ui-avatar", `ui-avatar--${size}`, className)}
      data-tone={getTone(name)}
      role="img"
      aria-label={name}
      title={title ?? name}
    >
      {initials?.trim() || getInitials(name)}
    </span>
  );
}
