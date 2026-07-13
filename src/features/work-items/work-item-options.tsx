import type { ChoicePickerOption } from "../../components/ui/ChoicePicker";
import type { WorkItemPriority, WorkItemType } from "../../domain/types";
import { PRIORITY_COPY } from "./work-item-copy";
import { PriorityIcon, WorkItemTypeIcon } from "./work-item-visuals";

const TYPE_DESCRIPTION: Record<string, string> = {
  EPIC: "Крупная инициатива",
  TASK: "Работа, которую нужно выполнить",
  BUG: "Проблема, нарушающая работу продукта",
  SUBTASK: "Часть работы внутри задачи",
};

export function getWorkItemTypeOptions(
  types: readonly WorkItemType[],
): Array<ChoicePickerOption<string>> {
  return types.map((type) => ({
    value: type.id,
    label: type.key === "EPIC" ? "Эпик" : type.name,
    description: TYPE_DESCRIPTION[type.key],
    icon: <WorkItemTypeIcon type={type} />,
  }));
}

export function getPriorityOptions(): Array<ChoicePickerOption<WorkItemPriority>> {
  return (Object.keys(PRIORITY_COPY) as WorkItemPriority[]).map((priority) => ({
    value: priority,
    label: PRIORITY_COPY[priority].label,
    description: PRIORITY_COPY[priority].description,
    icon: <PriorityIcon priority={priority} />,
  }));
}
