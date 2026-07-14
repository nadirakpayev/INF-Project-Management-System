import Filter from "lucide-react/dist/esm/icons/filter.mjs";
import Plus from "lucide-react/dist/esm/icons/plus.mjs";
import X from "lucide-react/dist/esm/icons/x.mjs";
import type { ReactNode } from "react";

import { Button } from "../../components/ui/Button";
import { IconButton } from "../../components/ui/IconButton";
import { TextField } from "../../components/ui/TextField";
import {
  VisualSelect,
  type VisualSelectOption,
} from "../../components/ui/VisualSelect";
import type {
  SavedViewFilterField,
  SavedViewFilterMatch,
  SavedViewFilterOperator,
  SavedWorkItemViewCondition,
  SavedWorkItemViewQuery,
} from "../../domain/types";
import {
  MAX_SAVED_VIEW_CONDITIONS,
  MAX_SAVED_VIEW_FILTER_VALUES,
  MAX_SAVED_VIEW_FILTER_VALUE_LENGTH,
} from "../../domain/types";
import "./release-0.12.css";

export type FilterValueKind = "SELECT" | "TEXT" | "DATE";

export interface FilterFieldDefinition {
  field: SavedViewFilterField;
  icon?: ReactNode;
  label: string;
  operators: readonly SavedViewFilterOperator[];
  options?: readonly VisualSelectOption<string>[];
  placeholder?: string;
  searchable?: boolean;
  valueKind?: FilterValueKind;
}

export interface FilterBuilderProps {
  disabled?: boolean;
  fields: readonly FilterFieldDefinition[];
  onChange: (query: SavedWorkItemViewQuery) => void;
  query: SavedWorkItemViewQuery;
  resultCount?: number;
}

const MATCH_OPTIONS: readonly VisualSelectOption<SavedViewFilterMatch>[] = [
  {
    label: "Все условия (И)",
    description: "Задача должна соответствовать каждому условию",
    value: "ALL",
  },
  {
    label: "Любое условие (ИЛИ)",
    description: "Достаточно соответствия одному условию",
    value: "ANY",
  },
];

const OPERATOR_COPY: Record<SavedViewFilterOperator, string> = {
  IS: "равно",
  IS_NOT: "не равно",
  IN: "одно из",
  NOT_IN: "не входит в",
  CONTAINS: "содержит",
  IS_EMPTY: "не заполнено",
  IS_NOT_EMPTY: "заполнено",
  BEFORE: "раньше",
  AFTER: "позже",
  ON_OR_BEFORE: "не позднее",
  ON_OR_AFTER: "не раньше",
};

const NO_VALUE_OPERATORS = new Set<SavedViewFilterOperator>([
  "IS_EMPTY",
  "IS_NOT_EMPTY",
]);
const MULTI_VALUE_OPERATORS = new Set<SavedViewFilterOperator>(["IN", "NOT_IN"]);
const ADD_VALUE = "__ADD_FILTER_VALUE__";

function valueForOperator(
  value: SavedWorkItemViewCondition["value"],
  operator: SavedViewFilterOperator,
): SavedWorkItemViewCondition["value"] {
  if (NO_VALUE_OPERATORS.has(operator)) return undefined;
  if (MULTI_VALUE_OPERATORS.has(operator)) {
    if (Array.isArray(value)) return value;
    return value ? [value] : [];
  }
  return Array.isArray(value) ? value[0] : value;
}

function pluralizeResult(count: number) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return `${count} задача`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return `${count} задачи`;
  }
  return `${count} задач`;
}

function updateCondition(
  query: SavedWorkItemViewQuery,
  index: number,
  condition: SavedWorkItemViewCondition,
) {
  const conditions = query.conditions.slice();
  conditions[index] = condition;
  return { ...query, conditions };
}

interface ConditionValueProps {
  condition: SavedWorkItemViewCondition;
  definition: FilterFieldDefinition;
  disabled: boolean;
  index: number;
  onChange: (condition: SavedWorkItemViewCondition) => void;
}

