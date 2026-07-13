import Check from "lucide-react/dist/esm/icons/check.mjs";
import ChevronDown from "lucide-react/dist/esm/icons/chevron-down.mjs";
import Search from "lucide-react/dist/esm/icons/search.mjs";
import { createPortal } from "react-dom";
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react";

import { classNames } from "./classNames";
import "./VisualSelect.css";

export interface VisualSelectOption<T extends string> {
  description?: string;
  disabled?: boolean;
  icon?: ReactNode;
  keywords?: readonly string[];
  label: string;
  meta?: ReactNode;
  value: T;
}

export type VisualSelectVariant =
  | "field"
  | "property"
  | "status"
  | "compact"
  | "identity";

export interface VisualSelectProps<T extends string> {
  ariaDescribedBy?: string;
  ariaLabel: string;
  className?: string;
  disabled?: boolean;
  error?: string;
  hideLabel?: boolean;
  hint?: string;
  id?: string;
  label?: string;
  menuLabel?: string;
  name?: string;
  noResultsLabel?: string;
  onChange: (value: T) => void;
  options: readonly VisualSelectOption<T>[];
  placeholder?: string;
  required?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  value: T;
  variant?: VisualSelectVariant;
}

const FALLBACK_LABEL = "Не выбрано";
const POPOVER_GAP = 4;
const POPOVER_MARGIN = 8;
const POPOVER_MAX_HEIGHT = 320;
const POPOVER_MIN_WIDTH: Record<VisualSelectVariant, number> = {
  compact: 230,
  field: 280,
  identity: 300,
  property: 280,
  status: 240,
};

const TABBABLE_SELECTOR = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled]):not([type='hidden'])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  "[contenteditable='true']",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

function normalizeSearchValue(value: string) {
  return value.trim().toLocaleLowerCase();
}

