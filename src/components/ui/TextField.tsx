import { forwardRef, useId } from "react";
import type { ComponentPropsWithoutRef, ReactNode } from "react";

import { classNames } from "./classNames";

export interface TextFieldProps
  extends Omit<ComponentPropsWithoutRef<"input">, "size"> {
  error?: string;
  hideLabel?: boolean;
  hint?: string;
  inputClassName?: string;
  label: string;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
}

export const TextField = forwardRef<HTMLInputElement, TextFieldProps>(
  function TextField(
    {
      "aria-describedby": ariaDescribedBy,
      className,
      error,
      hideLabel = false,
      hint,
      id,
      inputClassName,
      label,
      leadingIcon,
      required,
      trailingIcon,
      ...inputProps
    },
    ref,
  ) {
    const generatedId = useId();
    const inputId = id ?? `text-field-${generatedId}`;
    const hintId = hint ? `${inputId}-hint` : undefined;
    const errorId = error ? `${inputId}-error` : undefined;
    const describedBy = [ariaDescribedBy, errorId ?? hintId]
      .filter(Boolean)
      .join(" ") || undefined;

    return (
      <div className={classNames("ui-field", className)}>
        <label
          className={classNames("ui-field__label", hideLabel && "sr-only")}
          htmlFor={inputId}
        >
          {label}
          {required ? (
            <span className="ui-field__required" aria-hidden="true">
              *
            </span>
          ) : null}
        </label>

        <span className="ui-field__control">
          {leadingIcon ? (
            <span
              className="ui-field__adornment ui-field__adornment--leading"
              aria-hidden="true"
            >
              {leadingIcon}
            </span>
          ) : null}

          <input
            {...inputProps}
            ref={ref}
            id={inputId}
            className={classNames(
              "ui-field__input",
              Boolean(leadingIcon) && "ui-field__input--with-leading",
              Boolean(trailingIcon) && "ui-field__input--with-trailing",
              inputClassName,
            )}
            required={required}
            aria-describedby={describedBy}
            aria-invalid={error ? true : undefined}
          />

          {trailingIcon ? (
            <span
              className="ui-field__adornment ui-field__adornment--trailing"
              aria-hidden="true"
            >
              {trailingIcon}
            </span>
          ) : null}
        </span>

        {error ? (
          <p
            className="ui-field__message ui-field__message--error"
            id={errorId}
            aria-live="polite"
          >
            {error}
          </p>
        ) : hint ? (
          <p className="ui-field__message" id={hintId}>
            {hint}
          </p>
        ) : null}
      </div>
    );
  },
);
