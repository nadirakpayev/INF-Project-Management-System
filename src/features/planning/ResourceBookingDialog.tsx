import { useMemo, useRef, useState } from "react";

import { Button } from "../../components/ui/Button";
import { Modal } from "../../components/ui/Modal";
import { TextField } from "../../components/ui/TextField";
import { VisualSelect } from "../../components/ui/VisualSelect";
import type { ActionResult } from "../../domain/action-result";
import type {
  CreateResourceBookingInput,
  UpdateResourceBookingInput,
} from "../../domain/commands";
import {
  MAX_RESOURCE_NOTES_LENGTH,
  MAX_RESOURCE_TITLE_LENGTH,
  type DomainState,
  type EntityId,
  type ResourceBooking,
  type ResourceBookingStatus,
} from "../../domain/types";
import { formatDuration, parseDuration } from "../time/time-format";
import type { ResourcePlanningScope } from "./resource-scope-model";

function getActiveWorkItemBudgetServiceId(
  state: DomainState,
  projectId: EntityId,
  workItemId: EntityId | undefined,
): EntityId | undefined {
  const serviceId = state.workItems.find((item) => item.id === workItemId)
    ?.budgetServiceId;
  if (!serviceId) return undefined;
  const budget = state.projectBudgets.find(
    (candidate) => candidate.projectId === projectId,
  );
  const service = state.budgetServices.find(
    (candidate) => candidate.id === serviceId,
  );
  return budget &&
    service?.projectBudgetId === budget.id &&
    !service.archivedAt
    ? service.id
    : undefined;
}

export interface ResourceBookingDialogProps {
  booking?: ResourceBooking;
  defaultProjectId?: EntityId;
  defaultStartDate?: string;
  defaultTotalMinutes?: number;
  defaultUserId?: EntityId;
  defaultWorkItemId?: EntityId;
  onCreate: (input: CreateResourceBookingInput) => ActionResult;
  onDelete?: (bookingId: EntityId) => ActionResult;
  onDismiss: () => void;
  onUpdate: (bookingId: EntityId, input: UpdateResourceBookingInput) => ActionResult;
  scope: ResourcePlanningScope;
  state: DomainState;
}

