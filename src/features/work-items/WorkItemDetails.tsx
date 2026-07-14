import Archive from "lucide-react/dist/esm/icons/archive.mjs";
import AtSign from "lucide-react/dist/esm/icons/at-sign.mjs";
import ArrowLeftRight from "lucide-react/dist/esm/icons/arrow-left-right.mjs";
import Bell from "lucide-react/dist/esm/icons/bell.mjs";
import BellOff from "lucide-react/dist/esm/icons/bell-off.mjs";
import CalendarDays from "lucide-react/dist/esm/icons/calendar-days.mjs";
import CalendarRange from "lucide-react/dist/esm/icons/calendar-range.mjs";
import Clock3 from "lucide-react/dist/esm/icons/clock-3.mjs";
import ExternalLink from "lucide-react/dist/esm/icons/external-link.mjs";
import FolderInput from "lucide-react/dist/esm/icons/folder-input.mjs";
import GripVertical from "lucide-react/dist/esm/icons/grip-vertical.mjs";
import Link2 from "lucide-react/dist/esm/icons/link-2.mjs";
import LockKeyhole from "lucide-react/dist/esm/icons/lock-keyhole.mjs";
import Maximize2 from "lucide-react/dist/esm/icons/maximize-2.mjs";
import MessageCircle from "lucide-react/dist/esm/icons/message-circle.mjs";
import PanelRight from "lucide-react/dist/esm/icons/panel-right.mjs";
import Pencil from "lucide-react/dist/esm/icons/pencil.mjs";
import Save from "lucide-react/dist/esm/icons/save.mjs";
import Send from "lucide-react/dist/esm/icons/send.mjs";
import Tag from "lucide-react/dist/esm/icons/tag.mjs";
import X from "lucide-react/dist/esm/icons/x.mjs";
import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from "react";
import type {
  KeyboardEvent as ReactKeyboardEvent,
  MouseEvent as ReactMouseEvent,
  PointerEvent as ReactPointerEvent,
  RefObject,
} from "react";

import {
  clampTaskPanelWidth,
  type TaskViewMode,
} from "../../app/preferences";
import { workItemRoutePath } from "../../app/routes";
import { Avatar } from "../../components/ui/Avatar";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { ChoicePicker } from "../../components/ui/ChoicePicker";
import { IconButton } from "../../components/ui/IconButton";
import { VisualSelect } from "../../components/ui/VisualSelect";
import type { ActionResult } from "../../domain/action-result";
import type { LogWorkInput, UpdateWorklogInput } from "../../domain/commands";
import type {
  ActiveTimer,
  ActivityEvent,
  BudgetService,
  Comment,
  CommentMention,
  EntityId,
  ProjectStage,
  ResourceBooking,
  User,
  WorkItem,
  WorkItemPriority,
  WorkItemType,
  Worklog,
  WorkflowTransition,
} from "../../domain/types";
import { TimeTrackingSection } from "../time/TimeTrackingSection";
import { WorkItemResourcePlan } from "../planning/WorkItemResourcePlan";
import { formatDuration, parseDuration } from "../time/time-format";
import {
  WorkItemHierarchySection,
  type WorkItemHierarchyItem,
} from "./WorkItemHierarchySection";
import { CommentThreadList } from "./CommentThread";
import {
  WorkItemCollaborationArea,
  type WorkItemCollaborationAreaProps,
} from "./WorkItemCollaborationArea";
import {
  getCommentReplyRoot,
  insertCommentMention,
  normalizeCommentDraft,
  reconcileCommentMentions,
  removeTrackedCommentMention,
} from "./comment-model";
import type { WorkItemView } from "./view-model";
import { WorkItemField } from "./WorkItemField";
import { formatFullDate, PRIORITY_COPY } from "./work-item-copy";
import { getPriorityOptions, getWorkItemTypeOptions } from "./work-item-options";
import { PriorityIcon, WorkItemTypeIcon } from "./work-item-visuals";

export interface WorkItemUpdateInput {
  assigneeId?: EntityId;
  budgetServiceId?: EntityId;
  description?: string;
  directStageId?: EntityId;
  dueDate?: string;
  labels: string[];
  originalEstimateMinutes?: number;
  parentId?: EntityId;
  priority: WorkItemPriority;
  remainingEstimateMinutes?: number;
  startDate?: string;
  title: string;
  typeId: EntityId;
}

export interface AddCommentInput {
  body: string;
  parentCommentId?: EntityId;
  mentions?: CommentMention[];
}

interface WorkItemDetailsProps {
  activeTimer?: ActiveTimer;
  activeTimerTaskLabel?: string;
  activities: ActivityEvent[];
  availableTransitions: WorkflowTransition[];
  canComment: boolean;
  canEdit: boolean;
  canManageFinancials?: boolean;
  canManageWorklogs: boolean;
  canMove: boolean;
  canTrackTime: boolean;
  canWatch: boolean;
  comments: Comment[];
  budgetServices?: BudgetService[];
  collaboration?: WorkItemCollaborationAreaProps;
  currentUserId: EntityId;
  hierarchyAncestors: WorkItemView[];
  hierarchyChildren: WorkItemView[];
  isWatching: boolean;
  mode: TaskViewMode;
  onAddChild?: () => void;
  panelAvailable: boolean;
  panelWidth: number;
  onAddComment: (input: AddCommentInput) => ActionResult | void;
  onArchive: () => void;
  onDismiss: () => void;
  onDirtyChange?: (dirty: boolean) => void;
  onDeleteWorklog: (worklogId: EntityId) => ActionResult;
  onDiscardTimer: () => ActionResult;
  onLogWork: (input: LogWorkInput) => ActionResult;
  onModeChange: (mode: TaskViewMode) => void;
  onMove: () => void;
  onOpenRelatedItem: (itemId: EntityId) => boolean | void;
  onPanelWidthChange: (width: number) => void;
  onSave: (updates: WorkItemUpdateInput) => ActionResult;
  onStartTimer: () => ActionResult;
  onStopTimer: (description?: string) => ActionResult;
  onToggleBucket: () => void;
  onToggleWatch: () => void;
  onTransition: (transitionId: EntityId) => void;
  onUpdateWorklog: (worklogId: EntityId, input: UpdateWorklogInput) => ActionResult;
  projectItems: WorkItem[];
  resourceBookings?: ResourceBooking[];
  returnFocusRef?: RefObject<HTMLElement | null>;
  stages: ProjectStage[];
  types: WorkItemType[];
  users: User[];
  view: WorkItemView;
  watcherCount: number;
  worklogs: Worklog[];
}