function ConditionValue({
  condition,
  definition,
  disabled,
  index,
  onChange,
}: ConditionValueProps) {
  if (NO_VALUE_OPERATORS.has(condition.operator)) return null;

  const valueKind = definition.valueKind ?? (definition.options ? "SELECT" : "TEXT");
  const isMulti = MULTI_VALUE_OPERATORS.has(condition.operator);
  const rawValues = Array.isArray(condition.value)
    ? condition.value
    : condition.value
      ? [condition.value]
      : [];

  if (valueKind === "SELECT" && definition.options) {
    if (isMulti) {
      const selected = new Set(rawValues);
      const available = definition.options.filter((option) => !selected.has(option.value));
      const valueLimitReached = rawValues.length >= MAX_SAVED_VIEW_FILTER_VALUES;
      const selectedOptions = rawValues.map(
        (value) =>
          definition.options?.find((option) => option.value === value) ?? {
            label: value,
            value,
          },
      );
      return (
        <div className="filter-builder__multi-value">
          {selectedOptions.length > 0 ? (
            <div className="filter-builder__chips" aria-label="Выбранные значения">
              {selectedOptions.map((option) => (
                <span className="filter-builder__chip" key={option.value}>
                  {option.icon ? <span aria-hidden="true">{option.icon}</span> : null}
                  <span>{option.label}</span>
                  <button
                    type="button"
                    aria-label={`Убрать «${option.label}»`}
                    disabled={disabled}
                    onClick={() =>
                      onChange({
                        ...condition,
                        value: rawValues.filter((value) => value !== option.value),
                      })
                    }
                  >
                    <X size={12} aria-hidden="true" />
                  </button>
                </span>
              ))}
            </div>
          ) : null}
          <VisualSelect
            ariaLabel={`Значение условия ${index + 1}`}
            className="filter-builder__value"
            disabled={disabled || available.length === 0 || valueLimitReached}
            options={[
              {
                label: valueLimitReached
                  ? `Лимит: ${MAX_SAVED_VIEW_FILTER_VALUES} значений`
                  : available.length > 0
                    ? "Добавить значение"
                    : "Все значения выбраны",
                value: ADD_VALUE,
              },
              ...available,
            ]}
            searchable={definition.searchable}
            value={ADD_VALUE}
            variant="compact"
            onChange={(value) => {
              if (value !== ADD_VALUE && !valueLimitReached) {
                onChange({ ...condition, value: [...rawValues, value] });
              }
            }}
          />
        </div>
      );
    }

    const value = typeof condition.value === "string" ? condition.value : "";
    return (
      <VisualSelect
        ariaLabel={`Значение условия ${index + 1}`}
        className="filter-builder__value"
        disabled={disabled}
        options={definition.options}
        placeholder={definition.placeholder ?? "Выберите значение"}
        searchable={definition.searchable}
        value={value}
        variant="compact"
        onChange={(nextValue) => onChange({ ...condition, value: nextValue })}
      />
    );
  }

  const value = Array.isArray(condition.value)
    ? condition.value.join(", ")
    : condition.value ?? "";
  return (
    <TextField
      className="filter-builder__text-value"
      hideLabel
      label={`Значение условия ${index + 1}`}
      disabled={disabled}
      type={valueKind === "DATE" ? "date" : "text"}
      placeholder={definition.placeholder ?? "Введите значение"}
      maxLength={
        valueKind === "TEXT" ? MAX_SAVED_VIEW_FILTER_VALUE_LENGTH : undefined
      }
      value={value}
      onChange={(event) =>
        onChange({
          ...condition,
          value: isMulti
            ? event.currentTarget.value
                .split(",")
                .map((item) => item.trim())
                .filter(Boolean)
            : event.currentTarget.value,
        })
      }
    />
  );
}