export function ResourceBookingDialog({
  booking,
  defaultProjectId,
  defaultStartDate,
  defaultTotalMinutes,
  defaultUserId,
  defaultWorkItemId,
  onCreate,
  onDelete,
  onDismiss,
  onUpdate,
  scope,
  state,
}: ResourceBookingDialogProps) {
  const scopedProjectId = scope.kind === "PROJECT" ? scope.projectId : undefined;
  const initialProjectId = booking?.projectId ?? defaultProjectId ?? scopedProjectId ?? "";
  const [projectId, setProjectId] = useState(initialProjectId);
  const [userId, setUserId] = useState(booking?.userId ?? defaultUserId ?? "");
  const [workItemId, setWorkItemId] = useState(
    booking?.workItemId ?? defaultWorkItemId ?? "",
  );
  const initialWorkItemId = booking?.workItemId ?? defaultWorkItemId;
  const [budgetServiceId, setBudgetServiceId] = useState(
    booking?.budgetServiceId ??
      getActiveWorkItemBudgetServiceId(
        state,
        initialProjectId,
        initialWorkItemId,
      ) ??
      "",
  );
  const [title, setTitle] = useState(booking?.title ?? "");
  const [startDate, setStartDate] = useState(
    booking?.startDate ?? defaultStartDate ?? "",
  );
  const [endDate, setEndDate] = useState(
    booking?.endDate ?? defaultStartDate ?? "",
  );
  const [duration, setDuration] = useState(
    formatDuration(booking?.totalMinutes ?? defaultTotalMinutes ?? 480),
  );
  const [status, setStatus] = useState<ResourceBookingStatus>(
    booking?.status ?? "CONFIRMED",
  );
  const [notes, setNotes] = useState(booking?.notes ?? "");
  const [error, setError] = useState<string>();
  const pendingRef = useRef(false);
  const [pending, setPending] = useState(false);
  const workspaceId =
    scope.kind === "WORKSPACE"
      ? scope.workspaceId
      : state.projects.find((project) => project.id === scope.projectId)?.workspaceId ?? "";
  const projects = useMemo(
    () =>
      state.projects.filter(
        (project) =>
          project.workspaceId === workspaceId &&
          !project.archivedAt &&
          project.status !== "ARCHIVED" &&
          project.status !== "COMPLETED",
      ),
    [state.projects, workspaceId],
  );
  const users = useMemo(() => {
    const memberIds = new Set(
      state.workspaceMembers
        .filter(
          (member) => member.workspaceId === workspaceId && member.role !== "VIEWER",
        )
        .map((member) => member.userId),
    );
    return state.users.filter(
      (user) => memberIds.has(user.id) && (user.status === "ACTIVE" || user.id === userId),
    );
  }, [state.users, state.workspaceMembers, userId, workspaceId]);
  const workItems = useMemo(
    () => {
      const doneStatusIds = new Set(
        state.workflowStatuses
          .filter((candidate) => candidate.category === "DONE")
          .map((candidate) => candidate.id),
      );
      return state.workItems.filter(
        (item) =>
          item.projectId === projectId &&
          !item.archivedAt &&
          (!doneStatusIds.has(item.statusId) || item.id === booking?.workItemId),
      );
    },
    [booking?.workItemId, projectId, state.workItems, state.workflowStatuses],
  );
  const budgetServices = useMemo(() => {
    const budget = state.projectBudgets.find(
      (candidate) => candidate.projectId === projectId,
    );
    if (!budget) return [];
    return state.budgetServices.filter(
      (service) =>
        service.projectBudgetId === budget.id &&
        (!service.archivedAt || service.id === budgetServiceId),
    );
  }, [budgetServiceId, projectId, state.budgetServices, state.projectBudgets]);
  const selectedBudgetService = budgetServices.find(
    (service) => service.id === budgetServiceId,
  );
  const keepsHistoricalArchivedService = Boolean(
    booking &&
      selectedBudgetService?.archivedAt &&
      booking.projectId === projectId &&
      booking.budgetServiceId === selectedBudgetService.id,
  );

  async function save() {
    if (pendingRef.current) return;
    const totalMinutes = parseDuration(duration);
    if (!projectId || !userId || !startDate || !endDate) {
      setError("Укажите проект, участника и период бронирования.");
      return;
    }
    if (startDate > endDate) {
      setError("Дата начала не может быть позже окончания.");
      return;
    }
    if (!totalMinutes || totalMinutes <= 0) {
      setError("Укажите положительную плановую длительность, например 8ч.");
      return;
    }
    if (!workItemId && !title.trim()) {
      setError("Выберите задачу или укажите название бронирования.");
      return;
    }
    if (selectedBudgetService?.archivedAt && !keepsHistoricalArchivedService) {
      setError(
        "Архивную финансовую услугу нельзя сохранить. Выберите активную услугу или снимите классификацию.",
      );
      return;
    }
    pendingRef.current = true;
    setPending(true);
    try {
      const common = {
        projectId,
        userId,
        workItemId: workItemId || undefined,
        budgetServiceId: budgetServiceId || undefined,
        title: title.trim() || undefined,
        startDate,
        endDate,
        totalMinutes,
        status,
        notes: notes.trim() || undefined,
      };
      const success = booking
        ? await onUpdate(booking.id, {
            ...common,
            workItemId: common.workItemId ?? null,
            budgetServiceId: common.budgetServiceId ?? null,
            title: common.title ?? null,
            notes: common.notes ?? null,
          })
        : await onCreate({ ...common, workspaceId });
      if (success) onDismiss();
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  async function remove() {
    if (!booking || !onDelete || pendingRef.current) return;
    if (!window.confirm("Удалить бронирование ресурса?")) return;
    pendingRef.current = true;
    setPending(true);
    try {
      if (await onDelete(booking.id)) onDismiss();
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }

  return (
    <Modal
      open
      title={booking ? "Изменить бронирование" : "Новое бронирование"}
      description="Распределите плановые часы между участником и задачей."
      onDismiss={() => { if (!pending) onDismiss(); }}
      footer={
        <>
          {booking && onDelete ? (
            <Button variant="danger" disabled={pending} onClick={() => void remove()}>
              Удалить
            </Button>
          ) : null}
          <span className="resource-dialog__footer-spacer" />
          <Button variant="ghost" disabled={pending} onClick={onDismiss}>Отмена</Button>
          <Button variant="primary" loading={pending} onClick={() => void save()}>
            {booking ? "Сохранить" : "Добавить бронирование"}
          </Button>
        </>
      }
    >
      <div className="resource-dialog-form">
        <VisualSelect
          ariaLabel="Проект"
          disabled={scope.kind === "PROJECT"}
          label="Проект"
          name="resource-booking-project"
          value={projectId}
          onChange={(value) => {
            setProjectId(value);
            setWorkItemId("");
            setBudgetServiceId("");
          }}
          options={projects.map((project) => ({
            label: project.name,
            meta: project.key,
            value: project.id,
          }))}
          searchable={projects.length > 5}
        />
        <VisualSelect
          ariaLabel="Участник"
          label="Участник"
          name="resource-booking-user"
          value={userId}
          onChange={setUserId}
          options={users.map((user) => ({
            label: user.displayName,
            description: user.jobTitle,
            value: user.id,
          }))}
          searchable={users.length > 5}
        />
        <VisualSelect
          ariaLabel="Задача"
          label="Задача"
          name="resource-booking-task"
          value={workItemId}
          onChange={(value) => {
            setWorkItemId(value);
            setBudgetServiceId(
              getActiveWorkItemBudgetServiceId(state, projectId, value) ?? "",
            );
            setError(undefined);
          }}
          options={[
            { label: "Без задачи", value: "" },
            ...workItems.map((item) => ({
              label: item.title,
              meta: `${projects.find((project) => project.id === item.projectId)?.key ?? ""}-${item.sequence}`,
              value: item.id,
            })),
          ]}
          searchable={workItems.length > 5}
        />
        <VisualSelect
          ariaLabel="Финансовая услуга"
          label="Финансовая услуга"
          hint={
            selectedBudgetService?.archivedAt
              ? keepsHistoricalArchivedService
                ? "Архивная услуга сохранена для истории; выберите активную, чтобы переклассифицировать бронирование."
                : "Архивную услугу нужно заменить или снять перед сохранением."
              : undefined
          }
          name="resource-booking-budget-service"
          value={budgetServiceId}
          onChange={(value) => {
            setBudgetServiceId(value);
            setError(undefined);
          }}
          options={[
            {
              label: "Не классифицировано",
              description: "Не включать бронирование в финансовый прогноз услуги",
              value: "",
            },
            ...budgetServices.map((service) => ({
              disabled: Boolean(service.archivedAt),
              label: service.name,
              description:
                service.billingModel === "FIXED"
                  ? "Фиксированная стоимость"
                  : service.billingModel === "TIME_AND_MATERIALS"
                    ? "Время и материалы"
                    : "Небиллабельная работа",
              meta: service.archivedAt ? "Архив" : undefined,
              value: service.id,
            })),
          ]}
          searchable={budgetServices.length > 5}
        />
        <TextField
          label="Название бронирования"
          maxLength={MAX_RESOURCE_TITLE_LENGTH}
          value={title}
          placeholder={workItemId ? "Необязательно" : "Например, поддержка запуска"}
          onChange={(event) => setTitle(event.target.value)}
        />
        <div className="resource-dialog-form__dates">
          <TextField required label="Начало" type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} />
          <TextField required label="Окончание" type="date" value={endDate} onChange={(event) => setEndDate(event.target.value)} />
        </div>
        <div className="resource-dialog-form__dates">
          <TextField required label="План" value={duration} placeholder="8ч" onChange={(event) => setDuration(event.target.value)} />
          <VisualSelect
            ariaLabel="Статус бронирования"
            label="Статус"
            name="resource-booking-status"
            value={status}
            onChange={(value) => setStatus(value as ResourceBookingStatus)}
            options={[
              { label: "Подтверждённое", value: "CONFIRMED" },
              { label: "Предварительное", value: "TENTATIVE" },
            ]}
          />
        </div>
        <label className="ui-field">
          <span className="ui-field__label">Заметка</span>
          <textarea className="form-textarea" rows={3} maxLength={MAX_RESOURCE_NOTES_LENGTH} value={notes} onChange={(event) => setNotes(event.target.value)} />
        </label>
        {error ? <p className="form-error" role="alert">{error}</p> : null}
      </div>
    </Modal>
  );
}