interface WorkItemDraft {
  assigneeId: string;
  budgetServiceId: string;
  description: string;
  directStageId: string;
  dueDate: string;
  labels: string;
  originalEstimate: string;
  parentId: string;
  priority: WorkItemPriority;
  remainingEstimate: string;
  startDate: string;
  title: string;
  typeId: EntityId;
}

type DetailTab = "COMMENTS" | "ACTIVITY" | "TIME";

const ACTIVITY_COPY: Record<ActivityEvent["eventType"], string> = {
  PROJECT_CREATED: "создал проект",
  PROJECT_UPDATED: "обновил проект",
  PROJECT_ARCHIVED: "архивировал проект",
  RESOURCE_BOOKING_CREATED: "добавил бронирование ресурса",
  RESOURCE_BOOKING_UPDATED: "изменил бронирование ресурса",
  RESOURCE_BOOKING_DELETED: "удалил бронирование ресурса",
  RESOURCE_ABSENCE_CREATED: "добавил отсутствие",
  RESOURCE_ABSENCE_UPDATED: "изменил отсутствие",
  RESOURCE_ABSENCE_DELETED: "удалил отсутствие",
  STAGE_CREATED: "добавил этап",
  STAGE_UPDATED: "обновил этап",
  STAGE_REORDERED: "изменил порядок этапов",
  STAGE_DELETED: "удалил этап",
  WORK_ITEM_CREATED: "создал рабочий элемент",
  WORK_ITEM_UPDATED: "обновил поля",
  WORK_ITEM_MOVED: "перенёс задачу в другой проект",
  WORK_ITEM_ARCHIVED: "архивировал рабочий элемент",
  WORK_ITEM_STATUS_TRANSITIONED: "изменил статус",
  WORK_ITEM_PLANNING_BUCKET_CHANGED: "изменил очередь планирования",
  WORK_ITEM_SCHEDULED: "изменил планирование",
  COMMENT_ADDED: "добавил комментарий",
  WORKLOG_CREATED: "записал время",
  WORKLOG_UPDATED: "изменил запись времени",
  WORKLOG_DELETED: "удалил запись времени",
  TIMER_STARTED: "запустил таймер",
  TIMER_STOPPED: "остановил таймер",
  TIMER_DISCARDED: "сбросил таймер",
  USER_ADDED: "добавил пользователя",
  USER_UPDATED: "обновил профиль пользователя",
  USER_ROLE_CHANGED: "изменил роль пользователя",
  USER_STATUS_CHANGED: "изменил статус пользователя",
};

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

const META_DATE_FORMATTER = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  year: "numeric",
});

function createDraft(view: WorkItemView): WorkItemDraft {
  return {
    assigneeId: view.item.assigneeId ?? "",
    budgetServiceId: view.item.budgetServiceId ?? "",
    description: view.item.description ?? "",
    directStageId: view.item.directStageId ?? "",
    dueDate: view.item.dueDate ?? "",
    labels: view.item.labels.join(", "),
    originalEstimate:
      view.item.originalEstimateMinutes === undefined
        ? ""
        : formatDuration(view.item.originalEstimateMinutes),
    parentId: view.item.parentId ?? "",
    priority: view.item.priority,
    remainingEstimate:
      view.item.remainingEstimateMinutes === undefined
        ? ""
        : formatDuration(view.item.remainingEstimateMinutes),
    startDate: view.item.startDate ?? "",
    title: view.item.title,
    typeId: view.item.typeId,
  };
}

function draftsMatch(left: WorkItemDraft, right: WorkItemDraft): boolean {
  return (
    left.assigneeId === right.assigneeId &&
    left.budgetServiceId === right.budgetServiceId &&
    left.description === right.description &&
    left.directStageId === right.directStageId &&
    left.dueDate === right.dueDate &&
    left.labels === right.labels &&
    left.originalEstimate === right.originalEstimate &&
    left.parentId === right.parentId &&
    left.priority === right.priority &&
    left.remainingEstimate === right.remainingEstimate &&
    left.startDate === right.startDate &&
    left.title === right.title &&
    left.typeId === right.typeId
  );
}

type WorkItemDraftField = keyof WorkItemDraft;

const WORK_ITEM_DRAFT_FIELDS: readonly WorkItemDraftField[] = [
  "assigneeId",
  "budgetServiceId",
  "description",
  "directStageId",
  "dueDate",
  "labels",
  "originalEstimate",
  "parentId",
  "priority",
  "remainingEstimate",
  "startDate",
  "title",
  "typeId",
];

const WORK_ITEM_DRAFT_FIELD_NAMES: Record<WorkItemDraftField, string> = {
  assigneeId: "исполнитель",
  budgetServiceId: "финансовая услуга",
  description: "описание",
  directStageId: "этап",
  dueDate: "срок",
  labels: "метки",
  originalEstimate: "первоначальная оценка",
  parentId: "родитель",
  priority: "приоритет",
  remainingEstimate: "оставшееся время",
  startDate: "дата начала",
  title: "название",
  typeId: "тип задачи",
};

function conflictMessage(fields: readonly WorkItemDraftField[]): string {
  return `Коллега одновременно изменил поля: ${fields
    .map((field) => WORK_ITEM_DRAFT_FIELD_NAMES[field])
    .join(", ")}. Проверьте значения и измените конфликтующие поля ещё раз перед сохранением.`;
}

function isFormControl(target: EventTarget | null): target is HTMLElement {
  return (
    target instanceof HTMLElement &&
    Boolean(target.closest("input, textarea, select, [contenteditable='true']"))
  );
}

function formatMetaDate(value: string): string {
  return META_DATE_FORMATTER.format(new Date(value));
}

function toHierarchyItem(view: WorkItemView): WorkItemHierarchyItem {
  return {
    childCount: view.childCount,
    id: view.item.id,
    key: view.key,
    status: view.status,
    title: view.item.title,
    type: view.type,
  };
}

