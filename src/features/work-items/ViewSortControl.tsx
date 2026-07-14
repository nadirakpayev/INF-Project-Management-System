import ArrowDownAZ from "lucide-react/dist/esm/icons/arrow-down-a-z.mjs";
import ArrowUpAZ from "lucide-react/dist/esm/icons/arrow-up-a-z.mjs";
import X from "lucide-react/dist/esm/icons/x.mjs";

import { IconButton } from "../../components/ui/IconButton";
import {
  VisualSelect,
  type VisualSelectOption,
} from "../../components/ui/VisualSelect";
import type {
  SavedViewSortField,
  SavedWorkItemViewSort,
  SortDirection,
} from "../../domain/types";
import "./release-0.12.css";

export interface ViewSortControlProps {
  disabled?: boolean;
  fieldOptions?: readonly VisualSelectOption<SavedViewSortField>[];
  onChange: (sort: SavedWorkItemViewSort[]) => void;
  sort: readonly SavedWorkItemViewSort[];
}

const NO_SORT = "__NO_SORT__";

const DEFAULT_FIELD_OPTIONS: readonly VisualSelectOption<SavedViewSortField>[] = [
  { label: "Срок", value: "DUE_DATE" },
  { label: "Приоритет", value: "PRIORITY" },
  { label: "Статус", value: "STATUS" },
  { label: "Название", value: "TITLE" },
  { label: "Проект", value: "PROJECT" },
  { label: "Исполнитель", value: "ASSIGNEE" },
  { label: "Обновлено", value: "UPDATED_AT" },
  { label: "Создано", value: "CREATED_AT" },
];

const DIRECTION_OPTIONS: readonly VisualSelectOption<SortDirection>[] = [
  {
    icon: <ArrowUpAZ size={15} />,
    label: "По возрастанию",
    value: "ASC",
  },
  {
    icon: <ArrowDownAZ size={15} />,
    label: "По убыванию",
    value: "DESC",
  },
];

export function ViewSortControl({
  disabled = false,
  fieldOptions = DEFAULT_FIELD_OPTIONS,
  onChange,
  sort,
}: ViewSortControlProps) {
  const primarySort = sort[0];
  return (
    <div className="view-sort-control" role="group" aria-label="Сортировка представления">
      <span className="view-sort-control__label">Сортировка</span>
      <VisualSelect
        ariaLabel="Поле сортировки"
        disabled={disabled}
        options={[{ label: "Без сортировки", value: NO_SORT }, ...fieldOptions]}
        value={primarySort?.field ?? NO_SORT}
        variant="compact"
        onChange={(field) =>
          onChange(
            field === NO_SORT
              ? []
              : [{ field, direction: primarySort?.direction ?? "ASC" }],
          )
        }
      />
      <VisualSelect
        ariaLabel="Направление сортировки"
        disabled={disabled || !primarySort}
        options={DIRECTION_OPTIONS}
        value={primarySort?.direction ?? "ASC"}
        variant="compact"
        onChange={(direction) =>
          primarySort ? onChange([{ ...primarySort, direction }]) : undefined
        }
      />
      {primarySort ? (
        <IconButton
          label="Сбросить сортировку"
          size="sm"
          variant="ghost"
          disabled={disabled}
          onClick={() => onChange([])}
        >
          <X size={14} />
        </IconButton>
      ) : null}
    </div>
  );
}