export function FilterBuilder({
  disabled = false,
  fields,
  onChange,
  query,
  resultCount,
}: FilterBuilderProps) {
  const fieldOptions: readonly VisualSelectOption<SavedViewFilterField>[] = fields.map(
    (definition) => ({
      icon: definition.icon,
      label: definition.label,
      value: definition.field,
    }),
  );

  function addCondition() {
    const definition = fields[0];
    const operator = definition?.operators[0];
    if (!definition || !operator) return;
    onChange({
      ...query,
      conditions: [...query.conditions, { field: definition.field, operator }],
    });
  }

  return (
    <section className="filter-builder" aria-labelledby="filter-builder-heading">
      <header className="filter-builder__header">
        <div>
          <h3 id="filter-builder-heading">
            <Filter size={16} aria-hidden="true" />
            Условия представления
          </h3>
          <p>Настройте правила, по которым задачи попадут в представление.</p>
        </div>
        {resultCount !== undefined ? (
          <output className="filter-builder__result" aria-live="polite">
            {pluralizeResult(resultCount)}
          </output>
        ) : null}
      </header>

      <div className="filter-builder__logic">
        <span>Показывать задачи, где выполняются</span>
        <VisualSelect
          ariaLabel="Логика условий"
          disabled={disabled}
          options={MATCH_OPTIONS}
          value={query.match}
          variant="compact"
          onChange={(match) => onChange({ ...query, match })}
        />
      </div>

      <div className="filter-builder__conditions">
        {query.conditions.length === 0 ? (
          <div className="filter-builder__empty">
            Пока нет условий — представление показывает все доступные задачи.
          </div>
        ) : (
          query.conditions.map((condition, index) => {
            const definition =
              fields.find((field) => field.field === condition.field) ?? fields[0];
            if (!definition) return null;
            const operatorOptions: readonly VisualSelectOption<SavedViewFilterOperator>[] =
              definition.operators.map((operator) => ({
                label: OPERATOR_COPY[operator],
                value: operator,
              }));

            return (
              <div className="filter-builder__condition" key={`${index}-${condition.field}`}>
                <span className="filter-builder__join" aria-hidden="true">
                  {index === 0 ? "Где" : query.match === "ALL" ? "И" : "ИЛИ"}
                </span>
                <VisualSelect
                  ariaLabel={`Поле условия ${index + 1}`}
                  className="filter-builder__field"
                  disabled={disabled}
                  options={fieldOptions}
                  value={condition.field}
                  variant="compact"
                  onChange={(field) => {
                    const nextDefinition = fields.find((item) => item.field === field);
                    const operator = nextDefinition?.operators[0] ?? "IS";
                    onChange(
                      updateCondition(query, index, {
                        field,
                        operator,
                      }),
                    );
                  }}
                />
                <VisualSelect
                  ariaLabel={`Оператор условия ${index + 1}`}
                  className="filter-builder__operator"
                  disabled={disabled}
                  options={operatorOptions}
                  value={condition.operator}
                  variant="compact"
                  onChange={(operator) =>
                    onChange(
                      updateCondition(query, index, {
                        ...condition,
                        operator,
                        value: valueForOperator(condition.value, operator),
                      }),
                    )
                  }
                />
                <ConditionValue
                  condition={condition}
                  definition={definition}
                  disabled={disabled}
                  index={index}
                  onChange={(nextCondition) =>
                    onChange(updateCondition(query, index, nextCondition))
                  }
                />
                <IconButton
                  className="filter-builder__remove"
                  label={`Удалить условие ${index + 1}`}
                  size="sm"
                  variant="ghost"
                  disabled={disabled}
                  onClick={() =>
                    onChange({
                      ...query,
                      conditions: query.conditions.filter(
                        (_item, conditionIndex) => conditionIndex !== index,
                      ),
                    })
                  }
                >
                  <X size={15} />
                </IconButton>
              </div>
            );
          })
        )}
      </div>

      <Button
        className="filter-builder__add"
        size="sm"
        variant="ghost"
        disabled={
          disabled ||
          fields.length === 0 ||
          query.conditions.length >= MAX_SAVED_VIEW_CONDITIONS
        }
        onClick={addCondition}
      >
        <Plus size={15} aria-hidden="true" />
        Добавить условие
      </Button>
    </section>
  );
}