export function WorkItemDetails({
  activeTimer,
  activeTimerTaskLabel,
  activities,
  availableTransitions,
  canComment,
  canEdit,
  canManageFinancials = false,
  canManageWorklogs,
  canMove,
  canTrackTime,
  canWatch,
  comments,
  budgetServices = [],
  collaboration,
  currentUserId,
  hierarchyAncestors,
  hierarchyChildren,
  isWatching,
  mode,
  onAddChild,
  panelAvailable,
  panelWidth,
  onAddComment,
  onArchive,
  onDismiss,
  onDirtyChange,
  onDeleteWorklog,
  onDiscardTimer,
  onLogWork,
  onModeChange,
  onMove,
  onOpenRelatedItem,
  onPanelWidthChange,
  onSave,
  onStartTimer,
  onStopTimer,
  onToggleBucket,
  onToggleWatch,
  onTransition,
  onUpdateWorklog,
  projectItems,
  resourceBookings = [],
  returnFocusRef,
  stages,
  types,
  users,
  view,
  watcherCount,
  worklogs,
}: WorkItemDetailsProps) {
  const titleId = useId();
  const commentId = useId();
  const commentTextareaRef = useRef<HTMLTextAreaElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const [draft, setDraft] = useState<WorkItemDraft>(() => createDraft(view));
  const [savedDraft, setSavedDraft] = useState<WorkItemDraft>(() => createDraft(view));
  const draftRef = useRef(draft);
  const savedDraftRef = useRef(savedDraft);
  const conflictingFieldsRef = useRef<WorkItemDraftField[]>([]);
  const savePendingRef = useRef(false);
  const commentPendingRef = useRef(false);
  const [conflictingFields, setConflictingFields] = useState<WorkItemDraftField[]>([]);
  const [saving, setSaving] = useState(false);
  const [commentPending, setCommentPending] = useState(false);
  const [commentBody, setCommentBody] = useState("");
  const [commentMentions, setCommentMentions] = useState<CommentMention[]>([]);
  const [autoReplyMention, setAutoReplyMention] = useState<CommentMention>();
  const [replyToCommentId, setReplyToCommentId] = useState<EntityId>();
  const [activeTab, setActiveTab] = useState<DetailTab>("COMMENTS");
  const [error, setError] = useState<string>();
  const [closeGuardOpen, setCloseGuardOpen] = useState(false);
  const [livePanelWidth, setLivePanelWidth] = useState(() =>
    clampTaskPanelWidth(panelWidth),
  );
  const serverDraftVersion = JSON.stringify(createDraft(view));

  const isDirty =
    conflictingFields.length > 0 || !draftsMatch(draft, savedDraft);
  const selectedType = types.find((type) => type.id === draft.typeId);
  const parentOptions = useMemo(
    () =>
      projectItems.filter(
        (item) =>
          item.id !== view.item.id &&
          !item.archivedAt &&
          selectedType?.allowedParentTypeIds.includes(item.typeId),
      ),
    [projectItems, selectedType, view.item.id],
  );
  const projectStages = useMemo(
    () =>
      stages
        .filter((stage) => stage.projectId === view.item.projectId)
        .toSorted((left, right) => left.sequence - right.sequence),
    [stages, view.item.projectId],
  );
  const typeOptions = useMemo(() => getWorkItemTypeOptions(types), [types]);
  const priorityOptions = useMemo(() => getPriorityOptions(), []);
  const financialServices = useMemo(
    () =>
      budgetServices.filter(
        (service) =>
          !service.archivedAt || service.id === draft.budgetServiceId,
      ),
    [budgetServices, draft.budgetServiceId],
  );
  const selectedBudgetService = budgetServices.find(
    (service) => service.id === draft.budgetServiceId,
  );
  const timeSpentMinutes = useMemo(
    () =>
      worklogs
        .filter((worklog) => worklog.workItemId === view.item.id)
        .reduce((total, worklog) => total + worklog.durationMinutes, 0),
    [view.item.id, worklogs],
  );
  const mentionUsers = useMemo(
    () => users.filter((user) => user.status === "ACTIVE"),
    [users],
  );
  const replyTarget = replyToCommentId
    ? comments.find((comment) => comment.id === replyToCommentId)
    : undefined;
  const replyRoot = replyTarget
    ? getCommentReplyRoot(replyTarget, comments)
    : undefined;

  useEffect(() => {
    if (mode !== "DIALOG") return;
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (!dialog.open) {
      dialog.showModal();
    }

    return () => {
      if (dialog.open) {
        dialog.close();
      }
    };
  }, [mode]);

  useEffect(() => {
    const frame = window.requestAnimationFrame(() =>
      headingRef.current?.focus({ preventScroll: true }),
    );
    return () => window.cancelAnimationFrame(frame);
  }, [mode]);

  useEffect(() => {
    const returnTarget = returnFocusRef?.current ?? null;
    const itemId = view.item.id;
    return () => {
      window.setTimeout(() => {
        if (returnTarget?.isConnected) {
          returnTarget.focus();
          return;
        }

        const fallback = Array.from(
          document.querySelectorAll<HTMLElement>("[data-work-item-id]"),
        ).find((element) => element.dataset.workItemId === itemId);
        (fallback ?? document.querySelector<HTMLElement>(".app-main"))?.focus();
      }, 0);
    };
  }, [returnFocusRef, view.item.id]);

  useEffect(() => {
    onDirtyChange?.(isDirty);
  }, [isDirty, onDirtyChange]);

  useEffect(() => {
    const next = JSON.parse(serverDraftVersion) as WorkItemDraft;
    const previous = savedDraftRef.current;
    const current = draftRef.current;
    const merged = { ...current };
    const nextConflicts: WorkItemDraftField[] = [];

    for (const field of WORK_ITEM_DRAFT_FIELDS) {
      const userChanged = current[field] !== previous[field];
      const serverChanged = next[field] !== previous[field];
      const alreadyConflicted = conflictingFieldsRef.current.includes(field);

      if (!userChanged || current[field] === next[field]) {
        merged[field] = next[field] as never;
      } else if (serverChanged || alreadyConflicted) {
        nextConflicts.push(field);
      }
    }

    draftRef.current = merged;
    savedDraftRef.current = next;
    conflictingFieldsRef.current = nextConflicts;
    setDraft(merged);
    setSavedDraft(next);
    setConflictingFields(nextConflicts);
    if (nextConflicts.length > 0) {
      setError(conflictMessage(nextConflicts));
    }
  }, [serverDraftVersion]);

  useEffect(() => {
    if (mode !== "PANEL") return;

    function handleDocumentKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (document.querySelector("dialog[open]")) return;
      event.preventDefault();
      if (closeGuardOpen) {
        setCloseGuardOpen(false);
        return;
      }
      if (isDirty) {
        setCloseGuardOpen(true);
      } else {
        onDismiss();
      }
    }

    document.addEventListener("keydown", handleDocumentKeyDown);
    return () => document.removeEventListener("keydown", handleDocumentKeyDown);
  }, [closeGuardOpen, isDirty, mode, onDismiss]);

  function updateDraft(patch: Partial<WorkItemDraft>) {
    const next = { ...draftRef.current, ...patch };
    const changedFields = new Set(Object.keys(patch) as WorkItemDraftField[]);
    const nextConflicts = conflictingFieldsRef.current.filter(
      (field) => !changedFields.has(field),
    );
    draftRef.current = next;
    conflictingFieldsRef.current = nextConflicts;
    setDraft(next);
    setConflictingFields(nextConflicts);
    setError(
      nextConflicts.length > 0 ? conflictMessage(nextConflicts) : undefined,
    );
    setCloseGuardOpen(false);
  }

  async function handleSave(): Promise<boolean> {
    if (savePendingRef.current) {
      return false;
    }
    savePendingRef.current = true;
    setSaving(true);
    try {
      if (conflictingFieldsRef.current.length > 0) {
        setError(conflictMessage(conflictingFieldsRef.current));
        return false;
      }
      if (!draft.title.trim()) {
        setError("Название не может быть пустым.");
        return false;
      }
      if (draft.startDate && draft.dueDate && draft.startDate > draft.dueDate) {
        setError("Дата начала не может быть позже срока.");
        return false;
      }

      const originalEstimateMinutes = draft.originalEstimate.trim()
        ? parseDuration(draft.originalEstimate)
        : undefined;
      const remainingEstimateMinutes = draft.remainingEstimate.trim()
        ? parseDuration(draft.remainingEstimate)
        : undefined;
      if (draft.originalEstimate.trim() && originalEstimateMinutes === undefined) {
        setError("Первоначальная оценка: используйте формат 2н 4д 6ч 45м.");
        setActiveTab("TIME");
        return false;
      }
      if (draft.remainingEstimate.trim() && remainingEstimateMinutes === undefined) {
        setError("Оставшееся время: используйте формат 2н 4д 6ч 45м.");
        setActiveTab("TIME");
        return false;
      }

      const success = await onSave({
        assigneeId: draft.assigneeId || undefined,
        budgetServiceId: draft.budgetServiceId || undefined,
        description: draft.description.trim() || undefined,
        directStageId: draft.parentId ? undefined : draft.directStageId || undefined,
        dueDate: draft.dueDate || undefined,
        labels: draft.labels
          .split(",")
          .map((label) => label.trim())
          .filter(Boolean),
        originalEstimateMinutes,
        parentId: draft.parentId || undefined,
        priority: draft.priority,
        remainingEstimateMinutes,
        startDate: draft.startDate || undefined,
        title: draft.title.trim(),
        typeId: draft.typeId,
      });

      if (success) {
        savedDraftRef.current = draft;
        conflictingFieldsRef.current = [];
        setSavedDraft(draft);
        setConflictingFields([]);
        setError(undefined);
        setCloseGuardOpen(false);
      }
      return success;
    } finally {
      savePendingRef.current = false;
      setSaving(false);
    }
  }

  async function handleSaveAndClose() {
    if (await handleSave()) {
      onDismiss();
    }
  }

  function resetDraft() {
    draftRef.current = savedDraftRef.current;
    conflictingFieldsRef.current = [];
    setDraft(savedDraftRef.current);
    setConflictingFields([]);
    setError(undefined);
    setCloseGuardOpen(false);
  }

  function requestDismiss() {
    if (isDirty) {
      setCloseGuardOpen(true);
      return;
    }
    onDismiss();
  }

  async function handleAddComment() {
    if (commentPendingRef.current) return;
    const normalized = normalizeCommentDraft(commentBody, commentMentions);
    if (!normalized.body) return;
    commentPendingRef.current = true;
    setCommentPending(true);
    try {
      const result = await onAddComment({
        ...normalized,
        ...(replyRoot ? { parentCommentId: replyRoot.id } : {}),
      });
      if (result !== false) {
        setCommentBody("");
        setCommentMentions([]);
        setAutoReplyMention(undefined);
        setReplyToCommentId(undefined);
      }
    } finally {
      commentPendingRef.current = false;
      setCommentPending(false);
    }
  }

  function insertMention(userId: EntityId) {
    const user = mentionUsers.find((candidate) => candidate.id === userId);
    const textarea = commentTextareaRef.current;
    if (!user || !textarea) return;
    const inserted = insertCommentMention(
      commentBody,
      commentMentions,
      user,
      textarea.selectionStart,
      textarea.selectionEnd,
    );
    setCommentBody(inserted.body);
    setCommentMentions(inserted.mentions);
    if (autoReplyMention) {
      setAutoReplyMention(
        reconcileCommentMentions(
          commentBody,
          inserted.body,
          [autoReplyMention],
        )[0],
      );
    }
    window.requestAnimationFrame(() => {
      textarea.focus({ preventScroll: true });
      textarea.setSelectionRange(inserted.selectionStart, inserted.selectionEnd);
    });
  }

  function beginReply(commentId: EntityId) {
    const selected = comments.find((comment) => comment.id === commentId);
    if (!selected) return;
    setReplyToCommentId(selected.id);

    const base = removeTrackedCommentMention(
      commentBody,
      commentMentions,
      autoReplyMention,
    );
    setAutoReplyMention(undefined);

    const author = mentionUsers.find(
      (user) => user.id === selected.authorId && user.id !== currentUserId,
    );
    if (author && !base.mentions.some((mention) => mention.userId === author.id)) {
      const inserted = insertCommentMention(
        base.body,
        base.mentions,
        author,
        base.body.length,
        base.body.length,
      );
      setCommentBody(inserted.body);
      setCommentMentions(inserted.mentions);
      setAutoReplyMention(
        inserted.mentions.find(
          (mention) =>
            mention.userId === author.id &&
            !base.mentions.some(
              (candidate) =>
                candidate.userId === mention.userId &&
                candidate.start === mention.start &&
                candidate.end === mention.end,
            ),
        ),
      );
      window.requestAnimationFrame(() => {
        commentTextareaRef.current?.focus({ preventScroll: true });
        commentTextareaRef.current?.setSelectionRange(
          inserted.selectionStart,
          inserted.selectionEnd,
        );
      });
    } else {
      setCommentBody(base.body);
      setCommentMentions(base.mentions);
      window.requestAnimationFrame(() =>
        commentTextareaRef.current?.focus({ preventScroll: true }),
      );
    }
  }

  function cancelReply() {
    const next = removeTrackedCommentMention(
      commentBody,
      commentMentions,
      autoReplyMention,
    );
    setCommentBody(next.body);
    setCommentMentions(next.mentions);
    setAutoReplyMention(undefined);
    setReplyToCommentId(undefined);
  }

  function handleSurfaceKeyDown(event: ReactKeyboardEvent<HTMLElement>) {
    if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
      event.preventDefault();
      if (canEdit && isDirty) {
                        void handleSave();
      }
      return;
    }

    if (event.key === "Escape" && isFormControl(event.target)) {
      event.preventDefault();
      event.stopPropagation();
      event.target.blur();
    }
  }

  function handleDialogClick(event: ReactMouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) {
      requestDismiss();
    }
  }

  function handleResizePointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = livePanelWidth;

    function handlePointerMove(moveEvent: PointerEvent) {
      setLivePanelWidth(clampTaskPanelWidth(startWidth + startX - moveEvent.clientX));
    }

    function handlePointerUp(upEvent: PointerEvent) {
      const nextWidth = clampTaskPanelWidth(startWidth + startX - upEvent.clientX);
      setLivePanelWidth(nextWidth);
      onPanelWidthChange(nextWidth);
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    }

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp, { once: true });
  }

  function handleResizeKeyDown(event: ReactKeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const nextWidth = clampTaskPanelWidth(
      livePanelWidth + (event.key === "ArrowLeft" ? 24 : -24),
    );
    setLivePanelWidth(nextWidth);
    onPanelWidthChange(nextWidth);
  }

  const typeName = types.find((type) => type.id === draft.typeId)?.name ?? view.type.name;
  const assigneeName = users.find((user) => user.id === draft.assigneeId)?.displayName;
  const parentName = parentOptions.find((item) => item.id === draft.parentId)?.title;
  const directStageName = projectStages.find(
    (stage) => stage.id === draft.directStageId,
  )?.title;
  const draftOriginalMinutes = parseDuration(draft.originalEstimate);
  const draftRemainingMinutes = parseDuration(draft.remainingEstimate);
  const timeProgressBase =
    draftOriginalMinutes ??
    (draftRemainingMinutes === undefined
      ? undefined
      : timeSpentMinutes + draftRemainingMinutes);
  const timeProgress = timeProgressBase
    ? Math.min(100, Math.round((timeSpentMinutes / timeProgressBase) * 100))
    : 0;
  const readOnlyReason = canEdit
    ? undefined
    : "Недоступно: роль разрешает только просмотр.";

  const surface = (
    <section
      className="task-detail-surface"
      data-mode={mode.toLocaleLowerCase()}
      onKeyDown={handleSurfaceKeyDown}
    >
      <header className="task-detail-header">
        <div className="task-detail-heading">
          <div className="task-detail-breadcrumb">
            {selectedType ? <WorkItemTypeIcon type={selectedType} size={15} /> : null}
            <span>{view.project.key}</span>
            <span aria-hidden="true">/</span>
            <span>{view.key}</span>
            {isDirty ? <Badge tone="warning">Черновик</Badge> : null}
          </div>
          <h2 ref={headingRef} id={titleId} tabIndex={-1}>
            {view.key}: {draft.title || "Без названия"}
          </h2>
        </div>

        <div className="task-detail-header__actions">
          <Button
            aria-label={`${
              isWatching ? "Перестать наблюдать" : "Наблюдать"
            } за задачей. Наблюдателей: ${watcherCount}`}
            aria-pressed={isWatching}
            className="task-watch-button"
            disabled={!canWatch}
            size="sm"
            title={
              canWatch
                ? isWatching
                  ? "Перестать наблюдать за задачей"
                  : "Наблюдать за задачей"
                : "Наблюдение за задачей недоступно"
            }
            variant={isWatching ? "secondary" : "ghost"}
            onClick={onToggleWatch}
          >
            {isWatching ? (
              <BellOff size={15} aria-hidden="true" />
            ) : (
              <Bell size={15} aria-hidden="true" />
            )}
            <span>{isWatching ? "Вы наблюдаете" : "Наблюдать"}</span>
            <Badge tone={isWatching ? "accent" : "neutral"}>{watcherCount}</Badge>
          </Button>
          <a
            aria-label="Открыть задачу в новой вкладке"
            className="ui-icon-button ui-icon-button--ghost ui-icon-button--sm"
            href={workItemRoutePath(view.key, mode)}
            rel="noreferrer"
            target="_blank"
            title="Открыть задачу в новой вкладке"
          >
            <ExternalLink size={16} aria-hidden="true" />
          </a>
          <div className="task-view-switcher" role="group" aria-label="Вид задачи">
            <button
              type="button"
              aria-pressed={mode === "PANEL"}
              data-active={mode === "PANEL"}
              disabled={!panelAvailable}
              title={
                panelAvailable
                  ? "Открыть задачу в боковой панели"
                  : "Боковая панель доступна на широком экране"
              }
              onClick={() => onModeChange("PANEL")}
            >
              <PanelRight size={15} aria-hidden="true" />
              <span>Сбоку</span>
            </button>
            <button
              type="button"
              aria-pressed={mode === "DIALOG"}
              data-active={mode === "DIALOG"}
              title="Открыть задачу в диалоговом окне"
              onClick={() => onModeChange("DIALOG")}
            >
              <Maximize2 size={15} aria-hidden="true" />
              <span>Диалог</span>
            </button>
          </div>
          <IconButton label="Закрыть задачу" size="sm" onClick={requestDismiss}>
            <X size={18} />
          </IconButton>
        </div>
      </header>

      <div className="task-detail-toolbar">
        <VisualSelect
          ariaLabel="Статус"
          className="task-status-control"
          disabled={!canEdit || availableTransitions.length === 0}
          hideLabel
          label="Статус"
          name="work-item-status"
          onChange={(transitionId) => {
            if (transitionId !== "CURRENT") onTransition(transitionId);
          }}
          options={[
            {
              icon: (
                <span
                  className="select-status-dot"
                  style={{ backgroundColor: view.status.color }}
                />
              ),
              label: view.status.name,
              value: "CURRENT",
            },
            ...availableTransitions.map((transition) => ({
              description: "Перевести задачу",
              label: transition.name,
              value: transition.id,
            })),
          ]}
          value="CURRENT"
          variant="status"
        />
        <Button size="sm" variant="ghost" disabled={!canEdit} onClick={onToggleBucket}>
          <ArrowLeftRight size={14} aria-hidden="true" />
          {view.item.planningBucket === "BACKLOG" ? "В активную работу" : "В backlog"}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={!canMove || isDirty}
          title={
            isDirty
              ? "Сначала сохраните изменения задачи."
              : "Переместить задачу в другой проект"
          }
          onClick={onMove}
        >
          <FolderInput size={14} aria-hidden="true" />
          Переместить
        </Button>
      </div>

      <div className="task-detail-body">
        <section className="task-title-section" aria-labelledby={`${titleId}-field-label`}>
          <span className="sr-only" id={`${titleId}-field-label`}>
            Название
          </span>
          {canEdit ? (
            <div className="task-title-editor" data-editable="true" title="Редактировать: Название">
              <textarea
                name="work-item-title"
                rows={2}
                aria-label="Название"
                value={draft.title}
                aria-invalid={Boolean(error)}
                onChange={(event) => updateDraft({ title: event.target.value })}
              />
              <Pencil size={16} aria-hidden="true" />
            </div>
          ) : (
            <div className="task-title-editor" data-editable="false" title={readOnlyReason}>
              <h1>{draft.title}</h1>
              <LockKeyhole size={16} aria-hidden="true" />
            </div>
          )}
          {error ? <p className="task-field-error">{error}</p> : null}
        </section>

        <section className="task-description-section" data-editable={canEdit}>
          <header>
            <h3>Описание</h3>
            {canEdit ? <Pencil size={14} aria-hidden="true" /> : null}
          </header>
          {canEdit ? (
            <textarea
              name="work-item-description"
              rows={8}
              aria-label="Описание"
              value={draft.description}
              placeholder="Добавьте контекст, ожидаемый результат и критерии готовности."
              onChange={(event) => updateDraft({ description: event.target.value })}
            />
          ) : (
            <p>{draft.description || "Описание пока не добавлено."}</p>
          )}
        </section>

        <WorkItemHierarchySection
          addActionLabel={
            view.type.key === "EPIC"
              ? "Добавить дочернюю задачу"
              : "Добавить подзадачу"
          }
          ancestors={hierarchyAncestors.map(toHierarchyItem)}
          childItems={hierarchyChildren.map(toHierarchyItem)}
          childrenLabel={view.type.key === "EPIC" ? "Дочерние задачи" : "Подзадачи"}
          hideChildren={view.type.key === "SUBTASK"}
          onAddChild={!isDirty ? onAddChild : undefined}
          onOpenItem={onOpenRelatedItem}
        />

        <WorkItemResourcePlan
          bookings={resourceBookings}
          item={view.item}
          project={view.project}
          users={users}
        />

        {collaboration ? <WorkItemCollaborationArea {...collaboration} /> : null}

        <aside className="task-properties" aria-label="Свойства задачи">
          <h3>Свойства</h3>
          <WorkItemField
            label="Проект"
            editable={canMove && !isDirty}
            readOnlyReason={
              isDirty
                ? "Сначала сохраните изменения задачи."
                : canMove
                  ? undefined
                  : "Перенос задачи недоступен для этой роли."
            }
          >
            {canMove && !isDirty ? (
              <button
                className="task-project-move"
                type="button"
                title="Переместить задачу в другой проект"
                onClick={onMove}
              >
                <span>{view.project.name}</span>
                <FolderInput size={14} aria-hidden="true" />
              </button>
            ) : (
              <span>{view.project.name}</span>
            )}
          </WorkItemField>

          <WorkItemField
            label="Финансовая услуга"
            editable={canManageFinancials}
            readOnlyReason={
              canManageFinancials
                ? undefined
                : "Настройка бюджета доступна менеджерам проекта."
            }
          >
            {canManageFinancials ? (
              <VisualSelect
                ariaLabel="Финансовая услуга"
                className="task-property-choice"
                name="work-item-budget-service"
                onChange={(budgetServiceId) =>
                  updateDraft({ budgetServiceId })
                }
                options={[
                  {
                    label: "Не классифицировано",
                    description: "Не включать время задачи в показатели услуги",
                    value: "",
                  },
                  ...financialServices.map((service) => ({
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
                searchable={financialServices.length > 5}
                value={draft.budgetServiceId}
                variant="property"
              />
            ) : (
              <span>
                {selectedBudgetService?.name ?? "Не классифицировано"}
              </span>
            )}
          </WorkItemField>

          <WorkItemField
            label="Тип задачи"
            editable={canEdit}
            readOnlyReason={readOnlyReason}
          >
            {canEdit ? (
              <ChoicePicker
                ariaLabel="Тип задачи"
                className="task-property-choice"
                menuLabel="Выберите тип задачи"
                options={typeOptions}
                value={draft.typeId}
                onChange={(typeId) =>
                  updateDraft({
                    typeId,
                    parentId: "",
                    directStageId: "",
                  })
                }
              />
            ) : (
              <span className="task-property-value-with-icon">
                {selectedType ? <WorkItemTypeIcon type={selectedType} /> : null}
                {selectedType?.key === "EPIC" ? "Эпик" : typeName}
              </span>
            )}
          </WorkItemField>

          <WorkItemField label="Приоритет" editable={canEdit} readOnlyReason={readOnlyReason}>
            {canEdit ? (
              <ChoicePicker
                ariaLabel="Приоритет"
                className="task-property-choice"
                menuLabel="Выберите приоритет"
                options={priorityOptions}
                value={draft.priority}
                onChange={(priority) => updateDraft({ priority })}
              />
            ) : (
              <span className="task-property-value-with-icon">
                <PriorityIcon priority={draft.priority} />
                {PRIORITY_COPY[draft.priority].label}
              </span>
            )}
          </WorkItemField>

          <WorkItemField label="Исполнитель" editable={canEdit} readOnlyReason={readOnlyReason}>
            {canEdit ? (
              <VisualSelect
                ariaLabel="Исполнитель"
                className="task-property-choice"
                name="work-item-assignee"
                onChange={(assigneeId) => updateDraft({ assigneeId })}
                options={[
                  { label: "Не назначен", value: "" },
                  ...users.map((user) => ({
                    description: user.jobTitle,
                    disabled: user.status === "INACTIVE" && user.id !== draft.assigneeId,
                    icon: <Avatar name={user.displayName} size="sm" />,
                    keywords: [user.email],
                    label: user.displayName,
                    meta: user.status === "INACTIVE" ? "Неактивен" : undefined,
                    value: user.id,
                  })),
                ]}
                searchable={users.length > 5}
                value={draft.assigneeId}
                variant="property"
              />
            ) : (
              <span>{assigneeName ?? "Не назначен"}</span>
            )}
          </WorkItemField>

          <WorkItemField label="Родитель" editable={canEdit} readOnlyReason={readOnlyReason}>
            {canEdit ? (
              <VisualSelect
                ariaLabel="Родитель"
                className="task-property-choice"
                name="work-item-parent"
                onChange={(parentId) =>
                  updateDraft({
                    parentId,
                    ...(parentId ? { directStageId: "" } : {}),
                  })
                }
                options={[
                  { label: "Без родителя", value: "" },
                  ...parentOptions.map((item) => ({
                    keywords: [item.title, `${view.project.key}-${item.sequence}`],
                    label: item.title,
                    meta: `${view.project.key}-${item.sequence}`,
                    value: item.id,
                  })),
                ]}
                searchable={parentOptions.length > 5}
                value={draft.parentId}
                variant="property"
              />
            ) : (
              <span>{parentName ?? view.parent?.title ?? "Без родителя"}</span>
            )}
          </WorkItemField>

          <WorkItemField
            label="Этап"
            editable={canEdit && !draft.parentId}
            readOnlyReason={
              draft.parentId
                ? "Этап наследуется от родительской задачи."
                : readOnlyReason
            }
          >
            {canEdit && !draft.parentId ? (
              <VisualSelect
                ariaLabel="Этап"
                className="task-property-choice"
                name="work-item-stage"
                onChange={(directStageId) => updateDraft({ directStageId })}
                options={[
                  { label: "Без этапа", value: "" },
                  ...projectStages.map((stage) => ({
                    label: stage.title,
                    meta: `Этап ${stage.sequence}`,
                    value: stage.id,
                  })),
                ]}
                value={draft.directStageId}
                variant="property"
              />
            ) : (
              <span>
                {draft.parentId
                  ? view.effectiveStage?.title ?? "Без этапа"
                  : directStageName ?? view.effectiveStage?.title ?? "Без этапа"}
              </span>
            )}
          </WorkItemField>

          <WorkItemField
            label="Дата начала"
            icon={<CalendarRange size={14} />}
            editable={canEdit}
            readOnlyReason={readOnlyReason}
          >
            {canEdit ? (
              <input
                className="task-property-control"
                aria-label="Дата начала"
                name="work-item-start-date"
                type="date"
                value={draft.startDate}
                onChange={(event) => updateDraft({ startDate: event.target.value })}
              />
            ) : (
              <span>{formatFullDate(draft.startDate)}</span>
            )}
          </WorkItemField>

          <WorkItemField
            label="Срок"
            icon={<CalendarDays size={14} />}
            editable={canEdit}
            readOnlyReason={readOnlyReason}
          >
            {canEdit ? (
              <input
                className="task-property-control"
                aria-label="Срок"
                name="work-item-due-date"
                type="date"
                value={draft.dueDate}
                onChange={(event) => updateDraft({ dueDate: event.target.value })}
              />
            ) : (
              <span>{formatFullDate(draft.dueDate)}</span>
            )}
          </WorkItemField>

          <WorkItemField
            label="Учёт времени"
            icon={<Clock3 size={14} />}
            editable={canTrackTime}
            readOnlyReason={
              canTrackTime
                ? undefined
                : "Недоступно: роль не разрешает учитывать время."
            }
          >
            <button
              className="task-time-summary"
              type="button"
              title="Открыть журнал работ"
              onClick={() => setActiveTab("TIME")}
            >
              <span
                className="task-time-summary__progress"
                aria-hidden="true"
              >
                <i
                  style={{
                    width: `${timeProgress}%`,
                  }}
                />
              </span>
              <span>
                Затрачено {formatDuration(timeSpentMinutes)} · Осталось{" "}
                {draftRemainingMinutes === undefined
                  ? "не задано"
                  : formatDuration(draftRemainingMinutes)}
              </span>
            </button>
          </WorkItemField>

          <WorkItemField
            label="Метки"
            icon={<Tag size={14} />}
            editable={canEdit}
            readOnlyReason={readOnlyReason}
          >
            {canEdit ? (
              <input
                className="task-property-control"
                aria-label="Метки"
                name="work-item-labels"
                value={draft.labels}
                placeholder="модель, процессы"
                onChange={(event) => updateDraft({ labels: event.target.value })}
              />
            ) : (
              <span>{draft.labels || "Без меток"}</span>
            )}
          </WorkItemField>

          <div className="task-properties__meta">
            <span>Автор</span>
            <strong>{view.reporter.displayName}</strong>
            <span>Создано</span>
            <time dateTime={view.item.createdAt}>{formatMetaDate(view.item.createdAt)}</time>
            <span>Обновлено</span>
            <time dateTime={view.item.updatedAt}>{formatMetaDate(view.item.updatedAt)}</time>
          </div>
        </aside>

        {!canEdit ? (
          <p className="task-viewer-notice">
            <LockKeyhole size={15} aria-hidden="true" />
            Поля доступны только для чтения. Наведите на замок, чтобы увидеть причину.
          </p>
        ) : null}

        <section className="task-detail-activity-area">
          <div className="task-detail-tabs" role="tablist" aria-label="Работа с задачей">
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "COMMENTS"}
              data-active={activeTab === "COMMENTS"}
              onClick={() => setActiveTab("COMMENTS")}
            >
              <MessageCircle size={15} aria-hidden="true" />
              Комментарии
              <span>{comments.length}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "ACTIVITY"}
              data-active={activeTab === "ACTIVITY"}
              onClick={() => setActiveTab("ACTIVITY")}
            >
              <Link2 size={15} aria-hidden="true" />
              Активность
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "TIME"}
              data-active={activeTab === "TIME"}
              onClick={() => setActiveTab("TIME")}
            >
              <Clock3 size={15} aria-hidden="true" />
              Журнал работ
              <span>
                {worklogs.filter((worklog) => worklog.workItemId === view.item.id).length}
              </span>
            </button>
          </div>

          {activeTab === "COMMENTS" ? (
            <div className="task-comments" role="tabpanel">
              {canComment ? (
                <div className="comment-compose" data-replying={Boolean(replyTarget)}>
                  {replyTarget ? (
                    <div className="comment-reply-context" role="status">
                      <span>
                        Ответ для{" "}
                        <strong>
                          {users.find((user) => user.id === replyTarget.authorId)
                            ?.displayName ?? "пользователя"}
                        </strong>
                      </span>
                      <button
                        type="button"
                        onClick={cancelReply}
                      >
                        Отменить
                      </button>
                    </div>
                  ) : null}
                  <div className="comment-compose__editor">
                    <label className="sr-only" htmlFor={commentId}>
                      {replyTarget ? "Ответ на комментарий" : "Новый комментарий"}
                    </label>
                    <textarea
                      ref={commentTextareaRef}
                      id={commentId}
                      name="work-item-comment"
                      rows={3}
                      value={commentBody}
                      placeholder={
                        replyTarget
                          ? "Напишите ответ…"
                          : "Оставить комментарий…"
                      }
                      onChange={(event) => {
                        const nextMentions = reconcileCommentMentions(
                          commentBody,
                          event.target.value,
                          commentMentions,
                        );
                        setCommentMentions(nextMentions);
                        if (autoReplyMention) {
                          setAutoReplyMention(
                            reconcileCommentMentions(
                              commentBody,
                              event.target.value,
                              [autoReplyMention],
                            )[0],
                          );
                        }
                        setCommentBody(event.target.value);
                      }}
                      onKeyDown={(event) => {
                        if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
                          event.preventDefault();
                          event.stopPropagation();
                          void handleAddComment();
                        }
                      }}
                    />
                    <div className="comment-compose__actions">
                      <VisualSelect
                        ariaLabel="Упомянуть пользователя"
                        className="comment-mention-picker"
                        hideLabel
                        menuLabel="Упомянуть пользователя"
                        name="comment-mention"
                        onChange={insertMention}
                        options={[
                          {
                            disabled: true,
                            icon: <AtSign size={15} aria-hidden="true" />,
                            label: "Упомянуть",
                            value: "",
                          },
                          ...mentionUsers.map((user) => ({
                            description: user.email,
                            icon: <Avatar name={user.displayName} size="sm" />,
                            keywords: [user.email],
                            label: user.displayName,
                            value: user.id,
                          })),
                        ]}
                        searchable={mentionUsers.length > 5}
                        value=""
                        variant="compact"
                      />
                      <IconButton
                        label={replyTarget ? "Отправить ответ" : "Добавить комментарий"}
                        variant="accent"
                        disabled={!commentBody.trim() || commentPending}
                        onClick={() => void handleAddComment()}
                      >
                        <Send size={16} />
                      </IconButton>
                    </div>
                  </div>
                </div>
              ) : null}
              <CommentThreadList
                canReply={canComment}
                comments={comments}
                onReply={beginReply}
                users={users}
              />
            </div>
          ) : activeTab === "ACTIVITY" ? (
            <div className="task-activity" role="tabpanel">
              <ol>
                {activities
                  .toSorted((left, right) => right.occurredAt.localeCompare(left.occurredAt))
                  .slice(0, 16)
                  .map((activity) => {
                    const actor = users.find((user) => user.id === activity.actorId);
                    return (
                      <li key={activity.id}>
                        <span>{actor?.displayName ?? "Пользователь"}</span>{" "}
                        {ACTIVITY_COPY[activity.eventType]}
                        <time dateTime={activity.occurredAt}>
                          {DATE_TIME_FORMATTER.format(new Date(activity.occurredAt))}
                        </time>
                      </li>
                    );
                  })}
              </ol>
            </div>
          ) : (
            <TimeTrackingSection
              activeTimer={activeTimer}
              activeTimerTaskLabel={activeTimerTaskLabel}
              canManageWorklogs={canManageWorklogs}
              canTrackTime={canTrackTime}
              currentUserId={currentUserId}
              onDeleteWorklog={onDeleteWorklog}
              onDiscardTimer={onDiscardTimer}
              onLogWork={onLogWork}
              onOriginalEstimateChange={(originalEstimate) =>
                updateDraft({ originalEstimate })
              }
              onRemainingEstimateChange={(remainingEstimate) =>
                updateDraft({ remainingEstimate })
              }
              onStartTimer={onStartTimer}
              onStopTimer={onStopTimer}
              onUpdateWorklog={onUpdateWorklog}
              originalEstimate={draft.originalEstimate}
              remainingEstimate={draft.remainingEstimate}
              users={users}
              workItemId={view.item.id}
              worklogs={worklogs}
            />
          )}
        </section>
      </div>

      {closeGuardOpen ? (
        <div className="task-close-guard" role="alert">
          <div>
            <strong>Сохранить изменения?</strong>
            <span>Черновик останется открытым, пока вы не выберете действие.</span>
          </div>
          <div className="task-close-guard__actions">
            <Button
              size="sm"
              variant="primary"
              loading={saving}
              onClick={() => void handleSaveAndClose()}
            >
              Сохранить и закрыть
            </Button>
            <Button size="sm" onClick={onDismiss}>
              Не сохранять
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setCloseGuardOpen(false)}>
              Остаться
            </Button>
          </div>
        </div>
      ) : (
        <footer className="task-detail-footer">
          <div className="task-detail-footer__context">
            <IconButton
              label="Архивировать рабочий элемент"
              variant="danger"
              disabled={!canEdit}
              onClick={onArchive}
            >
              <Archive size={17} />
            </IconButton>
            <Badge tone={view.item.planningBucket === "BACKLOG" ? "neutral" : "accent"}>
              {view.item.planningBucket === "BACKLOG" ? "Backlog" : "Активная работа"}
            </Badge>
          </div>
          {canEdit ? (
            <div className="task-detail-footer__actions">
              <Button size="sm" variant="ghost" disabled={!isDirty} onClick={resetDraft}>
                Отменить
              </Button>
              <Button
                size="sm"
                variant="primary"
                disabled={!isDirty}
                loading={saving}
                onClick={() => void handleSave()}
              >
                <Save size={15} aria-hidden="true" />
                Сохранить
                <kbd>⌘/Ctrl ↵</kbd>
              </Button>
            </div>
          ) : null}
        </footer>
      )}
    </section>
  );

  if (mode === "DIALOG") {
    return (
      <dialog
        ref={dialogRef}
        className="task-detail-dialog"
        aria-labelledby={titleId}
        aria-modal="true"
        onClick={handleDialogClick}
        onCancel={(event) => {
          event.preventDefault();
          if (closeGuardOpen) {
            setCloseGuardOpen(false);
          } else {
            requestDismiss();
          }
        }}
      >
        {surface}
      </dialog>
    );
  }

  return (
    <aside
      className="task-detail-panel"
      aria-labelledby={titleId}
      style={{ width: `${livePanelWidth}px` }}
    >
      <div
        className="task-detail-resize-handle"
        role="separator"
        aria-label="Изменить ширину боковой панели"
        aria-orientation="vertical"
        aria-valuemin={420}
        aria-valuemax={720}
        aria-valuenow={livePanelWidth}
        tabIndex={0}
        title="Потяните, чтобы изменить ширину панели"
        onPointerDown={handleResizePointerDown}
        onKeyDown={handleResizeKeyDown}
      >
        <GripVertical size={14} aria-hidden="true" />
      </div>
      {surface}
    </aside>
  );
}
