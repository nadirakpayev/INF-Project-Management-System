import ChevronDown from "lucide-react/dist/esm/icons/chevron-down.mjs";
import ChevronUp from "lucide-react/dist/esm/icons/chevron-up.mjs";
import { useMemo, useState } from "react";

import { Button } from "../../components/ui/Button";
import { Avatar } from "../../components/ui/Avatar";
import { ChoicePicker } from "../../components/ui/ChoicePicker";
import { Modal } from "../../components/ui/Modal";
import { TextField } from "../../components/ui/TextField";
import { VisualSelect } from "../../components/ui/VisualSelect";
import type { ActionResult } from "../../domain/action-result";
import type {
  EntityId,
  PlanningBucket,
  Project,
  ProjectStage,
  User,
  WorkItem,
  WorkItemPriority,
  WorkItemType,
} from "../../domain/types";
import { getPriorityOptions, getWorkItemTypeOptions } from "./work-item-options";

export interface QuickCreateInput {
  assigneeId?: EntityId;
  directStageId?: EntityId;
  parentId?: EntityId;
  planningBucket: PlanningBucket;
  priority: WorkItemPriority;
  projectId: EntityId;
  title: string;
  typeId: EntityId;
}

interface QuickCreateDialogProps {
  defaultAssigneeId?: EntityId;
  defaultBucket?: PlanningBucket;
  defaultParentId?: EntityId;
  defaultProjectId: EntityId;
  defaultTypeId?: EntityId;
  onCreate: (input: QuickCreateInput) => ActionResult;
  onDismiss: () => void;
  projects: Project[];
  stages: ProjectStage[];
  types: WorkItemType[];
  users: User[];
  workItems: WorkItem[];
}