export function VisualSelect<T extends string>({
  ariaDescribedBy,
  ariaLabel,
  className,
  disabled = false,
  error,
  hideLabel = false,
  hint,
  id,
  label,
  menuLabel = ariaLabel,
  name,
  noResultsLabel = "Ничего не найдено",
  onChange,
  options,
  placeholder = FALLBACK_LABEL,
  required = false,
  searchable = false,
  searchPlaceholder = "Найти вариант",
  value,
  variant = "field",
}: VisualSelectProps<T>) {
  const generatedId = useId();
  const triggerId = id ?? `visual-select-${generatedId}`;
  const menuId = `${triggerId}-menu`;
  const hintId = hint ? `${triggerId}-hint` : undefined;
  const errorId = error ? `${triggerId}-error` : undefined;
  const describedBy = [ariaDescribedBy, errorId ?? hintId].filter(Boolean).join(" ") || undefined;
  const pickerRef = useRef<HTMLDivElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const openedRef = useRef(false);
  const [open, setOpen] = useState(false);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  const [query, setQuery] = useState("");
  const [activeValue, setActiveValue] = useState<T>();

  const selected = options.find((option) => option.value === value);
  const normalizedQuery = normalizeSearchValue(query);
  const filteredOptions = useMemo(() => {
    if (!searchable || !normalizedQuery) {
      return options;
    }

    return options.filter((option) => {
      const searchableCopy = [
        option.label,
        option.description,
        ...(option.keywords ?? []),
      ]
        .filter(Boolean)
        .join(" ");
      return normalizeSearchValue(searchableCopy).includes(normalizedQuery);
    });
  }, [normalizedQuery, options, searchable]);

  const activeStillExists = filteredOptions.some(
    (option) => option.value === activeValue && !option.disabled,
  );
  const resolvedActiveValue = activeStillExists
    ? activeValue
    : filteredOptions.find((option) => option.value === value && !option.disabled)
        ?.value ?? filteredOptions.find((option) => !option.disabled)?.value;
  const activeIndex = filteredOptions.findIndex(
    (option) => option.value === resolvedActiveValue && !option.disabled,
  );
  useLayoutEffect(() => {
    if (!open) return;

    let frame = 0;
    const visualViewport = window.visualViewport;

    const updatePosition = () => {
      const trigger = triggerRef.current;
      const popover = popoverRef.current;
      if (!trigger || !popover) return;

      const triggerRect = trigger.getBoundingClientRect();
      const viewportLeft = visualViewport?.offsetLeft ?? 0;
      const viewportTop = visualViewport?.offsetTop ?? 0;
      const viewportWidth = visualViewport?.width ?? window.innerWidth;
      const viewportHeight = visualViewport?.height ?? window.innerHeight;
      const viewportRight = viewportLeft + viewportWidth;
      const viewportBottom = viewportTop + viewportHeight;
      const availableWidth = Math.max(0, viewportWidth - POPOVER_MARGIN * 2);
      const width = Math.min(
        Math.max(POPOVER_MIN_WIDTH[variant], triggerRect.width),
        availableWidth,
      );

      popover.style.setProperty("--choice-picker-popover-width", `${width}px`);
      const naturalHeight = Math.min(
        popover.scrollHeight || popover.getBoundingClientRect().height || POPOVER_MAX_HEIGHT,
        POPOVER_MAX_HEIGHT,
      );
      const spaceBelow = Math.max(
        0,
        viewportBottom - triggerRect.bottom - POPOVER_GAP - POPOVER_MARGIN,
      );
      const spaceAbove = Math.max(
        0,
        triggerRect.top - viewportTop - POPOVER_GAP - POPOVER_MARGIN,
      );
      const placement =
        naturalHeight > spaceBelow && spaceAbove > spaceBelow ? "top" : "bottom";
      const availableHeight = placement === "top" ? spaceAbove : spaceBelow;
      const maxHeight = Math.min(POPOVER_MAX_HEIGHT, availableHeight);
      const renderedHeight = Math.min(naturalHeight, maxHeight);
      const unclampedTop =
        placement === "top"
          ? triggerRect.top - POPOVER_GAP - renderedHeight
          : triggerRect.bottom + POPOVER_GAP;
      const maximumTop = Math.max(
        viewportTop + POPOVER_MARGIN,
        viewportBottom - POPOVER_MARGIN - renderedHeight,
      );
      const top = Math.min(
        Math.max(unclampedTop, viewportTop + POPOVER_MARGIN),
        maximumTop,
      );
      const maximumLeft = Math.max(
        viewportLeft + POPOVER_MARGIN,
        viewportRight - POPOVER_MARGIN - width,
      );
      const left = Math.min(
        Math.max(triggerRect.left, viewportLeft + POPOVER_MARGIN),
        maximumLeft,
      );

      popover.style.setProperty("--choice-picker-popover-top", `${Math.round(top)}px`);
      popover.style.setProperty("--choice-picker-popover-left", `${Math.round(left)}px`);
      popover.style.setProperty(
        "--choice-picker-popover-max-height",
        `${Math.max(0, Math.round(maxHeight))}px`,
      );
      popover.dataset.placement = placement;
      popover.dataset.positioned = "true";
    };

    const schedulePositionUpdate = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        updatePosition();
      });
    };

    updatePosition();
    window.addEventListener("resize", schedulePositionUpdate);
    document.addEventListener("scroll", schedulePositionUpdate, true);
    visualViewport?.addEventListener("resize", schedulePositionUpdate);
    visualViewport?.addEventListener("scroll", schedulePositionUpdate);

    const resizeObserver =
      typeof ResizeObserver === "undefined"
        ? undefined
        : new ResizeObserver(schedulePositionUpdate);
    if (triggerRef.current) resizeObserver?.observe(triggerRef.current);
    if (popoverRef.current) resizeObserver?.observe(popoverRef.current);

    return () => {
      if (frame) window.cancelAnimationFrame(frame);
      window.removeEventListener("resize", schedulePositionUpdate);
      document.removeEventListener("scroll", schedulePositionUpdate, true);
      visualViewport?.removeEventListener("resize", schedulePositionUpdate);
      visualViewport?.removeEventListener("scroll", schedulePositionUpdate);
      resizeObserver?.disconnect();
    };
  }, [filteredOptions.length, open, variant]);

  useEffect(() => {
    if (!open) {
      openedRef.current = false;
      return;
    }
    if (openedRef.current) {
      return;
    }

    openedRef.current = true;
    const initialIndex = Math.max(
      0,
      filteredOptions.findIndex(
        (option) => option.value === value && !option.disabled,
      ),
    );
    const firstEnabledIndex = filteredOptions.findIndex((option) => !option.disabled);
    const targetIndex = filteredOptions[initialIndex]?.disabled
      ? firstEnabledIndex
      : initialIndex;
    const target = filteredOptions[targetIndex];
    setActiveValue(target?.disabled ? undefined : target?.value);

    const frame = window.requestAnimationFrame(() => {
      if (searchable) {
        searchRef.current?.focus();
      } else if (targetIndex >= 0) {
        optionRefs.current[targetIndex]?.focus();
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [filteredOptions, open, searchable, value]);

  useEffect(() => {
    if (!open) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (
        !pickerRef.current?.contains(target) &&
        !popoverRef.current?.contains(target)
      ) {
        setOpen(false);
        setPortalTarget(null);
        setQuery("");
      }
    };

    document.addEventListener("pointerdown", handlePointerDown);
    return () => document.removeEventListener("pointerdown", handlePointerDown);
  }, [open]);

  function closePicker({ restoreFocus = false } = {}) {
    setOpen(false);
    setPortalTarget(null);
    setQuery("");
    if (restoreFocus) {
      triggerRef.current?.focus({ preventScroll: true });
    }
  }

  function openPicker() {
    setPortalTarget(
      triggerRef.current?.closest<HTMLDialogElement>("dialog") ?? document.body,
    );
    setOpen(true);
  }

  function focusAdjacentToTrigger(backwards: boolean) {
    const trigger = triggerRef.current;
    if (!trigger) return;

    const scope = trigger.closest("dialog") ?? document;
    const tabbableElements = Array.from(
      scope.querySelectorAll<HTMLElement>(TABBABLE_SELECTOR),
    ).filter((element) => {
      if (element.tabIndex < 0 || element.hasAttribute("disabled")) return false;
      if (element.closest("[hidden], [inert], [aria-hidden='true']")) return false;
      return !popoverRef.current?.contains(element);
    });
    const triggerIndex = tabbableElements.indexOf(trigger);
    const adjacent = tabbableElements[triggerIndex + (backwards ? -1 : 1)];

    if (adjacent) {
      adjacent.focus({ preventScroll: true });
    } else {
      trigger.blur();
    }
  }

  function selectOption(option: VisualSelectOption<T>) {
    if (option.disabled) return;
    if (option.value !== value) {
      onChange(option.value);
    }
    closePicker({ restoreFocus: true });
  }

  function enabledIndexFrom(startIndex: number, direction: 1 | -1) {
    if (filteredOptions.length === 0) return -1;

    for (let step = 1; step <= filteredOptions.length; step += 1) {
      const index =
        (startIndex + direction * step + filteredOptions.length) %
        filteredOptions.length;
      if (!filteredOptions[index]?.disabled) {
        return index;
      }
    }
    return -1;
  }

  function moveActive(direction: 1 | -1, moveFocus: boolean) {
    const startIndex = activeIndex >= 0 ? activeIndex : direction === 1 ? -1 : 0;
    const nextIndex = enabledIndexFrom(startIndex, direction);
    if (nextIndex < 0) return;
    setActiveValue(filteredOptions[nextIndex]?.value);
    if (moveFocus) {
      optionRefs.current[nextIndex]?.focus();
    }
  }

  function moveToEdge(edge: "start" | "end", moveFocus: boolean) {
    const indexes = filteredOptions
      .map((option, index) => (option.disabled ? -1 : index))
      .filter((index) => index >= 0);
    const nextIndex = edge === "start" ? indexes[0] : indexes.at(-1);
    if (nextIndex === undefined) return;
    setActiveValue(filteredOptions[nextIndex]?.value);
    if (moveFocus) {
      optionRefs.current[nextIndex]?.focus();
    }
  }

  function handleListNavigation(
    event: KeyboardEvent<HTMLElement>,
    moveFocus: boolean,
    includeEdges = true,
  ) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      moveActive(1, moveFocus);
      return true;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      moveActive(-1, moveFocus);
      return true;
    }
    if (includeEdges && event.key === "Home") {
      event.preventDefault();
      moveToEdge("start", moveFocus);
      return true;
    }
    if (includeEdges && event.key === "End") {
      event.preventDefault();
      moveToEdge("end", moveFocus);
      return true;
    }
    if (event.key === "Escape") {
      event.preventDefault();
      closePicker({ restoreFocus: true });
      return true;
    }
    if (event.key === "Tab") {
      event.preventDefault();
      closePicker();
      focusAdjacentToTrigger(event.shiftKey);
      return true;
    }
    return false;
  }

  function handleSearchChange(event: ChangeEvent<HTMLInputElement>) {
    setQuery(event.target.value);
  }

  const selectedLabel = selected?.label ?? placeholder;
  const activeOptionId =
    activeIndex >= 0 ? `${menuId}-option-${activeIndex}` : undefined;
  const hasFieldChrome = Boolean(label || hint || error);

  return (
    <div
      className={classNames(
        "visual-select-field",
        hasFieldChrome && "ui-field",
        `visual-select-field--${variant}`,
        className,
      )}
    >
      {label ? (
        <label
          className={classNames("ui-field__label", hideLabel && "sr-only")}
          htmlFor={triggerId}
        >
          {label}
          {required ? (
            <span className="ui-field__required" aria-hidden="true">
              *
            </span>
          ) : null}
        </label>
      ) : null}

      <div
        ref={pickerRef}
        className="choice-picker"
        data-open={open}
        data-variant={variant}
      >
        {name ? <input type="hidden" name={name} value={value} /> : null}
        <button
          ref={triggerRef}
          className="choice-picker__trigger"
          id={triggerId}
          type="button"
          aria-label={`${ariaLabel}: ${selectedLabel}. Изменить`}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? menuId : undefined}
          aria-describedby={describedBy}
          aria-invalid={error ? true : undefined}
          aria-required={required || undefined}
          disabled={disabled}
          onFocus={(event) => {
            const focusedTrigger = event.currentTarget;
            window.requestAnimationFrame(() => {
              const activeElement = document.activeElement;
              if (
                activeElement !== focusedTrigger &&
                activeElement instanceof HTMLElement &&
                activeElement.tabIndex < 0 &&
                focusedTrigger.isConnected
              ) {
                focusedTrigger.focus({ preventScroll: true });
              }
            });
          }}
          onClick={() => {
            if (open) {
              closePicker();
            } else {
              openPicker();
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              openPicker();
            } else if (event.key === "Escape" && open) {
              event.preventDefault();
              closePicker({ restoreFocus: true });
            }
          }}
        >
          <span className="choice-picker__value-icon" aria-hidden="true">
            {selected?.icon}
          </span>
          <span className="choice-picker__value-copy">
            <span className="choice-picker__value-label">{selectedLabel}</span>
            {variant === "identity" && selected?.description ? (
              <small className="choice-picker__value-description">
                {selected.description}
              </small>
            ) : null}
          </span>
          <ChevronDown className="choice-picker__chevron" size={15} aria-hidden="true" />
        </button>

        {open && portalTarget
          ? createPortal(
              <div
                ref={popoverRef}
                className="choice-picker__popover"
                data-positioned="false"
              >
                {searchable ? (
                  <div className="choice-picker__search-wrap">
                    <Search size={15} aria-hidden="true" />
                    <input
                      ref={searchRef}
                      className="choice-picker__search"
                      type="search"
                      role="combobox"
                      aria-label={`${ariaLabel}: поиск`}
                      aria-autocomplete="list"
                      aria-expanded="true"
                      aria-controls={menuId}
                      aria-activedescendant={activeOptionId}
                      placeholder={searchPlaceholder}
                      value={query}
                      onChange={handleSearchChange}
                      onKeyDown={(event) => {
                        if (handleListNavigation(event, false, false)) return;
                        if (event.key === "Enter" && activeIndex >= 0) {
                          event.preventDefault();
                          const active = filteredOptions[activeIndex];
                          if (active) selectOption(active);
                        }
                      }}
                    />
                  </div>
                ) : null}

                <div
                  className="choice-picker__menu"
                  id={menuId}
                  role="listbox"
                  aria-label={menuLabel}
            >
              {filteredOptions.map((option, index) => (
                <button
                  key={option.value}
                  ref={(node) => {
                    optionRefs.current[index] = node;
                  }}
                  className="choice-picker__option"
                  id={`${menuId}-option-${index}`}
                  type="button"
                  role="option"
                  tabIndex={
                    !searchable && option.value === resolvedActiveValue ? 0 : -1
                  }
                  aria-disabled={option.disabled || undefined}
                  aria-selected={option.value === value}
                  data-active={option.value === resolvedActiveValue || undefined}
                  disabled={option.disabled}
                  onClick={() => selectOption(option)}
                  onFocus={() => setActiveValue(option.value)}
                  onPointerMove={() => {
                    if (!option.disabled) setActiveValue(option.value);
                  }}
                  onKeyDown={(event) => {
                    if (handleListNavigation(event, true)) return;
                    if (
                      event.key === "Enter" ||
                      event.key === " " ||
                      event.key === "Space" ||
                      event.key === "Spacebar"
                    ) {
                      event.preventDefault();
                      selectOption(option);
                    }
                  }}
                >
                  <span className="choice-picker__option-icon" aria-hidden="true">
                    {option.icon}
                  </span>
                  <span className="choice-picker__option-copy">
                    <strong>{option.label}</strong>
                    {option.description ? <small>{option.description}</small> : null}
                  </span>
                  <span className="choice-picker__option-tail">
                    {option.meta ? (
                      <span className="choice-picker__option-meta">{option.meta}</span>
                    ) : null}
                    <Check
                      className="choice-picker__selected-icon"
                      size={15}
                      aria-hidden="true"
                    />
                  </span>
                </button>
              ))}

              {filteredOptions.length === 0 ? (
                <div className="choice-picker__empty" role="status">
                  {noResultsLabel}
                </div>
              ) : null}
            </div>
              </div>,
            portalTarget,
          )
          : null}
      </div>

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
}