export function QuickCreateDialog({
  defaultAssigneeId,
  defaultBucket = "ACTIVE",
  defaultParentId,
  defaultProjectId,
  defaultTypeId,
  onCreate,
  onDismiss,
  projects,
  stages,
  types,
  users,
  workItems,
}: QuickCreateDialogProps) {
  const defaultParent = defaultParentId
    ? workItems.find((item) => item.id === defaultParentId)
    : undefined;
  const defaultType =
    types.find((type) => type.id === defaultTypeId) ??
    (defaultParent
      ? types.find((type) =>
          type.allowedParentTypeIds.includes(defaultParent.typeId),
        )
      : undefined) ??
    types.find((type) => type.key === "TASK") ??
    types[0];
  const [title, setTitle] = useState("");
  const [projectId, setProjectId] = useState(
    defaultParent?.projectId ?? defaultProjectId,
  );
  const [typeId, setTypeId] = useState(defaultType?.id ?? "");
  const [parentId, setParentId] = useState(defaultParentId ?? "");
  const [directStageId, setDirectStageId] = useState("");
  const [assigneeId, setAssigneeId] = useState(defaultAssigneeId ?? "");
  const [priority, setPriority] = useState<WorkItemPriority>("MEDIUM");
  const [planningBucket, setPlanningBucket] = useState<PlanningBucket>(defaultBucket);
  const [expanded, setExpanded] = useState(Boolean(defaultParentId));
  const [error, setError] = useState<string>();
  const [submitting, setSubmitting] = useState(false);

  const selectedType = types.find((type) => type.id === typeId);
  const selectedParent = workItems.find((item) => item.id === parentId);
  const selectedAssignee = users.find((user) => user.id === assigneeId);
  const selectedParentProject = selectedParent
    ? projects.find((project) => project.id === selectedParent.projectId)
    : undefined;
  const projectStages = stages
    .filter((stage) => stage.projectId === projectId)
    .toSorted((left, right) => left.sequence - right.sequence);
  const parentOptions = useMemo(() => {
    if (!selectedType) {
      return [];
    }
    return workItems.filter(
      (item) =>
        item.projectId === projectId &&
        !item.archivedAt &&
        selectedType.allowedParentTypeIds.includes(item.typeId),
    );
  }, [projectId, selectedType, workItems]);

  async function handleSubmit() {
    if (submitting) {
      return;
    }
    if (!title.trim()) {
      setError("Введите название задачи.");
      return;
    }
    if (!projectId || !typeId) {
      setError("Выберите проект и тип.");
      return;
    }
    if (selectedType && !selectedType.canBeStandalone && !parentId) {
      setError(`Для типа «${selectedType.name}» нужен родитель.`);
      setExpanded(true);
      return;
    }
    if (selectedType?.hierarchyLevel === 1 && !directStageId) {
      setError("Эпик должен быть привязан к этапу.");
      setExpanded(true);
      return;
    }

    setSubmitting(true);
    try {
      await onCreate({
        assigneeId: assigneeId || undefined,
        directStageId: parentId ? undefined : directStageId || undefined,
        parentId: parentId || undefined,
        planningBucket,
        priority,
        projectId,
        title: title.trim(),
        typeId,
      });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal
      open
      size="md"
      title={selectedType?.key === "SUBTASK" ? "Создать подзадачу" : "Создать задачу"}
      description={
        selectedParent
          ? `Новый элемент будет создан внутри ${selectedParentProject?.key ?? "проекта"}-${selectedParent.sequence}.`
          : "Название и проект — достаточно, чтобы начать."
      }
      onDismiss={() => {
        if (!submitting) {
          onDismiss();
        }
      }}
      footer={
        <>
          <Button variant="ghost" disabled={submitting} onClick={onDismiss}>
            Отмена
          </Button>
          <Button variant="primary" loading={submitting} onClick={() => void handleSubmit()}>
            Создать
          </Button>
        </>
      }
    >
      <div className="quick-create-form">
        <TextField
          autoFocus
          required
          label="Название"
          placeholder="Что нужно сделать?"
          value={title}
          error={error}
          onChange={(event) => {
            setTitle(event.target.value);
            setError(undefined);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
              void handleSubmit();
            }
          }}
        />

        <VisualSelect
          ariaLabel="Проект"
          required
          label="Проект"
          options={projects.map((project) => ({
            description: project.summary,
            keywords: [project.key],
            label: project.name,
            meta: project.key,
            value: project.id,
          }))}
          searchable={projects.length > 5}
          value={projectId}
          onChange={(value) => {
            setProjectId(value);
            setParentId("");
            setDirectStageId("");
          }}
        />

        {defaultAssigneeId && selectedAssignee ? (
          <div className="quick-create-form__smart-default" role="note">
            <span>
              Исполнитель: <strong>{selectedAssignee.displayName}</strong>
              <small>Подставлено из контекста «Моя работа».</small>
            </span>
            <Button variant="ghost" onClick={() => setExpanded(true)}>
              Изменить
            </Button>
          </div>
        ) : null}

        <Button
          className="quick-create-form__more"
          variant="ghost"
          onClick={() => setExpanded((current) => !current)}
        >
          {expanded ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
          {expanded ? "Скрыть детали" : "Добавить детали"}
        </Button>

        {expanded ? (
          <div className="quick-create-form__details">
            <ChoicePicker
              ariaLabel="Тип задачи"
              className="quick-create-choice-field"
              label="Тип задачи"
              menuLabel="Выберите тип задачи"
              value={typeId}
              options={getWorkItemTypeOptions(types)}
              onChange={(value) => {
                setTypeId(value);
                setParentId("");
                setDirectStageId("");
              }}
            />

            <VisualSelect
              ariaLabel="Родительская задача"
              label="Родитель"
              options={[
                { label: "Без родителя", value: "" },
                ...parentOptions.map((item) => {
                  const project = projects.find((candidate) => candidate.id === item.projectId);
                  return {
                    keywords: [item.title, `${project?.key}-${item.sequence}`],
                    label: item.title,
                    meta: `${project?.key}-${item.sequence}`,
                    value: item.id,
                  };
                }),
              ]}
              searchable={parentOptions.length > 5}
              value={parentId}
              onChange={(value) => {
                setParentId(value);
                if (value) {
                  setDirectStageId("");
                }
              }}
            />

            <VisualSelect
              ariaLabel="Этап проекта"
              label="Этап"
              value={directStageId}
              disabled={Boolean(parentId)}
              hint={parentId ? "Этап наследуется от родителя." : undefined}
              onChange={setDirectStageId}
              options={[
                { label: "Без этапа", value: "" },
                ...projectStages.map((stage) => ({
                  label: stage.title,
                  meta: `Этап ${stage.sequence}`,
                  value: stage.id,
                })),
              ]}
            />

            <VisualSelect
              ariaLabel="Исполнитель"
              label="Исполнитель"
              options={[
                { label: "Не назначен", value: "" },
                ...users.map((user) => ({
                  description: user.jobTitle,
                  disabled: user.status === "INACTIVE",
                  icon: <Avatar name={user.displayName} size="sm" />,
                  keywords: [user.email],
                  label: user.displayName,
                  value: user.id,
                })),
              ]}
              searchable={users.length > 5}
              value={assigneeId}
              onChange={setAssigneeId}
            />

            <ChoicePicker
              ariaLabel="Приоритет"
              className="quick-create-choice-field"
              label="Приоритет"
              menuLabel="Выберите приоритет"
              value={priority}
              options={getPriorityOptions()}
              onChange={setPriority}
            />

            <VisualSelect
              ariaLabel="Планирование"
              label="Планирование"
              options={[
                {
                  description: "Задача участвует в текущей работе",
                  label: "Активная работа",
                  value: "ACTIVE",
                },
                {
                  description: "Задача сохранена для будущего планирования",
                  label: "Backlog",
                  value: "BACKLOG",
                },
              ]}
              value={planningBucket}
              onChange={(value) => setPlanningBucket(value as PlanningBucket)}
            />
          </div>
        ) : null}
      </div>
    </Modal>
  );
}
