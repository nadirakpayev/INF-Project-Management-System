import AlertCircle from "lucide-react/dist/esm/icons/alert-circle.mjs";
import CheckCircle2 from "lucide-react/dist/esm/icons/check-circle-2.mjs";
import Info from "lucide-react/dist/esm/icons/info.mjs";
import Search from "lucide-react/dist/esm/icons/search.mjs";
import X from "lucide-react/dist/esm/icons/x.mjs";
import {
  lazy,
  Suspense,
  useCallback,
  useDeferredValue,
  useEffect,
  useRef,
  useState,
} from "react";
import type { CSSProperties } from "react";

import { Avatar } from "../components/ui/Avatar";
import { IconButton } from "../components/ui/IconButton";
import type { VisualSelectOption } from "../components/ui/VisualSelect";
import { SEED_IDS } from "../data/seed";
import type {
  BulkUpdateWorkItemsInput,
  CreateResourceAbsenceInput,
  CreateResourceBookingInput,
  CreateProjectInput,
  DomainCommand,
  MoveWorkItemInput,
  UpdateProjectInput,
  UpdateResourceAbsenceInput,
  UpdateResourceBookingInput,
  UpdateWorkItemInput,
} from "../domain/commands";
import { can, getWorkspaceRole } from "../domain/permissions";
import { isSavedViewConfigurationWithinLimit } from "../domain/saved-view-limits";
import {
  getEffectiveStageId,
  getActivityWorkItemId,
  getProjectProgress,
  getStageProgress,
  getWorkItemAncestors,
  getWorkItemChildren,
  getWorkItemDescendants,
  getWorkItemKey,
  isOverdue,
} from "../domain/selectors";
import type {
  EntityId,
  PlanningBucket,
  SavedWorkItemViewQuery,
  SavedWorkItemViewSort,
  WorkItem,
  WorkspaceRole,
} from "../domain/types";
import { getAvailableTransitionsForItem } from "../domain/workflow";
import {
  AppSidebar,
  MobileBottomNav,
  MobileTopBar,
  type AppSection,
} from "../features/navigation/AppNavigation";
import { GlobalHeader } from "../features/navigation/GlobalHeader";
import type { BudgetServiceFormInput } from "../features/financials/BudgetServiceDialog";
import type { ProjectBudgetFormInput } from "../features/financials/ProjectBudgetDialog";
import type { ProjectFormInput } from "../features/projects/ProjectDialog";
import { ProjectHeader, type ProjectTab } from "../features/projects/ProjectHeader";
import type { StageMetric } from "../features/projects/ProjectOverview";
import type { StageFormInput } from "../features/projects/StageDialog";
import { StageRail } from "../features/projects/StageRail";
import type { UserDialogValues } from "../features/settings/UserDialog";
import { BacklogView } from "../features/work-items/BacklogView";
import { BulkActionBar } from "../features/work-items/BulkActionBar";
import { BulkEditDialog } from "../features/work-items/BulkEditDialog";
import type {
  BoardMoveDestination,
  BoardMoveValidation,
} from "../features/work-items/BoardView";
import {
  FilterToolbar,
} from "../features/work-items/FilterToolbar";
import {
  FilterBuilder,
  type FilterFieldDefinition,
} from "../features/work-items/FilterBuilder";
import {
  EMPTY_FILTERS,
  type WorkItemFilters,
} from "../features/work-items/work-item-filters";
import { MyWorkView } from "../features/work-items/MyWorkView";
import {
  QuickCreateDialog,
  type QuickCreateInput,
} from "../features/work-items/QuickCreateDialog";
import {
  SavedViewDialog,
  type SavedViewDialogMode,
  type SavedViewDialogValue,
} from "../features/work-items/SavedViewDialog";
import { SavedViewsBar } from "../features/work-items/SavedViewsBar";
import { ViewSortControl } from "../features/work-items/ViewSortControl";
import type { WorkItemUpdateInput } from "../features/work-items/WorkItemDetails";
import { WorkItemList } from "../features/work-items/WorkItemList";
import {
  applyWorkItemQuery,
  CURRENT_USER_FILTER_VALUE,
  EMPTY_WORK_ITEM_QUERY,
  getApplicableWorkItemQuery,
  hasAddressedWorkItemViewSearch,
  normalizeWorkItemQuery,
  normalizeWorkItemSort,
  parseWorkItemQuery,
  serializeWorkItemQuery,
  UNASSIGNED_FILTER_VALUE,
} from "../features/work-items/work-item-query";
import {
  getPriorityOptions,
  getWorkItemTypeOptions,
} from "../features/work-items/work-item-options";
import {
  buildWorkItemView,
  buildWorkItemViews,
  type WorkItemView,
} from "../features/work-items/view-model";
import { useDomainStore, type AppNotice } from "./useDomainStore";
import {
  DEFAULT_TASK_PANEL_WIDTH,
  loadAppPreferences,
  saveAppPreferences,
  type TaskViewMode,
} from "./preferences";
import {
  parseAppRoute,
  projectRoutePath,
  sectionRoutePath,
  workItemRoutePath,
  type AppRoute,
} from "./routes";
import "./app.css";

const WorkItemDetails = lazy(async () => {
  const module = await import("../features/work-items/WorkItemDetails");
  return { default: module.WorkItemDetails };
});

const BoardView = lazy(async () => {
  const module = await import("../features/work-items/BoardView");
  return { default: module.BoardView };
});

const ReleaseDashboard = lazy(async () => {
  const module = await import("../features/release/ReleaseDashboard");
  return { default: module.ReleaseDashboard };
});

const ProjectTimeline = lazy(async () => {
  const module = await import("../features/release/ProjectTimeline");
  return { default: module.ProjectTimeline };
});

const ProjectOverview = lazy(async () => {
  const module = await import("../features/projects/ProjectOverview");
  return { default: module.ProjectOverview };
});

const ProjectRegistry = lazy(async () => {
  const module = await import("../features/projects/ProjectRegistry");
  return { default: module.ProjectRegistry };
});

const ProjectDialog = lazy(async () => {
  const module = await import("../features/projects/ProjectDialog");
  return { default: module.ProjectDialog };
});

const StageDialog = lazy(async () => {
  const module = await import("../features/projects/StageDialog");
  return { default: module.StageDialog };
});

const MoveWorkItemDialog = lazy(async () => {
  const module = await import("../features/work-items/MoveWorkItemDialog");
  return { default: module.MoveWorkItemDialog };
});

const ResourcePlanningView = lazy(async () => {
  const module = await import("../features/planning/ResourcePlanningView");
  return { default: module.ResourcePlanningView };
});

const SettingsView = lazy(async () => {
  const module = await import("../features/settings/SettingsView");
  return { default: module.SettingsView };
});

const ProjectBudgetDialog = lazy(async () => {
  const module = await import("../features/financials/ProjectBudgetDialog");
  return { default: module.ProjectBudgetDialog };
});

const BudgetServiceDialog = lazy(async () => {
  const module = await import("../features/financials/BudgetServiceDialog");
  return { default: module.BudgetServiceDialog };
});

const DataManagementDialog = lazy(async () => {
  const module = await import("../features/settings/DataManagementDialog");
  return { default: module.DataManagementDialog };
});

const NotificationInboxView = lazy(async () => {
  const module = await import(
    "../features/notifications/NotificationInboxView"
  );
  return { default: module.NotificationInboxView };
});

const ProjectDecisionsView = lazy(async () => {
  const module = await import("../features/projects/ProjectDecisionsView");
  return { default: module.ProjectDecisionsView };
});

const FinancialPortfolioView = lazy(async () => {
  const module = await import("../features/financials/FinancialPortfolioView");
  return { default: module.FinancialPortfolioView };
});

const ProjectBudgetView = lazy(async () => {
  const module = await import("../features/financials/ProjectBudgetView");
  return { default: module.ProjectBudgetView };
});

type ProjectDialogState =
  | { mode: "CREATE" }
  | { mode: "EDIT"; projectId: EntityId };

type StageDialogState =
  | { mode: "CREATE" }
  | { mode: "EDIT"; stageId: EntityId };

type FinancialDialogState =
  | { type: "PROJECT_BUDGET"; projectId: EntityId }
  | { type: "CREATE_SERVICE"; projectId: EntityId }
  | { type: "EDIT_SERVICE"; projectId: EntityId; serviceId: EntityId };

interface SavedViewDialogState {
  mode: SavedViewDialogMode;
  sourceViewId?: EntityId;
}

interface CreateDialogState {
  destination?: BoardMoveDestination;
  parentId?: EntityId;
  typeId?: EntityId;
}

const initialPreferences = loadAppPreferences();
const initialBrowserRoute: AppRoute =
  typeof window === "undefined"
    ? { section: initialPreferences.section }
    : parseAppRoute(window.location.pathname, window.location.search);
const initialWorkItemView =
  typeof window === "undefined"
    ? { query: EMPTY_WORK_ITEM_QUERY, sort: [] as SavedWorkItemViewSort[] }
    : parseWorkItemQuery(window.location.search);
const initialSavedViewId =
  typeof window === "undefined"
    ? undefined
    : new URLSearchParams(window.location.search).get("viewId") ?? undefined;
const initialHasAddressedWorkItemView =
  typeof window !== "undefined" &&
  hasAddressedWorkItemViewSearch(window.location.search);

function getCurrentBrowserPath(): string {
  return typeof window === "undefined"
    ? "/overview"
    : `${window.location.pathname}${window.location.search}`;
}

function getLocalToday(): string {
  const now = new Date();
  return [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, "0"),
    String(now.getDate()).padStart(2, "0"),
  ].join("-");
}

function useLocalToday(): string {
  const [today, setToday] = useState(getLocalToday);

  useEffect(() => {
    const now = new Date();
    const nextDay = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
      0,
      0,
      1,
    );
    const timeout = window.setTimeout(() => setToday(getLocalToday()), nextDay.getTime() - now.getTime());
    return () => window.clearTimeout(timeout);
  }, [today]);

  return today;
}

function useTaskPanelAvailability(): boolean {
  const [available, setAvailable] = useState(() =>
    typeof window !== "undefined" && typeof window.matchMedia === "function"
      ? window.matchMedia("(min-width: 1100px)").matches
      : false,
  );

  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const query = window.matchMedia("(min-width: 1100px)");
    const handleChange = () => setAvailable(query.matches);
    handleChange();
    query.addEventListener("change", handleChange);
    return () => query.removeEventListener("change", handleChange);
  }, []);

  return available;
}

function createClientEntityId(prefix: string): string {
  if (globalThis.crypto?.randomUUID) {
    return `${prefix}-${globalThis.crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  return Boolean(
    target.closest("input, textarea, select, [contenteditable='true']"),
  );
}

function noticeIcon(tone: AppNotice["tone"]) {
  if (tone === "success") {
    return <CheckCircle2 size={17} />;
  }
  if (tone === "danger" || tone === "warning") {
    return <AlertCircle size={17} />;
  }
  return <Info size={17} />;
}

function matchesText(view: WorkItemView, query: string): boolean {
  if (!query) {
    return true;
  }
  const haystack = [
    view.key,
    view.item.title,
    view.item.description,
    view.project.name,
    view.project.key,
    view.type.name,
    ...(view.item.previousKeys ?? []),
    ...view.item.labels,
  ]
    .filter(Boolean)
    .join(" ")
    .toLocaleLowerCase("ru");
  return haystack.includes(query);
}

function filterViews(
  views: WorkItemView[],
  filters: WorkItemFilters,
  currentUserId: EntityId,
  query: string,
  isItemOverdue: (item: WorkItem) => boolean,
): WorkItemView[] {
  return views.filter((view) => {
    if (!matchesText(view, query)) return false;
    if (filters.typeId !== "ALL" && view.item.typeId !== filters.typeId) return false;
    if (filters.statusId !== "ALL" && view.item.statusId !== filters.statusId) return false;
    if (filters.assigneeId !== "ALL" && view.item.assigneeId !== filters.assigneeId)
      return false;
    if (filters.priority !== "ALL" && view.item.priority !== filters.priority) return false;
    if (
      filters.planningBucket !== "ALL" &&
      view.item.planningBucket !== filters.planningBucket
    )
      return false;
    if (filters.preset === "MINE" && view.item.assigneeId !== currentUserId) return false;
    if (
      filters.preset === "HIGH" &&
      view.item.priority !== "HIGH" &&
      view.item.priority !== "URGENT"
    )
      return false;
    if (filters.preset === "OVERDUE" && !isItemOverdue(view.item)) return false;
    return true;
  });
}

export function App() {
  const {
    canReplaceSharedState,
    dataMode,
    dismissNotice,
    dismissRecovery,
    deleteAttachment,
    downloadAttachment,
    execute,
    executeMany,
    exportData,
    importData,
    isReady,
    notice,
    previewImport,
    recovery,
    reset,
    setSharedSyncPaused,
    showNotice,
    state,
    syncStatus,
    uploadAttachment,
  } = useDomainStore();

  const [browserRoute, setBrowserRoute] = useState<AppRoute>(initialBrowserRoute);
  const [section, setSection] = useState<AppSection>(initialBrowserRoute.section);
  const [projectTab, setProjectTab] = useState<ProjectTab>(
    initialBrowserRoute.projectTab ?? initialPreferences.projectTab,
  );
  const [selectedProjectId, setSelectedProjectId] = useState<EntityId>(
    initialPreferences.selectedProjectId ?? SEED_IDS.projects.pmSystem,
  );
  const [selectedStageId, setSelectedStageId] = useState<EntityId | "ALL">("ALL");
  const [selectedWorkItemId, setSelectedWorkItemId] = useState<EntityId | undefined>(
    undefined,
  );
  const [selectedTaskDirty, setSelectedTaskDirty] = useState(false);
  const [taskViewMode, setTaskViewMode] = useState<TaskViewMode>(
    initialBrowserRoute.taskViewMode ?? initialPreferences.taskViewMode,
  );
  const [taskPanelWidth, setTaskPanelWidth] = useState(
    initialPreferences.taskPanelWidth,
  );
  const [filters, setFilters] = useState<WorkItemFilters>(() =>
    initialHasAddressedWorkItemView
      ? { ...EMPTY_FILTERS }
      : initialPreferences.filters,
  );
  const [workItemQuery, setWorkItemQuery] = useState<SavedWorkItemViewQuery>(
    initialWorkItemView.query,
  );
  const [workItemQueryDraft, setWorkItemQueryDraft] =
    useState<SavedWorkItemViewQuery>(initialWorkItemView.query);
  const [workItemSort, setWorkItemSort] = useState<SavedWorkItemViewSort[]>(
    initialWorkItemView.sort,
  );
  const [activeSavedViewId, setActiveSavedViewId] = useState<EntityId | undefined>(
    initialSavedViewId,
  );
  const [viewFiltersOpen, setViewFiltersOpen] = useState(
    initialWorkItemView.query.conditions.length > 0 ||
      initialWorkItemView.sort.length > 0,
  );
  const [savedViewDialog, setSavedViewDialog] =
    useState<SavedViewDialogState>();
  const [selectedWorkItemIds, setSelectedWorkItemIds] = useState<Set<EntityId>>(
    () => new Set(),
  );
  const [bulkDraft, setBulkDraft] = useState<BulkUpdateWorkItemsInput>({});
  const [bulkDialogOpen, setBulkDialogOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [createDialog, setCreateDialog] = useState<CreateDialogState>();
  const [projectDialog, setProjectDialog] = useState<ProjectDialogState>();
  const [stageDialog, setStageDialog] = useState<StageDialogState>();
  const [financialDialog, setFinancialDialog] =
    useState<FinancialDialogState>();
  const [moveDialogOpen, setMoveDialogOpen] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [dataDialogOpen, setDataDialogOpen] = useState(Boolean(recovery));
  const searchInputRef = useRef<HTMLInputElement>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);
  const workItemReturnFocusRef = useRef<HTMLElement | null>(null);
  const workItemReturnUrlRef = useRef<string | undefined>(undefined);
  const lastAcceptedBrowserPathRef = useRef(getCurrentBrowserPath());
  const deferredSearch = useDeferredValue(search.trim().toLocaleLowerCase("ru"));
  const today = useLocalToday();
  const taskPanelAvailable = useTaskPanelAvailability();

  const updateBrowserPath = useCallback(
    (
      path: string,
      options?: { replace?: boolean; preserveWorkItemQueryDraft?: boolean },
    ) => {
      if (typeof window === "undefined") return;
      const currentPath = getCurrentBrowserPath();
      if (currentPath !== path) {
        if (options?.replace) {
          window.history.replaceState({}, "", path);
        } else {
          window.history.pushState({}, "", path);
        }
      }
      lastAcceptedBrowserPathRef.current = path;
      const nextRoute = parseAppRoute(
        window.location.pathname,
        window.location.search,
      );
      const nextWorkItemView = parseWorkItemQuery(nextRoute.search ?? "");
      if (hasAddressedWorkItemViewSearch(nextRoute.search ?? "")) {
        setFilters({ ...EMPTY_FILTERS });
        setSelectedStageId("ALL");
        setSearch("");
      }
      setBrowserRoute(nextRoute);
      setWorkItemQuery(nextWorkItemView.query);
      if (!options?.preserveWorkItemQueryDraft) {
        setWorkItemQueryDraft(nextWorkItemView.query);
      }
      setWorkItemSort(nextWorkItemView.sort);
      setActiveSavedViewId(
        new URLSearchParams(nextRoute.search ?? "").get("viewId") ?? undefined,
      );
      if (
        nextWorkItemView.query.conditions.length > 0 ||
        nextWorkItemView.sort.length > 0
      ) {
        setViewFiltersOpen(true);
      }
    },
    [],
  );

  const sharedSyncPaused =
    selectedTaskDirty ||
    Boolean(createDialog) ||
    Boolean(projectDialog) ||
    Boolean(stageDialog) ||
    Boolean(financialDialog) ||
    moveDialogOpen ||
    section === "SETTINGS";

  useEffect(() => {
    setSharedSyncPaused(sharedSyncPaused);
  }, [setSharedSyncPaused, sharedSyncPaused]);

  useEffect(
    () => () => setSharedSyncPaused(false),
    [setSharedSyncPaused],
  );

  useEffect(() => {
    function handlePopState() {
      const nextPath = getCurrentBrowserPath();
      if (
        selectedTaskDirty &&
        !window.confirm(
          "Есть несохраненные изменения задачи. Покинуть экран без сохранения?",
        )
      ) {
        window.history.pushState({}, "", lastAcceptedBrowserPathRef.current);
        return;
      }
      lastAcceptedBrowserPathRef.current = nextPath;
      setSelectedWorkItemIds(new Set());
      setBulkDraft({});
      setBulkDialogOpen(false);
      updateBrowserPath(nextPath, { replace: true });
    }

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [selectedTaskDirty, updateBrowserPath]);

  useEffect(() => {
    if (!selectedTaskDirty) return;
    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [selectedTaskDirty]);

  const activeProjects = state.projects.filter((project) => !project.archivedAt);
  const activeProjectIds = new Set(activeProjects.map((project) => project.id));
  const selectedProject =
    activeProjects.find((project) => project.id === selectedProjectId) ??
    activeProjects[0] ??
    state.projects[0];
  if (!selectedProject) {
    throw new Error("В рабочей области отсутствуют проекты.");
  }

  const currentUser =
    state.users.find((user) => user.id === state.currentUserId) ?? state.users[0];
  if (!currentUser) {
    throw new Error("В рабочей области отсутствуют пользователи.");
  }
  const workspace = state.workspaces[0];
  if (!workspace) {
    throw new Error("Рабочая область не найдена.");
  }
  const workspaceId = workspace.id;
  const currentRole: WorkspaceRole =
    getWorkspaceRole(state, currentUser.id, workspaceId) ?? "VIEWER";
  const workspaceUserRecords = state.users.flatMap((user) => {
    const role = getWorkspaceRole(state, user.id, workspaceId);
    return role ? [{ role, user }] : [];
  });
  const activeUserOptions = workspaceUserRecords.filter(
    ({ user }) => user.status === "ACTIVE",
  );
  const currentNotifications = (state.notifications ?? []).filter(
    (notification) => notification.userId === currentUser.id,
  );
  const unreadNotificationCount = currentNotifications.filter(
    (notification) => !notification.readAt,
  ).length;

  const canCreate = can(currentRole, "CREATE_WORK_ITEMS");
  const canEdit = can(currentRole, "EDIT_WORK_ITEMS");
  const canTransition = can(currentRole, "TRANSITION_WORK_ITEMS");
  const canComment = can(currentRole, "ADD_COMMENTS");
  const canTrackTime = can(currentRole, "TRACK_TIME");
  const canManageWorklogs = can(currentRole, "MANAGE_WORKLOGS");
  const canManageProjects = can(currentRole, "MANAGE_PROJECTS");
  const canManageStages = can(currentRole, "MANAGE_STAGES");
  const canManageWorkspace = can(currentRole, "MANAGE_WORKSPACE");
  const canManageResources = can(currentRole, "MANAGE_RESOURCES");
  const selectedProjectIsMutable = !selectedProject.archivedAt;
  const selectedProjectResourcePlanIsMutable =
    selectedProjectIsMutable &&
    selectedProject.status !== "ARCHIVED" &&
    selectedProject.status !== "COMPLETED";
  const canCreateInProject = canCreate && selectedProjectIsMutable;
  const canEditInProject = canEdit && selectedProjectIsMutable;
  const canManageProject = canManageProjects && selectedProjectIsMutable;
  const canManageProjectStages = canManageStages && selectedProjectIsMutable;
  const canCreateAnywhere = canCreate && activeProjects.length > 0;

  const projectStages = state.stages.filter(
    (stage) => stage.projectId === selectedProject.id,
  );
  const projectItems = state.workItems.filter(
    (item) => item.projectId === selectedProject.id && !item.archivedAt,
  );
  const projectViews = buildWorkItemViews(state, projectItems);
  const stageFilteredViews = projectViews.filter((view) => {
    if (selectedStageId === "ALL") return true;
    return getEffectiveStageId(state, view.item) === selectedStageId;
  });
  const quickFilteredProjectViews = filterViews(
    stageFilteredViews,
    filters,
    currentUser.id,
    deferredSearch,
    (item) => isOverdue(state, item, today),
  );
  const filteredProjectViews = applyWorkItemQuery(
    quickFilteredProjectViews,
    workItemQuery,
    { currentUserId: currentUser.id, today },
    workItemSort,
  );

  const backlogViews = filteredProjectViews.filter(
    (view) => view.item.planningBucket === "BACKLOG",
  );
  const activeBoardViews = filteredProjectViews.filter(
    (view) => view.item.planningBucket === "ACTIVE",
  );

  const quickFilteredAllTaskViews = filterViews(
      buildWorkItemViews(
        state,
        state.workItems.filter(
          (item) => !item.archivedAt && activeProjectIds.has(item.projectId),
        ),
      ),
      filters,
      currentUser.id,
      deferredSearch,
      (item) => isOverdue(state, item, today),
    );
  const allTaskViews = applyWorkItemQuery(
    quickFilteredAllTaskViews,
    workItemQuery,
    { currentUserId: currentUser.id, today },
    workItemSort,
  );
  const myWorkViews = allTaskViews.filter(
    (view) => view.item.assigneeId === currentUser.id,
  );

  const selectedItem = selectedWorkItemId
    ? state.workItems.find(
        (item) => item.id === selectedWorkItemId && !item.archivedAt,
      )
    : undefined;
  const selectedView = selectedItem ? buildWorkItemView(state, selectedItem) : undefined;
  const selectedHierarchyAncestors = selectedItem
    ? getWorkItemAncestors(state, selectedItem, { includeArchived: false }).map((item) =>
        buildWorkItemView(state, item),
      )
    : [];
  const selectedHierarchyChildren = selectedItem
    ? getWorkItemChildren(state, selectedItem.id, { includeArchived: false }).map((item) =>
        buildWorkItemView(state, item),
      )
    : [];
  const selectedDescendantIds = new Set(
    selectedItem
      ? getWorkItemDescendants(state, selectedItem.id).map((item) => item.id)
      : [],
  );
  const selectedChildTypes = selectedView
    ? state.workItemTypes.filter(
        (type) =>
          type.hierarchyLevel > selectedView.type.hierarchyLevel &&
          type.allowedParentTypeIds.includes(selectedView.type.id),
      )
    : [];
  const defaultSelectedChildType =
    selectedChildTypes.find((type) => type.key === "TASK") ??
    selectedChildTypes.find((type) => type.key === "SUBTASK") ??
    selectedChildTypes[0];
  const activeTimer = state.activeTimers.find(
    (timer) => timer.userId === currentUser.id,
  );
  const activeTimerItem = activeTimer
    ? state.workItems.find((item) => item.id === activeTimer.workItemId)
    : undefined;
  const activeTimerTaskLabel = activeTimerItem
    ? `${getWorkItemKey(state, activeTimerItem)} · ${activeTimerItem.title}`
    : undefined;
  const effectiveTaskViewMode: TaskViewMode = taskPanelAvailable
    ? taskViewMode
    : "DIALOG";
  const taskDialogOpen = Boolean(selectedView && effectiveTaskViewMode === "DIALOG");
  const persistedWorkItemId = selectedView ? selectedWorkItemId : undefined;
  const selectedItemIsMutable = selectedItem
    ? activeProjectIds.has(selectedItem.projectId)
    : false;
  const selectedItemWatcherIds = selectedItem?.watcherIds ?? [];
  const selectedItemIsWatched = selectedItemWatcherIds.includes(currentUser.id);
  const availableTransitions =
    selectedItem && canTransition && selectedItemIsMutable
      ? getAvailableTransitionsForItem(state, selectedItem, currentUser.id)
      : [];

  const currentSavedViewLocation =
    section === "PROJECT"
      ? ({ type: "PROJECT", projectId: selectedProject.id } as const)
      : ({ type: "WORKSPACE" } as const);
  const availableSavedViews = state.savedWorkItemViews.filter((view) => {
    if (view.workspaceId !== workspaceId) return false;
    if (view.visibility === "PERSONAL" && view.ownerId !== currentUser.id) {
      return false;
    }
    if (view.location.type !== currentSavedViewLocation.type) return false;
    return (
      view.location.type === "WORKSPACE" ||
      (currentSavedViewLocation.type === "PROJECT" &&
        view.location.projectId === currentSavedViewLocation.projectId)
    );
  });
  const activeSavedView = availableSavedViews.find(
    (view) => view.id === activeSavedViewId,
  );
  const favoriteViewIds = new Set(
    state.savedViewFavorites
      .filter((favorite) => favorite.userId === currentUser.id)
      .map((favorite) => favorite.viewId),
  );
  const currentViewSignature = serializeWorkItemQuery(
    normalizeWorkItemQuery(workItemQuery),
    normalizeWorkItemSort(workItemSort),
  ).toString();
  const activeViewSignature = activeSavedView
    ? serializeWorkItemQuery(activeSavedView.query, activeSavedView.sort).toString()
    : "";
  const isCurrentViewDirty = activeSavedView
    ? currentViewSignature !== activeViewSignature
    : workItemQuery.conditions.length > 0 || workItemSort.length > 0;

  const typeFilterOptions = getWorkItemTypeOptions(state.workItemTypes);
  const statusFilterOptions: VisualSelectOption<string>[] = state.workflowStatuses
    .toSorted((left, right) => left.order - right.order)
    .map((status) => ({
      icon: (
        <span
          className="select-status-dot"
          style={{ backgroundColor: status.color }}
        />
      ),
      label: status.name,
      value: status.id,
    }));
  const assigneeFilterOptions: VisualSelectOption<string>[] = [
    {
      label: "Текущий пользователь",
      value: CURRENT_USER_FILTER_VALUE,
    },
    { label: "Не назначено", value: UNASSIGNED_FILTER_VALUE },
    ...activeUserOptions.map(({ user }) => ({
      icon: <Avatar name={user.displayName} size="sm" />,
      keywords: [user.email],
      label: user.displayName,
      value: user.id,
    })),
  ];
  const priorityFilterOptions = getPriorityOptions();
  const projectFilterOptions: VisualSelectOption<string>[] = activeProjects.map(
    (project) => ({
      description: project.key,
      label: project.name,
      value: project.id,
    }),
  );
  const stagesForFilters =
    currentSavedViewLocation.type === "PROJECT" ? projectStages : state.stages;
  const stageFilterOptions: VisualSelectOption<string>[] = stagesForFilters.map(
    (stage) => ({
      description:
        currentSavedViewLocation.type === "WORKSPACE"
          ? state.projects.find((project) => project.id === stage.projectId)?.name
          : undefined,
      label: stage.title,
      value: stage.id,
    }),
  );
  const filterFieldDefinitions: FilterFieldDefinition[] = [
    {
      field: "TYPE",
      label: "Тип задачи",
      operators: ["IS", "IS_NOT", "IN", "NOT_IN"],
      options: typeFilterOptions,
      valueKind: "SELECT",
    },
    {
      field: "STATUS",
      label: "Статус",
      operators: ["IS", "IS_NOT", "IN", "NOT_IN"],
      options: statusFilterOptions,
      valueKind: "SELECT",
    },
    {
      field: "ASSIGNEE",
      label: "Исполнитель",
      operators: ["IS", "IS_NOT", "IN", "NOT_IN", "IS_EMPTY", "IS_NOT_EMPTY"],
      options: assigneeFilterOptions,
      searchable: true,
      valueKind: "SELECT",
    },
    {
      field: "PRIORITY",
      label: "Приоритет",
      operators: ["IS", "IS_NOT", "IN", "NOT_IN"],
      options: priorityFilterOptions,
      valueKind: "SELECT",
    },
    {
      field: "PLANNING_BUCKET",
      label: "Планирование",
      operators: ["IS", "IS_NOT", "IN", "NOT_IN"],
      options: [
        { label: "Backlog", value: "BACKLOG" },
        { label: "Активная работа", value: "ACTIVE" },
      ],
      valueKind: "SELECT",
    },
    {
      field: "PROJECT",
      label: "Проект",
      operators: ["IS", "IS_NOT", "IN", "NOT_IN"],
      options: projectFilterOptions,
      searchable: true,
      valueKind: "SELECT",
    },
    {
      field: "STAGE",
      label: "Этап",
      operators: ["IS", "IS_NOT", "IN", "NOT_IN", "IS_EMPTY", "IS_NOT_EMPTY"],
      options: stageFilterOptions,
      searchable: stageFilterOptions.length > 6,
      valueKind: "SELECT",
    },
    {
      field: "LABEL",
      label: "Метка",
      operators: ["IS", "IS_NOT", "CONTAINS", "IS_EMPTY", "IS_NOT_EMPTY"],
      placeholder: "Например, frontend",
      valueKind: "TEXT",
    },
    {
      field: "DUE_DATE",
      label: "Срок",
      operators: [
        "IS",
        "IS_NOT",
        "BEFORE",
        "AFTER",
        "ON_OR_BEFORE",
        "ON_OR_AFTER",
        "IS_EMPTY",
        "IS_NOT_EMPTY",
      ],
      valueKind: "DATE",
    },
  ];

  const selectableViews =
    section === "PROJECT" && projectTab === "BACKLOG"
      ? backlogViews
      : section === "PROJECT" && projectTab === "LIST"
        ? filteredProjectViews
        : section === "ALL_TASKS"
          ? allTaskViews
          : [];
  const selectedBulkViews = selectableViews.filter((view) =>
    selectedWorkItemIds.has(view.item.id),
  );
  const selectedBulkProjectIds = new Set(
    selectedBulkViews.map((view) => view.item.projectId),
  );
  const bulkStatusOptions: VisualSelectOption<string>[] = statusFilterOptions.map(
    (option) => ({
      ...option,
      disabled:
        selectedBulkViews.length > 0 &&
        !selectedBulkViews.every(
          (view) =>
            view.item.statusId === option.value ||
            getAvailableTransitionsForItem(state, view.item, currentUser.id).some(
              (transition) => transition.toStatusId === option.value,
            ),
        ),
      description:
        selectedBulkViews.length > 0 &&
        !selectedBulkViews.every(
          (view) =>
            view.item.statusId === option.value ||
            getAvailableTransitionsForItem(state, view.item, currentUser.id).some(
              (transition) => transition.toStatusId === option.value,
            ),
        )
          ? "Недоступно хотя бы для одной выбранной задачи"
          : undefined,
    }),
  );
  const bulkAssigneeOptions: VisualSelectOption<string>[] = activeUserOptions.map(
    ({ user }) => ({
      icon: <Avatar name={user.displayName} size="sm" />,
      keywords: [user.email],
      label: user.displayName,
      value: user.id,
    }),
  );
  const bulkPriorityOptions = getPriorityOptions();
  const bulkPlanningOptions: VisualSelectOption<PlanningBucket>[] = [
    { label: "Backlog", value: "BACKLOG" },
    { label: "Активная работа", value: "ACTIVE" },
  ];
  const bulkStageOptions: VisualSelectOption<string>[] =
    selectedBulkProjectIds.size === 1
      ? state.stages
          .filter(
            (stage) => stage.projectId === [...selectedBulkProjectIds][0],
          )
          .map((stage) => ({ label: stage.title, value: stage.id }))
      : [];

  const visibleProjects = state.projects.filter((project) => {
    if (!showArchived && project.archivedAt) return false;
    if (!deferredSearch) return true;
    return `${project.key} ${project.name} ${project.summary ?? ""}`
      .toLocaleLowerCase("ru")
      .includes(deferredSearch);
  });

  const progressByProject = Object.fromEntries(
    state.projects.map((project) => [project.id, getProjectProgress(state, project.id)]),
  );

  const stageMetrics: StageMetric[] = projectStages.map((stage) => {
    const items = projectItems.filter(
      (item) => getEffectiveStageId(state, item) === stage.id,
    );
    const done = items.filter(
      (item) => state.workflowStatuses.find((status) => status.id === item.statusId)?.category === "DONE",
    ).length;
    return {
      done,
      open: items.length - done,
      overdue: items.filter((item) => isOverdue(state, item, today)).length,
      progress: getStageProgress(state, stage.id),
      stage,
    };
  });

  useEffect(() => {
    if (!isReady) return;
    const frame = window.requestAnimationFrame(() => {
      if (browserRoute.workItemKey) {
        const requestedKey = browserRoute.workItemKey.toLocaleUpperCase("ru");
        const item = state.workItems.find((candidate) => {
          if (candidate.archivedAt) return false;
          const currentKey = getWorkItemKey(state, candidate).toLocaleUpperCase("ru");
          return (
            currentKey === requestedKey ||
            candidate.previousKeys?.some(
              (key) => key.toLocaleUpperCase("ru") === requestedKey,
            )
          );
        });
        const project = item
          ? state.projects.find(
              (candidate) =>
                candidate.id === item.projectId && !candidate.archivedAt,
            )
          : undefined;
        if (!item || !project) {
          setSelectedWorkItemId(undefined);
          setSelectedTaskDirty(false);
          setSection("ALL_TASKS");
          updateBrowserPath(sectionRoutePath("ALL_TASKS"), { replace: true });
          showNotice(
            "Задача по этой ссылке не найдена или находится в архиве.",
            "warning",
          );
          return;
        }

        if (selectedWorkItemId !== item.id) {
          setSelectedTaskDirty(false);
          setSelectedWorkItemId(item.id);
        }
        setSelectedProjectId(project.id);
        setSelectedStageId("ALL");
        setSection("PROJECT");
        if (browserRoute.taskViewMode) {
          setTaskViewMode(browserRoute.taskViewMode);
        }

        const canonicalPath = workItemRoutePath(
          getWorkItemKey(state, item),
          browserRoute.taskViewMode ?? taskViewMode,
        );
        if (getCurrentBrowserPath() !== canonicalPath) {
          updateBrowserPath(canonicalPath, { replace: true });
        }
        return;
      }

      if (browserRoute.projectKey) {
        const project = state.projects.find(
          (candidate) =>
            !candidate.archivedAt &&
            candidate.key.toLocaleUpperCase("ru") ===
              browserRoute.projectKey?.toLocaleUpperCase("ru"),
        );
        if (!project) {
          setSelectedWorkItemId(undefined);
          setSelectedTaskDirty(false);
          setSection("PROJECTS");
          updateBrowserPath(sectionRoutePath("PROJECTS"), { replace: true });
          showNotice(
            "Проект по этой ссылке не найден или находится в архиве.",
            "warning",
          );
          return;
        }

        const nextTab = browserRoute.projectTab ?? "BOARD";
        setSelectedWorkItemId(undefined);
        setSelectedTaskDirty(false);
        setSelectedProjectId(project.id);
        setSelectedStageId("ALL");
        setProjectTab(nextTab);
        setSection("PROJECT");
        const canonicalPath = `${projectRoutePath(project.key, nextTab)}${
          browserRoute.search ?? ""
        }`;
        if (getCurrentBrowserPath() !== canonicalPath) {
          updateBrowserPath(canonicalPath, { replace: true });
        }
        return;
      }

      const nextSection =
        browserRoute.section === "PROJECT" ? "DASHBOARD" : browserRoute.section;
      setSelectedWorkItemId(undefined);
      setSelectedTaskDirty(false);
      setSelectedStageId("ALL");
      setSection(nextSection);
      const canonicalPath = `${sectionRoutePath(nextSection)}${
        browserRoute.search ?? ""
      }`;
      if (getCurrentBrowserPath() !== canonicalPath) {
        updateBrowserPath(canonicalPath, { replace: true });
      }
    });
    return () => window.cancelAnimationFrame(frame);
  }, [
    browserRoute,
    isReady,
    selectedWorkItemId,
    showNotice,
    state,
    taskViewMode,
    updateBrowserPath,
  ]);

  useEffect(() => {
    if (selectedView) {
      document.title = `${selectedView.key} · ${selectedView.item.title} | INF Project`;
      return;
    }
    if (section === "PROJECT") {
      document.title = `${selectedProject.name} | INF Project`;
      return;
    }
    const sectionTitles: Record<Exclude<AppSection, "PROJECT">, string> = {
      ALL_TASKS: "Все задачи",
      DASHBOARD: "Обзор",
      INBOX: "Входящие",
      MY_WORK: "Моя работа",
      PROJECTS: "Проекты",
      RESOURCES: "Ресурсы",
      FINANCIALS: "Финансы",
      SETTINGS: "Настройки",
    };
    document.title = `${sectionTitles[section]} | INF Project`;
  }, [section, selectedProject.name, selectedView]);

  useEffect(() => {
    saveAppPreferences({
      section,
      projectTab,
      selectedProjectId: selectedProject.id,
      selectedWorkItemId: persistedWorkItemId,
      taskViewMode,
      taskPanelWidth,
      filters,
    });
  }, [
    filters,
    persistedWorkItemId,
    projectTab,
    section,
    selectedProject.id,
    taskPanelWidth,
    taskViewMode,
  ]);

  useEffect(() => {
    if (mobileSearchOpen) {
      mobileSearchInputRef.current?.focus();
    }
  }, [mobileSearchOpen]);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (selectedView) {
        return;
      }
      if (event.key === "Escape") {
        setCreateDialog(undefined);
        setProjectDialog(undefined);
        setStageDialog(undefined);
        setMobileSidebarOpen(false);
        setMobileSearchOpen(false);
        return;
      }
      if (isEditableTarget(event.target)) {
        return;
      }
      if (event.key === "/") {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
      if (event.key.toLocaleLowerCase() === "c" && canCreateAnywhere) {
        event.preventDefault();
        setCreateDialog({});
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [canCreateAnywhere, selectedView]);

  useEffect(() => {
    if (!notice) return;
    const timeout = window.setTimeout(dismissNotice, 4600);
    return () => window.clearTimeout(timeout);
  }, [dismissNotice, notice]);

  function workItemViewSearch(
    query: SavedWorkItemViewQuery,
    sort: readonly SavedWorkItemViewSort[],
    viewId?: EntityId,
  ): string {
    const params = serializeWorkItemQuery(query, sort);
    if (viewId) params.set("viewId", viewId);
    const serialized = params.toString();
    return serialized ? `?${serialized}` : "";
  }

  function setCurrentWorkItemView(
    query: SavedWorkItemViewQuery,
    sort: SavedWorkItemViewSort[],
    viewId?: EntityId,
    options?: { preserveQueryDraft?: boolean },
  ) {
    const normalizedQuery = normalizeWorkItemQuery(query);
    const normalizedSort = normalizeWorkItemSort(sort);
    setWorkItemQuery(normalizedQuery);
    if (!options?.preserveQueryDraft) {
      setWorkItemQueryDraft(normalizedQuery);
    }
    setWorkItemSort(normalizedSort);
    setActiveSavedViewId(viewId);
    setSelectedWorkItemIds(new Set());
    setBulkDraft({});
    setBulkDialogOpen(false);
    updateBrowserPath(
      `${window.location.pathname}${workItemViewSearch(
        normalizedQuery,
        normalizedSort,
        viewId,
      )}`,
      {
        replace: true,
        preserveWorkItemQueryDraft: options?.preserveQueryDraft,
      },
    );
  }

  function handleWorkItemQueryChange(query: SavedWorkItemViewQuery) {
    const applicableQuery = getApplicableWorkItemQuery(query);
    if (!isSavedViewConfigurationWithinLimit(applicableQuery, workItemSort)) {
      showNotice(
        "Представление слишком большое для надёжной ссылки. Уменьшите число условий или значений.",
        "warning",
      );
      return;
    }
    setViewFiltersOpen(true);
    setFilters({ ...EMPTY_FILTERS });
    setSelectedStageId("ALL");
    setSearch("");
    setWorkItemQueryDraft(query);
    setCurrentWorkItemView(
      applicableQuery,
      workItemSort,
      activeSavedViewId,
      { preserveQueryDraft: true },
    );
  }

  function handleWorkItemSortChange(sort: SavedWorkItemViewSort[]) {
    if (!isSavedViewConfigurationWithinLimit(workItemQuery, sort)) {
      showNotice(
        "Представление слишком большое для надёжной ссылки. Уменьшите число условий или значений.",
        "warning",
      );
      return;
    }
    setFilters({ ...EMPTY_FILTERS });
    setSelectedStageId("ALL");
    setSearch("");
    setCurrentWorkItemView(workItemQuery, sort, activeSavedViewId, {
      preserveQueryDraft: true,
    });
  }

  function clearBulkSelection() {
    setSelectedWorkItemIds(new Set());
    setBulkDraft({});
    setBulkDialogOpen(false);
  }

  function exitAddressedWorkItemView() {
    if (
      activeSavedViewId ||
      workItemQuery.conditions.length > 0 ||
      workItemSort.length > 0
    ) {
      setCurrentWorkItemView({ ...EMPTY_WORK_ITEM_QUERY, conditions: [] }, []);
    }
  }

  function handleQuickFiltersChange(nextFilters: WorkItemFilters) {
    clearBulkSelection();
    if (
      Object.entries(nextFilters).some(
        ([key, value]) => value !== EMPTY_FILTERS[key as keyof WorkItemFilters],
      )
    ) {
      exitAddressedWorkItemView();
    }
    setFilters(nextFilters);
  }

  function handleStageFilterChange(stageId: EntityId | "ALL") {
    clearBulkSelection();
    if (stageId !== "ALL") {
      exitAddressedWorkItemView();
    }
    setSelectedStageId(stageId);
  }

  function handleSelectSavedView(viewId: EntityId | undefined) {
    setFilters({ ...EMPTY_FILTERS });
    setSelectedStageId("ALL");
    setSearch("");
    if (!viewId) {
      setCurrentWorkItemView({ ...EMPTY_WORK_ITEM_QUERY, conditions: [] }, []);
      return;
    }
    const view = availableSavedViews.find((candidate) => candidate.id === viewId);
    if (!view) {
      showNotice("Представление больше недоступно.", "warning");
      return;
    }
    setViewFiltersOpen(view.query.conditions.length > 0 || view.sort.length > 0);
    setCurrentWorkItemView(view.query, view.sort, view.id);
  }

  function openSavedViewDialog() {
    setSavedViewDialog({
      mode: activeSavedView ? "COPY" : "CREATE",
      sourceViewId: activeSavedView?.id,
    });
  }

  async function handleSavedViewSubmit(
    value: SavedViewDialogValue,
  ): Promise<boolean> {
    if (savedViewDialog?.mode === "EDIT" && savedViewDialog.sourceViewId) {
      return execute(
        {
          type: "UPDATE_SAVED_VIEW",
          actorId: currentUser.id,
          viewId: savedViewDialog.sourceViewId,
          input: value,
        },
        "Настройки представления сохранены.",
      );
    }

    const viewId = createClientEntityId("saved-view");
    const saved = await execute(
      {
        type: "CREATE_SAVED_VIEW",
        actorId: currentUser.id,
        input: {
          id: viewId,
          workspaceId,
          name: value.name,
          visibility: value.visibility,
          location: currentSavedViewLocation,
          query: normalizeWorkItemQuery(workItemQuery),
          sort: normalizeWorkItemSort(workItemSort),
        },
      },
      "Представление сохранено.",
    );
    if (saved) {
      setCurrentWorkItemView(workItemQuery, workItemSort, viewId);
    }
    return saved;
  }

  async function handleSaveCurrentView(): Promise<void> {
    if (
      !activeSavedView ||
      (activeSavedView.ownerId !== currentUser.id &&
        activeSavedView.visibility !== "SHARED")
    ) {
      openSavedViewDialog();
      return;
    }
    await execute(
      {
        type: "UPDATE_SAVED_VIEW",
        actorId: currentUser.id,
        viewId: activeSavedView.id,
        input: {
          query: normalizeWorkItemQuery(workItemQuery),
          sort: normalizeWorkItemSort(workItemSort),
        },
      },
      "Представление обновлено.",
    );
  }

  async function handleDeleteSavedView(viewId: EntityId): Promise<boolean> {
    const deleted = await execute(
      {
        type: "DELETE_SAVED_VIEW",
        actorId: currentUser.id,
        viewId,
      },
      "Представление удалено.",
    );
    if (deleted && activeSavedViewId === viewId) {
      setCurrentWorkItemView({ ...EMPTY_WORK_ITEM_QUERY, conditions: [] }, []);
    }
    return deleted;
  }

  function handleToggleSavedViewFavorite(viewId: EntityId, favorite: boolean) {
    void execute({
      type: "SET_SAVED_VIEW_FAVORITE",
      actorId: currentUser.id,
      viewId,
      favorite,
    });
  }

  function handleToggleWorkItemSelection(itemId: EntityId, selected: boolean) {
    setBulkDraft({});
    setBulkDialogOpen(false);
    setSelectedWorkItemIds((current) => {
      const visibleIds = new Set(selectableViews.map((view) => view.item.id));
      const next = new Set([...current].filter((id) => visibleIds.has(id)));
      if (!selected) {
        next.delete(itemId);
        return next;
      }
      if (next.size >= 100 && !next.has(itemId)) {
        showNotice("За одну операцию можно выбрать не более 100 задач.", "warning");
        return current;
      }
      next.add(itemId);
      return next;
    });
  }

  function handleToggleVisibleSelection(
    workItemIds: EntityId[],
    selected: boolean,
  ) {
    setBulkDraft({});
    setBulkDialogOpen(false);
    const next = new Set(selectedWorkItemIds);
    if (!selected) {
      workItemIds.forEach((id) => next.delete(id));
      setSelectedWorkItemIds(next);
      return;
    }
    let limitReached = false;
    for (const id of workItemIds) {
      if (next.has(id)) continue;
      if (next.size >= 100) {
        limitReached = true;
        break;
      }
      next.add(id);
    }
    if (limitReached) {
      showNotice("За одну операцию можно выбрать не более 100 задач.", "warning");
    }
    setSelectedWorkItemIds(next);
  }

  function handleSelectAllVisible() {
    setBulkDraft({});
    setBulkDialogOpen(false);
    if (selectableViews.length > 100) {
      showNotice("Выбраны первые 100 задач из текущего представления.", "warning");
    }
    setSelectedWorkItemIds(
      new Set(selectableViews.slice(0, 100).map((view) => view.item.id)),
    );
  }

  async function handleBulkUpdate(
    input: BulkUpdateWorkItemsInput,
  ): Promise<boolean> {
    const workItemIds = selectedBulkViews.map((view) => view.item.id);
    const updated = await execute(
      {
        type: "BULK_UPDATE_WORK_ITEMS",
        actorId: currentUser.id,
        workItemIds,
        input,
      },
      `Обновлено задач: ${workItemIds.length}.`,
    );
    if (updated) {
      setSelectedWorkItemIds(new Set());
      setBulkDraft({});
      setBulkDialogOpen(false);
    }
    return updated;
  }

  function navigate(nextSection: AppSection) {
    if (
      selectedView &&
      selectedTaskDirty &&
      !window.confirm("Есть несохраненные изменения задачи. Покинуть экран без сохранения?")
    ) {
      return;
    }
    clearBulkSelection();
    setSelectedWorkItemId(undefined);
    setSelectedTaskDirty(false);
    setSection(nextSection);
    setMobileSidebarOpen(false);
    setMobileSearchOpen(false);
    if (nextSection !== "PROJECT") {
      setSelectedStageId("ALL");
    }
    const nextPath =
      nextSection === "PROJECT"
        ? projectRoutePath(selectedProject.key, projectTab)
        : sectionRoutePath(nextSection);
    updateBrowserPath(nextPath);
  }

  function openProject(projectId: EntityId) {
    const project = state.projects.find(
      (candidate) => candidate.id === projectId && !candidate.archivedAt,
    );
    if (!project) return;
    if (
      selectedView &&
      selectedTaskDirty &&
      !window.confirm("Есть несохраненные изменения задачи. Открыть другой проект без сохранения?")
    ) {
      return;
    }
    clearBulkSelection();
    setSelectedWorkItemId(undefined);
    setSelectedTaskDirty(false);
    setSelectedProjectId(projectId);
    setSelectedStageId("ALL");
    setSection("PROJECT");
    setMobileSidebarOpen(false);
    setMobileSearchOpen(false);
    updateBrowserPath(projectRoutePath(project.key, projectTab));
  }

  function openProjectBudget(projectId: EntityId) {
    const project = state.projects.find(
      (candidate) => candidate.id === projectId && !candidate.archivedAt,
    );
    if (!project) return;
    if (
      selectedView &&
      selectedTaskDirty &&
      !window.confirm(
        "Есть несохраненные изменения задачи. Открыть бюджет проекта без сохранения?",
      )
    ) {
      return;
    }
    clearBulkSelection();
    setSelectedWorkItemId(undefined);
    setSelectedTaskDirty(false);
    setSelectedProjectId(projectId);
    setSelectedStageId("ALL");
    setProjectTab("BUDGET");
    setSection("PROJECT");
    setMobileSidebarOpen(false);
    setMobileSearchOpen(false);
    updateBrowserPath(projectRoutePath(project.key, "BUDGET"));
  }

  function openWorkItem(workItemId: EntityId): boolean {
    const item = state.workItems.find(
      (candidate) => candidate.id === workItemId && !candidate.archivedAt,
    );
    const project = item
      ? state.projects.find(
          (candidate) => candidate.id === item.projectId && !candidate.archivedAt,
        )
      : undefined;
    if (!item || !project) return false;
    if (
      selectedWorkItemId &&
      selectedWorkItemId !== workItemId &&
      selectedTaskDirty &&
      !window.confirm("Есть несохраненные изменения задачи. Открыть другую без сохранения?")
    ) {
      return false;
    }
    if (document.activeElement instanceof HTMLElement) {
      workItemReturnFocusRef.current = document.activeElement;
    }
    if (!selectedWorkItemId) {
      workItemReturnUrlRef.current = getCurrentBrowserPath();
    }
    setSelectedWorkItemIds(new Set());
    setBulkDraft({});
    setBulkDialogOpen(false);
    setSelectedTaskDirty(false);
    setSelectedWorkItemId(workItemId);
    setSelectedProjectId(item.projectId);
    setSection("PROJECT");
    updateBrowserPath(
      workItemRoutePath(
        getWorkItemKey(state, item),
        taskPanelAvailable ? taskViewMode : "DIALOG",
      ),
    );
    return true;
  }

  function openWorkItemFromPortfolio(workItemId: EntityId) {
    const item = state.workItems.find(
      (candidate) => candidate.id === workItemId && !candidate.archivedAt,
    );
    if (!item || !activeProjectIds.has(item.projectId)) return;
    if (!openWorkItem(item.id)) return;
  }

  function changeProjectTab(nextTab: ProjectTab) {
    if (
      selectedView &&
      selectedTaskDirty &&
      !window.confirm(
        "Есть несохраненные изменения задачи. Переключить вкладку без сохранения?",
      )
    ) {
      return;
    }
    clearBulkSelection();
    setSelectedWorkItemId(undefined);
    setSelectedTaskDirty(false);
    workItemReturnUrlRef.current = undefined;
    setProjectTab(nextTab);
    const keepsWorkItemView =
      nextTab === "BACKLOG" || nextTab === "BOARD" || nextTab === "LIST";
    updateBrowserPath(
      `${projectRoutePath(selectedProject.key, nextTab)}${
        keepsWorkItemView
          ? workItemViewSearch(workItemQuery, workItemSort, activeSavedViewId)
          : ""
      }`,
    );
  }

  function changeTaskViewMode(nextMode: TaskViewMode) {
    setTaskViewMode(nextMode);
    if (!selectedItem) return;
    updateBrowserPath(
      workItemRoutePath(getWorkItemKey(state, selectedItem), nextMode),
      { replace: true },
    );
  }

  function closeSelectedWorkItem() {
    setSelectedTaskDirty(false);
    setSelectedWorkItemId(undefined);
    const returnPath = workItemReturnUrlRef.current;
    workItemReturnUrlRef.current = undefined;
    updateBrowserPath(
      returnPath && !returnPath.startsWith("/browse/")
        ? returnPath
        : projectRoutePath(selectedProject.key, projectTab),
    );
  }

  function handleGlobalSearchChange(value: string) {
    clearBulkSelection();
    if (value.trim()) {
      exitAddressedWorkItemView();
    }
    setSearch(value);
    if (
      value.trim() &&
      (section === "DASHBOARD" ||
        section === "INBOX" ||
        section === "RESOURCES")
    ) {
      navigate("ALL_TASKS");
    }
  }

  function openMobileSearch() {
    if (section === "DASHBOARD" || section === "INBOX") {
      navigate("ALL_TASKS");
    }
    setMobileSearchOpen(true);
  }

  function openDataManagement() {
    if (!canManageWorkspace && !recovery) {
      showNotice(
        "Импорт и сброс данных доступны только администратору рабочей области.",
        "warning",
      );
      return;
    }
    setMobileSidebarOpen(false);
    setDataDialogOpen(true);
  }

  function handleAddWorkspaceUser(values: UserDialogValues): Promise<boolean> {
    const userId = `user-${globalThis.crypto?.randomUUID?.() ?? Date.now()}`;
    const commands: DomainCommand[] = [
      {
        type: "ADD_WORKSPACE_USER",
        actorId: currentUser.id,
        input: {
          id: userId,
          workspaceId,
          displayName: values.displayName,
          email: values.email,
          role: values.role,
          jobTitle: values.jobTitle,
          capacityMinutesPerDay: values.capacityMinutesPerDay,
        },
      },
    ];
    if (values.status === "INACTIVE") {
      commands.push({
        type: "SET_USER_STATUS",
        actorId: currentUser.id,
        workspaceId,
        userId,
        status: "INACTIVE",
      });
    }
    return executeMany(commands, "Пользователь добавлен.");
  }

  function handleUpdateWorkspaceUser(
    userId: EntityId,
    values: UserDialogValues,
  ): Promise<boolean> {
    const commands: DomainCommand[] = [
      {
        type: "UPDATE_USER",
        actorId: currentUser.id,
        workspaceId,
        userId,
        input: {
          displayName: values.displayName,
          email: values.email,
          jobTitle: values.jobTitle ?? null,
          capacityMinutesPerDay: values.capacityMinutesPerDay ?? null,
        },
      },
    ];
    if (getWorkspaceRole(state, userId, workspaceId) !== values.role) {
      commands.push({
        type: "SET_USER_ROLE",
        actorId: currentUser.id,
        workspaceId,
        userId,
        role: values.role,
      });
    }
    return executeMany(commands, "Профиль пользователя обновлён.");
  }

  function handleSetUserRole(
    userId: EntityId,
    role: WorkspaceRole,
  ): Promise<boolean> {
    return execute(
      {
        type: "SET_USER_ROLE",
        actorId: currentUser.id,
        workspaceId,
        userId,
        role,
      },
      "Роль пользователя обновлена.",
    );
  }

  function handleSetUserStatus(
    userId: EntityId,
    status: "ACTIVE" | "INACTIVE",
  ): Promise<boolean> {
    return execute(
      {
        type: "SET_USER_STATUS",
        actorId: currentUser.id,
        workspaceId,
        userId,
        status,
      },
      status === "ACTIVE"
        ? "Доступ пользователя восстановлен."
        : "Доступ пользователя приостановлен.",
    );
  }

  async function handleCreateWorkItem(input: QuickCreateInput): Promise<boolean> {
    const destination = createDialog?.destination;
    const targetProject = state.projects.find(
      (project) => project.id === input.projectId,
    );
    const predictedSequence = targetProject
      ? targetProject.nextWorkItemSequence ??
        Math.max(
          0,
          ...state.workItems
            .filter((item) => item.projectId === targetProject.id)
            .map((item) => item.sequence),
        ) + 1
      : undefined;
    const createdWorkItemId = `work-item-${globalThis.crypto?.randomUUID?.() ?? Date.now()}`;
    const success = await execute(
      {
        type: "CREATE_WORK_ITEM",
        actorId: currentUser.id,
        input: {
          ...input,
          id: createdWorkItemId,
          planningBucket: destination?.planningBucket ?? input.planningBucket,
          statusId: destination?.statusId,
        },
      },
      "Рабочий элемент создан.",
    );
    if (success) {
      setCreateDialog(undefined);
      setSelectedProjectId(input.projectId);
      setSection("PROJECT");
      if (createDialog?.parentId && targetProject && predictedSequence) {
        setSelectedTaskDirty(false);
        setSelectedWorkItemId(createdWorkItemId);
        updateBrowserPath(
          workItemRoutePath(
            `${targetProject.key}-${predictedSequence}`,
            taskPanelAvailable ? taskViewMode : "DIALOG",
          ),
        );
      } else if (targetProject) {
        updateBrowserPath(projectRoutePath(targetProject.key, projectTab));
      }
    }
    return success;
  }

  function openChildCreate(parentId: EntityId, typeId: EntityId) {
    setCreateDialog({ parentId, typeId });
  }

  function getBoardMoveValidation(
    itemId: EntityId,
    destination: BoardMoveDestination,
  ): BoardMoveValidation {
    const item = state.workItems.find((candidate) => candidate.id === itemId);
    if (!item) {
      return {
        allowed: false,
        reason: "Задача больше недоступна. Обновите доску.",
        state: "BLOCKED",
      };
    }
    const destinationStatusIds =
      destination.statusIds ??
      (destination.statusId ? [destination.statusId] : []);
    if (destinationStatusIds.length === 0) {
      return {
        allowed: false,
        reason: `Колонка «${destination.columnName ?? "Без статуса"}» не связана со статусом workflow.`,
        state: "BLOCKED",
      };
    }
    if (destinationStatusIds.includes(item.statusId)) {
      return {
        allowed: true,
        state:
          destination.planningBucket === item.planningBucket
            ? "CURRENT"
            : "ALLOWED",
      };
    }
    if (!canTransition) {
      return {
        allowed: false,
        reason: "У вашей роли нет права менять статус задачи.",
        state: "BLOCKED",
      };
    }

    const transitions = getAvailableTransitionsForItem(
      state,
      item,
      currentUser.id,
    );
    if (
      transitions.some((transition) =>
        destinationStatusIds.includes(transition.toStatusId),
      )
    ) {
      return { allowed: true, state: "ALLOWED" };
    }

    const currentStatus = state.workflowStatuses.find(
      (status) => status.id === item.statusId,
    );
    const availableStatusNames = transitions
      .map(
        (transition) =>
          state.workflowStatuses.find(
            (status) => status.id === transition.toStatusId,
          )?.name,
      )
      .filter((name): name is string => Boolean(name));
    return {
      allowed: false,
      reason: `Из статуса «${currentStatus?.name ?? "Текущий"}» нельзя перейти в колонку «${destination.columnName ?? "Выбранная"}». ${
        availableStatusNames.length > 0
          ? `Доступно: ${availableStatusNames.join(", ")}.`
          : "Доступных переходов нет."
      }`,
      state: "BLOCKED",
    };
  }

  function handleBoardMove(itemId: EntityId, destination: BoardMoveDestination) {
    const item = state.workItems.find((candidate) => candidate.id === itemId);
    if (!item) return;
    const commands: DomainCommand[] = [];
    const destinationStatusIds =
      destination.statusIds ??
      (destination.statusId ? [destination.statusId] : []);

    if (!destinationStatusIds.includes(item.statusId)) {
      const transition = getAvailableTransitionsForItem(
        state,
        item,
        currentUser.id,
      ).find((candidate) =>
        destinationStatusIds.includes(candidate.toStatusId),
      );
      if (!transition) {
        const validation = getBoardMoveValidation(itemId, destination);
        showNotice(
          validation.reason ?? "Такой переход не разрешён workflow.",
          "warning",
        );
        return;
      }
      commands.push({
        type: "TRANSITION_WORK_ITEM",
        actorId: currentUser.id,
        workItemId: itemId,
        transitionId: transition.id,
      });
    }
    if (destination.planningBucket !== item.planningBucket) {
      commands.push({
        type: "SET_PLANNING_BUCKET",
        actorId: currentUser.id,
        workItemId: itemId,
        planningBucket: destination.planningBucket,
      });
    }
    if (commands.length === 0) return;
    executeMany(commands, "Положение задачи обновлено.");
  }

  function toggleBucket(itemId: EntityId) {
    const item = state.workItems.find((candidate) => candidate.id === itemId);
    if (!item) return;
    execute(
      {
        type: "SET_PLANNING_BUCKET",
        actorId: currentUser.id,
        workItemId: item.id,
        planningBucket: item.planningBucket === "BACKLOG" ? "ACTIVE" : "BACKLOG",
      },
      item.planningBucket === "BACKLOG"
        ? "Задача перенесена в активную работу."
        : "Задача возвращена в backlog.",
    );
  }

  const createResourceBooking = (input: CreateResourceBookingInput) =>
    execute(
      { type: "CREATE_RESOURCE_BOOKING", actorId: currentUser.id, input },
      "Бронирование добавлено.",
    );

  const updateResourceBooking = (
    bookingId: EntityId,
    input: UpdateResourceBookingInput,
  ) =>
    execute(
      {
        type: "UPDATE_RESOURCE_BOOKING",
        actorId: currentUser.id,
        bookingId,
        input,
      },
      "Бронирование обновлено.",
    );

  const deleteResourceBooking = (bookingId: EntityId) =>
    execute(
      { type: "DELETE_RESOURCE_BOOKING", actorId: currentUser.id, bookingId },
      "Бронирование удалено.",
    );

  const createResourceAbsence = (input: CreateResourceAbsenceInput) =>
    execute(
      { type: "CREATE_RESOURCE_ABSENCE", actorId: currentUser.id, input },
      "Отсутствие добавлено.",
    );

  const updateResourceAbsence = (
    absenceId: EntityId,
    input: UpdateResourceAbsenceInput,
  ) =>
    execute(
      {
        type: "UPDATE_RESOURCE_ABSENCE",
        actorId: currentUser.id,
        absenceId,
        input,
      },
      "Отсутствие обновлено.",
    );

  const deleteResourceAbsence = (absenceId: EntityId) =>
    execute(
      { type: "DELETE_RESOURCE_ABSENCE", actorId: currentUser.id, absenceId },
      "Отсутствие удалено.",
    );

  function saveProjectBudget(
    projectId: EntityId,
    input: ProjectBudgetFormInput,
  ): Promise<boolean> {
    const current = state.projectBudgets.find(
      (budget) => budget.projectId === projectId,
    );
    const project = state.projects.find(
      (candidate) => candidate.id === projectId,
    );
    if (!project) return Promise.resolve(false);
    const clientCompanyId = input.newClientName
      ? createClientEntityId("client-company")
      : input.clientCompanyId;
    const budgetCommand: DomainCommand = {
      type: "UPSERT_PROJECT_BUDGET",
      actorId: currentUser.id,
      input: {
        id: current?.id,
        projectId,
        clientCompanyId: clientCompanyId ?? null,
        currencyCode: input.currencyCode,
        budgetMinor: input.budgetMinor,
      },
    };
    if (!input.newClientName) {
      return execute(
        budgetCommand,
        current ? "Бюджет проекта обновлён." : "Бюджет проекта создан.",
      );
    }
    return executeMany(
      [
        {
          type: "CREATE_CLIENT_COMPANY",
          actorId: currentUser.id,
          input: {
            id: clientCompanyId,
            workspaceId: project.workspaceId,
            name: input.newClientName,
          },
        },
        budgetCommand,
      ],
      current
        ? "Клиент добавлен, бюджет проекта обновлён."
        : "Клиент и бюджет проекта созданы.",
    );
  }

  function saveBudgetService(
    projectId: EntityId,
    serviceId: EntityId | undefined,
    input: BudgetServiceFormInput,
  ): Promise<boolean> {
    const budget = state.projectBudgets.find(
      (candidate) => candidate.projectId === projectId,
    );
    if (!budget) {
      showNotice("Сначала создайте бюджет проекта.", "warning");
      return Promise.resolve(false);
    }
    if (serviceId) {
      return execute(
        {
          type: "UPDATE_BUDGET_SERVICE",
          actorId: currentUser.id,
          budgetServiceId: serviceId,
          input: {
            name: input.name,
            billingModel: input.billingModel,
            budgetMinor: input.budgetMinor ?? null,
            billableRateMinorPerHour:
              input.billableRateMinorPerHour ?? null,
            costRateMinorPerHour: input.costRateMinorPerHour,
          },
        },
        "Услуга обновлена.",
      );
    }
    return execute(
      {
        type: "CREATE_BUDGET_SERVICE",
        actorId: currentUser.id,
        input: {
          projectBudgetId: budget.id,
          ...input,
        },
      },
      "Услуга добавлена.",
    );
  }

  function archiveBudgetService(serviceId: EntityId): Promise<boolean> {
    const service = state.budgetServices.find(
      (candidate) => candidate.id === serviceId,
    );
    if (!service) return Promise.resolve(false);
    if (
      !window.confirm(
        `Архивировать услугу «${service.name}»? Новые задачи и бронирования больше нельзя будет к ней привязать.`,
      )
    ) {
      return Promise.resolve(false);
    }
    return execute(
      {
        type: "ARCHIVE_BUDGET_SERVICE",
        actorId: currentUser.id,
        budgetServiceId: serviceId,
      },
      "Услуга архивирована.",
    );
  }

  function saveWorkItem(updates: WorkItemUpdateInput): Promise<boolean> {
    if (!selectedItem) return Promise.resolve(false);
    const input: UpdateWorkItemInput = {
      assigneeId: updates.assigneeId ?? null,
      description: updates.description ?? null,
      directStageId: updates.parentId ? null : updates.directStageId ?? null,
      dueDate: updates.dueDate ?? null,
      labels: updates.labels,
      originalEstimateMinutes: updates.originalEstimateMinutes ?? null,
      parentId: updates.parentId ?? null,
      priority: updates.priority,
      remainingEstimateMinutes: updates.remainingEstimateMinutes ?? null,
      startDate: updates.startDate ?? null,
      title: updates.title,
      typeId: updates.typeId,
    };
    const commands: DomainCommand[] = [
      {
        type: "UPDATE_WORK_ITEM",
        actorId: currentUser.id,
        workItemId: selectedItem.id,
        input,
      },
    ];
    const nextBudgetServiceId = updates.budgetServiceId ?? undefined;
    if (selectedItem.budgetServiceId !== nextBudgetServiceId) {
      commands.push({
        type: "ASSIGN_WORK_ITEM_BUDGET_SERVICE",
        actorId: currentUser.id,
        workItemId: selectedItem.id,
        budgetServiceId: nextBudgetServiceId ?? null,
      });
    }
    return executeMany(commands, "Изменения сохранены.");
  }

  async function moveSelectedWorkItem(input: MoveWorkItemInput): Promise<boolean> {
    if (!selectedItem) return false;
    const success = await execute(
      {
        type: "MOVE_WORK_ITEM",
        actorId: currentUser.id,
        workItemId: selectedItem.id,
        input,
      },
      "Задача перенесена в другой проект.",
    );
    if (success) {
      setSelectedProjectId(input.projectId);
      setSelectedStageId("ALL");
      setSection("PROJECT");
      setMoveDialogOpen(false);
    }
    return success;
  }

  async function archiveSelectedItem() {
    if (!selectedItem) return;
    if (!window.confirm(`Архивировать ${getWorkItemKey(state, selectedItem)}?`)) return;
    const success = await execute(
      {
        type: "ARCHIVE_WORK_ITEM",
        actorId: currentUser.id,
        workItemId: selectedItem.id,
      },
      "Рабочий элемент архивирован.",
    );
    if (success) {
      closeSelectedWorkItem();
    }
  }

  async function saveProject(input: ProjectFormInput): Promise<boolean> {
    if (projectDialog?.mode === "EDIT") {
      const update: UpdateProjectInput = {
        description: input.description ?? null,
        health: input.health,
        key: input.key,
        name: input.name,
        ownerId: input.ownerId,
        startDate: input.startDate ?? null,
        status: input.status,
        summary: input.summary ?? null,
        targetDate: input.targetDate ?? null,
      };
      const saved = await execute(
        {
          type: "UPDATE_PROJECT",
          actorId: currentUser.id,
          projectId: projectDialog.projectId,
          input: update,
        },
        "Проект обновлен.",
      );
      if (saved && selectedProject.id === projectDialog.projectId) {
        updateBrowserPath(projectRoutePath(input.key, projectTab), {
          replace: true,
        });
      }
      return saved;
    }

    const workspace = state.workspaces[0];
    const team = state.teams[0];
    if (!workspace || !team) {
      showNotice("Не найдены workspace или команда.", "danger");
      return false;
    }
    const create: CreateProjectInput = {
      ...input,
      id: createClientEntityId("project"),
      workspaceId: workspace.id,
      teamId: team.id,
      color: "#155eef",
    };
    const saved = await execute(
      { type: "CREATE_PROJECT", actorId: currentUser.id, input: create },
      "Проект создан.",
    );
    if (saved && create.id) {
      setSelectedProjectId(create.id);
      setSelectedStageId("ALL");
      setSelectedWorkItemId(undefined);
      setProjectTab("OVERVIEW");
      setSection("PROJECT");
      updateBrowserPath(projectRoutePath(input.key, "OVERVIEW"));
    }
    return saved;
  }

  async function archiveProject(projectId: EntityId) {
    const project = state.projects.find((candidate) => candidate.id === projectId);
    if (!project || !window.confirm(`Архивировать проект «${project.name}»?`)) return;
    if (
      await execute(
        { type: "ARCHIVE_PROJECT", actorId: currentUser.id, projectId },
        "Проект перемещен в архив.",
      )
    ) {
      setSection("PROJECTS");
      updateBrowserPath(sectionRoutePath("PROJECTS"));
    }
  }

  function saveStage(input: StageFormInput): Promise<boolean> {
    if (stageDialog?.mode === "EDIT") {
      return execute(
        {
          type: "UPDATE_STAGE",
          actorId: currentUser.id,
          stageId: stageDialog.stageId,
          input: {
            description: input.description ?? null,
            endDate: input.endDate,
            startDate: input.startDate,
            title: input.title,
          },
        },
        "Этап обновлен.",
      );
    }
    return execute(
      {
        type: "CREATE_STAGE",
        actorId: currentUser.id,
        input: { ...input, projectId: selectedProject.id },
      },
      "Этап добавлен.",
    );
  }

  function moveStage(stageId: EntityId, direction: "UP" | "DOWN") {
    const ordered = projectStages.toSorted((a, b) => a.sequence - b.sequence);
    const index = ordered.findIndex((stage) => stage.id === stageId);
    const targetIndex = direction === "UP" ? index - 1 : index + 1;
    if (index < 0 || targetIndex < 0 || targetIndex >= ordered.length) return;
    const ids = ordered.map((stage) => stage.id);
    [ids[index], ids[targetIndex]] = [ids[targetIndex], ids[index]];
    execute(
      {
        type: "REORDER_STAGES",
        actorId: currentUser.id,
        projectId: selectedProject.id,
        orderedStageIds: ids,
      },
      "Порядок этапов изменен.",
    );
  }

  function deleteStage(stageId: EntityId) {
    const stage = state.stages.find((candidate) => candidate.id === stageId);
    if (!stage || !window.confirm(`Удалить этап «${stage.title}»?`)) return;
    execute(
      { type: "DELETE_STAGE", actorId: currentUser.id, stageId },
      "Этап удален.",
    );
  }

  async function resetDemoState() {
    if (!(await reset())) return;
    setSelectedProjectId(SEED_IDS.projects.pmSystem);
    setSelectedWorkItemId(undefined);
    setSelectedTaskDirty(false);
    setSection("DASHBOARD");
    setProjectTab("BOARD");
    setTaskViewMode("PANEL");
    setTaskPanelWidth(DEFAULT_TASK_PANEL_WIDTH);
    setFilters(EMPTY_FILTERS);
    setSearch("");
    updateBrowserPath(sectionRoutePath("DASHBOARD"), { replace: true });
  }

  function handleReset() {
    if (!window.confirm("Сбросить все локальные изменения и восстановить демо-данные?")) {
      return;
    }
    resetDemoState();
  }

  function handleImportedData() {
    setSelectedWorkItemId(undefined);
    setSelectedTaskDirty(false);
    setSelectedStageId("ALL");
    setSection("DASHBOARD");
    setProjectTab("BOARD");
    setFilters(EMPTY_FILTERS);
    setSearch("");
    updateBrowserPath(sectionRoutePath("DASHBOARD"), { replace: true });
  }

  const dialogProject =
    projectDialog?.mode === "EDIT"
      ? state.projects.find((project) => project.id === projectDialog.projectId)
      : undefined;
  const dialogStage =
    stageDialog?.mode === "EDIT"
      ? state.stages.find((stage) => stage.id === stageDialog.stageId)
      : undefined;
  const financialDialogProject = financialDialog
    ? state.projects.find((project) => project.id === financialDialog.projectId)
    : undefined;
  const financialDialogBudget = financialDialogProject
    ? state.projectBudgets.find(
        (budget) => budget.projectId === financialDialogProject.id,
      )
    : undefined;
  const financialDialogService =
    financialDialog?.type === "EDIT_SERVICE"
      ? state.budgetServices.find(
          (service) => service.id === financialDialog.serviceId,
        )
      : undefined;
  const savedViewDialogSource = savedViewDialog?.sourceViewId
    ? state.savedWorkItemViews.find(
        (view) => view.id === savedViewDialog.sourceViewId,
      )
    : undefined;

  function renderWorkItemViewControls(
    resultCount: number,
    allItemsLabel: string,
  ) {
    return (
      <section className="work-item-view-controls" aria-label="Представление задач">
        <SavedViewsBar
          activeViewId={activeSavedViewId}
          allItemsLabel={allItemsLabel}
          canDeleteView={(view) => view.ownerId === currentUser.id}
          canSaveCurrent={Boolean(
            activeSavedView &&
              (activeSavedView.ownerId === currentUser.id ||
                activeSavedView.visibility === "SHARED"),
          )}
          favoriteViewIds={favoriteViewIds}
          isCurrentViewDirty={isCurrentViewDirty}
          onCreateView={openSavedViewDialog}
          onDeleteView={handleDeleteSavedView}
          onEditView={(viewId) =>
            setSavedViewDialog({ mode: "EDIT", sourceViewId: viewId })
          }
          onSaveCurrent={() => void handleSaveCurrentView()}
          onSelectView={handleSelectSavedView}
          onToggleFavorite={handleToggleSavedViewFavorite}
          views={availableSavedViews}
        />
        <details
          className="work-item-view-controls__query"
          open={viewFiltersOpen}
          onToggle={(event) => setViewFiltersOpen(event.currentTarget.open)}
        >
          <summary>
            <span>Условия и сортировка</span>
            <span>
              {workItemQuery.conditions.length > 0
                ? `${workItemQuery.conditions.length} усл.`
                : "Без условий"}
              {workItemSort.length > 0
                ? ` · сортировка: ${workItemSort.length}`
                : ""}
            </span>
          </summary>
          <div className="work-item-view-controls__query-content">
            <FilterBuilder
              fields={filterFieldDefinitions}
              onChange={handleWorkItemQueryChange}
              query={workItemQueryDraft}
              resultCount={resultCount}
            />
            <ViewSortControl
              onChange={handleWorkItemSortChange}
              sort={workItemSort}
            />
          </div>
        </details>
      </section>
    );
  }

  function renderBulkActions() {
    return (
      <BulkActionBar
        assigneeOptions={bulkAssigneeOptions}
        draft={bulkDraft}
        onChange={setBulkDraft}
        onClearSelection={() => {
          setSelectedWorkItemIds(new Set());
          setBulkDraft({});
        }}
        onReview={() => setBulkDialogOpen(true)}
        onSelectAllVisible={handleSelectAllVisible}
        planningOptions={bulkPlanningOptions}
        priorityOptions={bulkPriorityOptions}
        selectedCount={selectedBulkViews.length}
        stageDisabledReason={
          selectedBulkProjectIds.size > 1
            ? "Этап можно изменить только у задач одного проекта."
            : undefined
        }
        stageOptions={bulkStageOptions}
        statusOptions={bulkStatusOptions}
        visibleCount={selectableViews.length}
      />
    );
  }

  if (dataMode === "SHARED" && !isReady) {
    return (
      <main className="workspace-connection" aria-live="polite">
        <div className="workspace-connection__card">
          <span className="workspace-connection__mark" aria-hidden="true">INF</span>
          <h1>Подключение к рабочей области</h1>
          <p>
            {syncStatus === "OFFLINE"
              ? "Сервер сейчас недоступен. Приложение повторит подключение автоматически; локальные демо-данные не используются."
              : "Загружаем актуальное состояние рабочей области с сервера."}
          </p>
          <div className="workspace-connection__progress" aria-hidden="true" />
        </div>
      </main>
    );
  }

  return (
    <div
      className="app-shell"
      aria-busy={dataMode === "SHARED" && !isReady}
      data-sync-status={syncStatus}
      data-task-detail-mode={selectedView ? effectiveTaskViewMode : undefined}
      style={{ "--task-panel-width": `${taskPanelWidth}px` } as CSSProperties}
    >
      <AppSidebar
        currentRole={currentRole}
        currentUser={currentUser}
        interactionLocked={taskDialogOpen}
        onNavigate={navigate}
        onOpenDataManagement={openDataManagement}
        onReset={handleReset}
        onSelectProject={openProject}
        onSwitchUser={(userId) =>
          execute({ type: "SET_CURRENT_USER", userId }, "Демо-пользователь переключен.")
        }
        projects={activeProjects}
        section={section}
        selectedProjectId={selectedProject.id}
        unreadCount={unreadNotificationCount}
        users={activeUserOptions}
      />

      {mobileSidebarOpen ? (
        <button
          className="mobile-sidebar-scrim"
          type="button"
          aria-label="Закрыть меню"
          onClick={() => setMobileSidebarOpen(false)}
        />
      ) : null}

      <div
        className="mobile-sidebar-host"
        data-open={mobileSidebarOpen}
        aria-hidden={!mobileSidebarOpen || taskDialogOpen}
        inert={!mobileSidebarOpen || taskDialogOpen}
      >
        {mobileSidebarOpen ? (
          <AppSidebar
            currentRole={currentRole}
            currentUser={currentUser}
            interactionLocked={taskDialogOpen}
            onNavigate={navigate}
            onOpenDataManagement={openDataManagement}
            onReset={handleReset}
            onSelectProject={openProject}
            onSwitchUser={(userId) => execute({ type: "SET_CURRENT_USER", userId })}
            projects={activeProjects}
            section={section}
            selectedProjectId={selectedProject.id}
            unreadCount={unreadNotificationCount}
            users={activeUserOptions}
          />
        ) : null}
      </div>

      <main className="app-main" inert={taskDialogOpen} tabIndex={-1}>
        <MobileTopBar
          canCreate={canCreateAnywhere}
          projectName={
            section === "PROJECT"
              ? selectedProject.name
              : section === "DASHBOARD"
                ? "Обзор портфеля"
                : section === "RESOURCES"
                  ? "Ресурсы"
                : section === "FINANCIALS"
                  ? "Финансы"
                : section === "INBOX"
                  ? "Входящие"
                : section === "SETTINGS"
                  ? "Настройки"
                : "Inf Project"
          }
          onCreate={() => setCreateDialog({})}
          onOpenMenu={() => setMobileSidebarOpen(true)}
          onSearch={openMobileSearch}
        />

        {mobileSearchOpen ? (
          <div className="mobile-search-panel" role="search">
            <Search size={18} aria-hidden="true" />
            <label className="sr-only" htmlFor="mobile-global-search">
              Поиск проектов и задач
            </label>
            <input
              ref={mobileSearchInputRef}
              id="mobile-global-search"
              type="search"
              value={search}
              placeholder="Поиск проектов и задач…"
              onChange={(event) => handleGlobalSearchChange(event.target.value)}
            />
            <IconButton
              label="Закрыть поиск"
              size="sm"
              onClick={() => setMobileSearchOpen(false)}
            >
              <X size={17} />
            </IconButton>
          </div>
        ) : null}

        {section === "PROJECT" ? (
          <>
            <ProjectHeader
              canCreate={canCreateInProject}
              onCreate={() => setCreateDialog({})}
              onOpenSidebar={() => setMobileSidebarOpen(true)}
              onSearchChange={handleGlobalSearchChange}
              onTabChange={changeProjectTab}
              project={selectedProject}
              search={search}
              searchInputRef={searchInputRef}
              tab={projectTab}
            />

            {projectTab === "BACKLOG" ||
            projectTab === "BOARD" ||
            projectTab === "LIST" ? (
              <>
                {renderWorkItemViewControls(
                  filteredProjectViews.length,
                  "Все задачи проекта",
                )}
                <div className="project-tools">
                  <StageRail
                    stages={projectStages}
                    selectedStageId={selectedStageId}
                    onChange={handleStageFilterChange}
                  />
                  <FilterToolbar
                    filters={filters}
                    onChange={handleQuickFiltersChange}
                    statuses={state.workflowStatuses}
                    types={state.workItemTypes}
                    users={state.users}
                  />
                </div>
              </>
            ) : null}

            <div className="project-content">
              {projectTab === "BACKLOG" ? (
                <BacklogView
                  canCreate={canCreateInProject}
                  canEdit={canEditInProject}
                  preserveOrder
                  selection={
                    canEditInProject
                      ? {
                          onToggle: handleToggleWorkItemSelection,
                          onToggleAll: handleToggleVisibleSelection,
                          selectedIds: selectedWorkItemIds,
                        }
                      : undefined
                  }
                  views={backlogViews}
                  selectedItemId={selectedWorkItemId}
                  onCreate={() =>
                    setCreateDialog({ destination: { planningBucket: "BACKLOG" } })
                  }
                  onOpenItem={openWorkItem}
                  onToggleBucket={toggleBucket}
                />
              ) : projectTab === "BOARD" ? (
                <Suspense
                  fallback={<div className="section-loading" role="status">Открываем доску…</div>}
                >
                  <BoardView
                    canEdit={canEditInProject}
                    columns={state.boardColumns}
                    getMoveValidation={getBoardMoveValidation}
                    views={activeBoardViews}
                    selectedItemId={selectedWorkItemId}
                    onCreateInColumn={(destination) => setCreateDialog({ destination })}
                    onInvalidMove={(reason) => showNotice(reason, "warning")}
                    onMove={handleBoardMove}
                    onOpenItem={openWorkItem}
                  />
                </Suspense>
              ) : projectTab === "LIST" ? (
                <WorkItemList
                  canEdit={canEditInProject}
                  preserveOrder
                  selection={
                    canEditInProject
                      ? {
                          onToggle: handleToggleWorkItemSelection,
                          onToggleAll: handleToggleVisibleSelection,
                          selectedIds: selectedWorkItemIds,
                        }
                      : undefined
                  }
                  views={filteredProjectViews}
                  selectedItemId={selectedWorkItemId}
                  onOpenItem={openWorkItem}
                  onToggleBucket={toggleBucket}
                />
              ) : projectTab === "TIMELINE" ? (
                <Suspense
                  fallback={<div className="section-loading" role="status">Открываем план проекта…</div>}
                >
                  <ProjectTimeline
                    state={state}
                    project={selectedProject}
                    currentUser={currentUser}
                    today={today}
                    onOpenWorkItem={openWorkItem}
                  />
                </Suspense>
              ) : projectTab === "WORKLOAD" ? (
                <Suspense
                  fallback={<div className="section-loading" role="status">Открываем план ресурсов…</div>}
                >
                  <ResourcePlanningView
                    canSchedule={
                      canManageResources && selectedProjectResourcePlanIsMutable
                    }
                    scope={{ kind: "PROJECT", projectId: selectedProject.id }}
                    state={state}
                    today={today}
                    onCreateAbsence={createResourceAbsence}
                    onCreateBooking={createResourceBooking}
                    onDeleteAbsence={deleteResourceAbsence}
                    onDeleteBooking={deleteResourceBooking}
                    onOpenWorkItem={openWorkItem}
                    onUpdateAbsence={updateResourceAbsence}
                    onUpdateBooking={updateResourceBooking}
                  />
                </Suspense>
              ) : projectTab === "BUDGET" ? (
                <Suspense
                  fallback={
                    <div className="section-loading" role="status">
                      Открываем бюджет проекта…
                    </div>
                  }
                >
                  <ProjectBudgetView
                    canManage={canManageProject}
                    onArchiveService={archiveBudgetService}
                    onBack={() => navigate("FINANCIALS")}
                    onCreateService={() =>
                      setFinancialDialog({
                        type: "CREATE_SERVICE",
                        projectId: selectedProject.id,
                      })
                    }
                    onEditBudget={() =>
                      setFinancialDialog({
                        type: "PROJECT_BUDGET",
                        projectId: selectedProject.id,
                      })
                    }
                    onEditService={(serviceId) =>
                      setFinancialDialog({
                        type: "EDIT_SERVICE",
                        projectId: selectedProject.id,
                        serviceId,
                      })
                    }
                    projectId={selectedProject.id}
                    state={state}
                    today={today}
                  />
                </Suspense>
              ) : projectTab === "DECISIONS" ? (
                <Suspense
                  fallback={
                    <div className="section-loading" role="status">
                      Открываем журнал решений…
                    </div>
                  }
                >
                  <ProjectDecisionsView
                    approvalRequests={state.workItemApprovalRequests}
                    canManage={canManageProject}
                    decisions={state.projectDecisions.filter(
                      (decision) => decision.projectId === selectedProject.id,
                    )}
                    onCreate={(input) =>
                      execute(
                        {
                          type: "CREATE_PROJECT_DECISION",
                          actorId: currentUser.id,
                          input: { ...input, projectId: selectedProject.id },
                        },
                        "Решение зафиксировано.",
                      )
                    }
                    onOpenWorkItem={openWorkItem}
                    onSupersede={(decisionId, input) =>
                      execute(
                        {
                          type: "SUPERSEDE_PROJECT_DECISION",
                          actorId: currentUser.id,
                          decisionId,
                          input,
                        },
                        "Новое решение зафиксировано, предыдущее сохранено в истории.",
                      )
                    }
                    project={selectedProject}
                    users={workspaceUserRecords.map(({ user }) => user)}
                    workItems={state.workItems.filter(
                      (item) => item.projectId === selectedProject.id,
                    )}
                  />
                </Suspense>
              ) : (
                <Suspense
                  fallback={<div className="section-loading" role="status">Открываем обзор проекта…</div>}
                >
                  <ProjectOverview
                    canManage={canManageProjectStages || canManageProject}
                    owner={state.users.find((user) => user.id === selectedProject.ownerId)}
                    progress={getProjectProgress(state, selectedProject.id)}
                    project={selectedProject}
                    stageMetrics={stageMetrics}
                    onCreateStage={() => setStageDialog({ mode: "CREATE" })}
                    onDeleteStage={deleteStage}
                    onEditProject={() =>
                      setProjectDialog({ mode: "EDIT", projectId: selectedProject.id })
                    }
                    onEditStage={(stageId) => setStageDialog({ mode: "EDIT", stageId })}
                    onMoveStage={moveStage}
                  />
                </Suspense>
              )}
            </div>
          </>
        ) : section === "SETTINGS" ? (
          <Suspense
            fallback={<div className="section-loading" role="status">Открываем настройки…</div>}
          >
            <SettingsView
              canReplaceData={dataMode === "LOCAL" || canReplaceSharedState}
              canManage={canManageWorkspace}
              currentUserId={currentUser.id}
              dataSummary={{
                schemaVersion: state.schemaVersion,
                users: state.users.length,
                projects: state.projects.length,
                workItems: state.workItems.length,
                worklogs: state.worklogs.length,
                comments: state.comments.length,
                activityEvents: state.activityEvents.length,
              }}
              hasRecovery={Boolean(recovery)}
              onAddUser={handleAddWorkspaceUser}
              onOpenDataManagement={openDataManagement}
              onResetDemo={resetDemoState}
              onSetUserRole={handleSetUserRole}
              onSetUserStatus={handleSetUserStatus}
              onUpdateUser={handleUpdateWorkspaceUser}
              users={workspaceUserRecords}
              workspace={workspace}
              sharedMode={dataMode === "SHARED"}
            />
          </Suspense>
        ) : (
          <>
            <GlobalHeader
              canCreate={canCreateAnywhere}
              onCreate={() => setCreateDialog({})}
              onOpenInbox={() => navigate("INBOX")}
              onSearchChange={handleGlobalSearchChange}
              search={search}
              searchInputRef={searchInputRef}
              unreadCount={unreadNotificationCount}
            />
            {section === "DASHBOARD" ? (
              <Suspense
                fallback={<div className="section-loading" role="status">Открываем обзор портфеля…</div>}
              >
                <ReleaseDashboard
                  state={state}
                  currentUser={currentUser}
                  selectedProjectId={selectedProject.id}
                  today={today}
                  onOpenProject={openProject}
                  onOpenWorkItem={openWorkItemFromPortfolio}
                />
              </Suspense>
            ) : section === "INBOX" ? (
              <div className="global-content">
                <Suspense
                  fallback={
                    <div className="section-loading" role="status">
                      Открываем входящие…
                    </div>
                  }
                >
                  <NotificationInboxView
                    currentUserId={currentUser.id}
                    state={state}
                    onMarkAllRead={() =>
                      execute(
                        {
                          type: "MARK_ALL_NOTIFICATIONS_READ",
                          actorId: currentUser.id,
                        },
                        "Все уведомления прочитаны.",
                      )
                    }
                    onOpenWorkItem={openWorkItem}
                    onSetRead={(notificationId, read) =>
                      execute({
                        type: "SET_NOTIFICATION_READ",
                        actorId: currentUser.id,
                        notificationId,
                        read,
                      })
                    }
                  />
                </Suspense>
              </div>
            ) : section === "RESOURCES" ? (
              <Suspense
                fallback={<div className="section-loading" role="status">Открываем ресурсы…</div>}
              >
                <ResourcePlanningView
                  canSchedule={canManageResources}
                  initialRangeWeeks={2}
                  scope={{ kind: "WORKSPACE", workspaceId }}
                  state={state}
                  today={today}
                  onCreateAbsence={createResourceAbsence}
                  onCreateBooking={createResourceBooking}
                  onDeleteAbsence={deleteResourceAbsence}
                  onDeleteBooking={deleteResourceBooking}
                  onOpenWorkItem={openWorkItem}
                  onUpdateAbsence={updateResourceAbsence}
                  onUpdateBooking={updateResourceBooking}
                />
              </Suspense>
            ) : section === "FINANCIALS" ? (
              <Suspense
                fallback={
                  <div className="section-loading" role="status">
                    Открываем финансовый обзор…
                  </div>
                }
              >
                <FinancialPortfolioView
                  canManage={canManageProjects}
                  onCreateBudget={(projectId) =>
                    setFinancialDialog({ type: "PROJECT_BUDGET", projectId })
                  }
                  onOpenProject={openProjectBudget}
                  state={state}
                  today={today}
                />
              </Suspense>
            ) : (
              <div className="global-content">
              {section === "PROJECTS" ? (
                <Suspense
                  fallback={<div className="section-loading" role="status">Открываем проекты…</div>}
                >
                  <ProjectRegistry
                    canManage={canManageProjects}
                    owners={state.users}
                    progressByProject={progressByProject}
                    projects={visibleProjects}
                    showArchived={showArchived}
                    onArchive={archiveProject}
                    onCreate={() => setProjectDialog({ mode: "CREATE" })}
                    onEdit={(projectId) => setProjectDialog({ mode: "EDIT", projectId })}
                    onOpen={openProject}
                    onToggleArchived={() => setShowArchived((current) => !current)}
                  />
                </Suspense>
              ) : section === "MY_WORK" ? (
                <MyWorkView
                  canEdit={canEdit}
                  today={today}
                  views={myWorkViews}
                  onOpenItem={openWorkItem}
                  onToggleBucket={toggleBucket}
                />
              ) : (
                <div className="all-tasks-page">
                  <header className="section-heading">
                    <div>
                      <h1>Все задачи</h1>
                      <p>Единый список рабочих элементов по всем проектам.</p>
                    </div>
                    <span>{allTaskViews.length} элементов</span>
                  </header>
                  {renderWorkItemViewControls(allTaskViews.length, "Все задачи")}
                  <FilterToolbar
                    filters={filters}
                    onChange={handleQuickFiltersChange}
                    statuses={state.workflowStatuses}
                    types={state.workItemTypes}
                    users={state.users}
                  />
                  <WorkItemList
                    canEdit={canEdit}
                    preserveOrder
                    selection={
                      canEdit
                        ? {
                            onToggle: handleToggleWorkItemSelection,
                            onToggleAll: handleToggleVisibleSelection,
                            selectedIds: selectedWorkItemIds,
                          }
                        : undefined
                    }
                    views={allTaskViews}
                    selectedItemId={selectedWorkItemId}
                    onOpenItem={openWorkItem}
                    onToggleBucket={toggleBucket}
                  />
                </div>
              )}
              </div>
            )}
          </>
        )}

        <MobileBottomNav
          section={section}
          unreadCount={unreadNotificationCount}
          onNavigate={navigate}
        />

        {renderBulkActions()}
      </main>

      {selectedView ? (
        <Suspense
          fallback={
            <div className="task-detail-loading" role="status">
              Открываем задачу…
            </div>
          }
        >
          <WorkItemDetails
            key={selectedView.item.id}
            activeTimer={activeTimer}
          activeTimerTaskLabel={activeTimerTaskLabel}
          activities={state.activityEvents.filter(
            (activity) =>
              getActivityWorkItemId(state, activity) === selectedView.item.id,
          )}
          availableTransitions={availableTransitions}
          canComment={canComment && selectedItemIsMutable}
          canEdit={canEdit && selectedItemIsMutable}
          canManageFinancials={canManageProjects && selectedItemIsMutable}
          canManageWorklogs={canManageWorklogs && selectedItemIsMutable}
          canMove={
            canEdit &&
            canCreate &&
            selectedItemIsMutable &&
            activeProjects.some(
              (project) => project.id !== selectedView.item.projectId,
            )
          }
          canTrackTime={canTrackTime && selectedItemIsMutable}
          canWatch={selectedItemIsMutable && currentUser.status === "ACTIVE"}
          comments={state.comments.filter(
            (comment) => comment.workItemId === selectedView.item.id,
          )}
          budgetServices={state.budgetServices.filter((service) =>
            state.projectBudgets.some(
              (budget) =>
                budget.projectId === selectedView.item.projectId &&
                budget.id === service.projectBudgetId,
            ),
          )}
          collaboration={{
            workItemId: selectedView.item.id,
            attachments: {
              attachments: state.workItemAttachments.filter(
                (attachment) => attachment.workItemId === selectedView.item.id,
              ),
              canManage: canEdit && selectedItemIsMutable,
              onDelete: async (attachmentId) => {
                const attachment = state.workItemAttachments.find(
                  (candidate) => candidate.id === attachmentId,
                );
                if (
                  !attachment ||
                  !window.confirm(`Удалить вложение «${attachment.fileName}»?`)
                ) return;
                await deleteAttachment(attachment, currentUser.id);
              },
              onDownload: (attachmentId) => {
                const attachment = state.workItemAttachments.find(
                  (candidate) => candidate.id === attachmentId,
                );
                if (attachment) void downloadAttachment(attachment);
              },
              onUpload: async (files) => {
                for (const file of files) {
                  if (
                    !(await uploadAttachment(
                      selectedView.item.id,
                      currentUser.id,
                      file,
                    ))
                  ) break;
                }
              },
              users: workspaceUserRecords.map(({ user }) => user),
            },
            checklists: {
              canEdit: canEdit && selectedItemIsMutable,
              checklists: state.workItemChecklists.filter(
                (checklist) => checklist.workItemId === selectedView.item.id,
              ),
              currentUserId: currentUser.id,
              items: state.workItemChecklistItems.filter((item) =>
                state.workItemChecklists.some(
                  (checklist) =>
                    checklist.workItemId === selectedView.item.id &&
                    checklist.id === item.checklistId,
                ),
              ),
              onCreateChecklist: (input) =>
                execute(
                  {
                    type: "CREATE_WORK_ITEM_CHECKLIST",
                    actorId: currentUser.id,
                    input: { ...input, workItemId: selectedView.item.id },
                  },
                  "Чек-лист добавлен.",
                ),
              onCreateItem: (input) =>
                execute(
                  {
                    type: "CREATE_WORK_ITEM_CHECKLIST_ITEM",
                    actorId: currentUser.id,
                    input,
                  },
                  "Пункт чек-листа добавлен.",
                ),
              onDeleteChecklist: (checklistId) =>
                execute(
                  {
                    type: "DELETE_WORK_ITEM_CHECKLIST",
                    actorId: currentUser.id,
                    checklistId,
                  },
                  "Чек-лист удалён.",
                ),
              onDeleteItem: (checklistItemId) =>
                execute(
                  {
                    type: "DELETE_WORK_ITEM_CHECKLIST_ITEM",
                    actorId: currentUser.id,
                    checklistItemId,
                  },
                  "Пункт удалён.",
                ),
              onReorderItems: (checklistId, orderedItemIds) =>
                execute(
                  {
                    type: "REORDER_WORK_ITEM_CHECKLIST_ITEMS",
                    actorId: currentUser.id,
                    checklistId,
                    orderedItemIds,
                  },
                  "Порядок пунктов сохранён.",
                ),
              onUpdateChecklist: (checklistId, input) =>
                execute(
                  {
                    type: "UPDATE_WORK_ITEM_CHECKLIST",
                    actorId: currentUser.id,
                    checklistId,
                    input,
                  },
                  "Название чек-листа обновлено.",
                ),
              onUpdateItem: (checklistItemId, input) =>
                execute(
                  {
                    type: "UPDATE_WORK_ITEM_CHECKLIST_ITEM",
                    actorId: currentUser.id,
                    checklistItemId,
                    input,
                  },
                  input.completed === undefined
                    ? "Пункт обновлён."
                    : input.completed
                      ? "Пункт выполнен."
                      : "Пункт возвращён в работу.",
                ),
              users: workspaceUserRecords.map(({ user }) => user),
            },
            approval: {
              canCancel:
                selectedItemIsMutable &&
                (currentRole === "ADMIN" ||
                  currentRole === "MANAGER" ||
                  state.workItemApprovalRequests.some(
                    (request) =>
                      request.workItemId === selectedView.item.id &&
                      request.status === "PENDING" &&
                      request.requesterId === currentUser.id,
                  )),
              canRequest: canEdit && selectedItemIsMutable,
              currentUserId: currentUser.id,
              onCancel: (approvalRequestId) =>
                execute(
                  {
                    type: "CANCEL_WORK_ITEM_APPROVAL",
                    actorId: currentUser.id,
                    approvalRequestId,
                  },
                  "Согласование отменено.",
                ),
              onCreate: (input) =>
                execute(
                  {
                    type: "CREATE_WORK_ITEM_APPROVAL",
                    actorId: currentUser.id,
                    input: { ...input, workItemId: selectedView.item.id },
                  },
                  "Запрос на согласование отправлен.",
                ),
              onRespond: (approvalRequestId, input) =>
                execute(
                  {
                    type: "RESPOND_WORK_ITEM_APPROVAL",
                    actorId: currentUser.id,
                    approvalRequestId,
                    input,
                  },
                  input.decision === "APPROVED"
                    ? "Решение согласовано."
                    : "Решение отклонено.",
                ),
              requests: state.workItemApprovalRequests.filter(
                (request) => request.workItemId === selectedView.item.id,
              ),
              responses: state.workItemApprovalResponses.filter((response) =>
                state.workItemApprovalRequests.some(
                  (request) =>
                    request.workItemId === selectedView.item.id &&
                    request.id === response.approvalRequestId,
                ),
              ),
              users: activeUserOptions.map(({ user }) => user),
            },
          }}
          currentUserId={currentUser.id}
          hierarchyAncestors={selectedHierarchyAncestors}
          hierarchyChildren={selectedHierarchyChildren}
          mode={effectiveTaskViewMode}
          isWatching={selectedItemIsWatched}
          watcherCount={selectedItemWatcherIds.length}
          onAddChild={
            canCreate && selectedItemIsMutable && defaultSelectedChildType
              ? () =>
                  openChildCreate(
                    selectedView.item.id,
                    defaultSelectedChildType.id,
                  )
              : undefined
          }
          panelAvailable={taskPanelAvailable}
          panelWidth={taskPanelWidth}
          projectItems={state.workItems.filter(
            (item) =>
              item.projectId === selectedView.item.projectId &&
              !selectedDescendantIds.has(item.id),
          )}
          resourceBookings={state.resourceBookings.filter(
            (booking) => booking.workItemId === selectedView.item.id,
          )}
          returnFocusRef={workItemReturnFocusRef}
          stages={state.stages}
          types={state.workItemTypes}
          users={workspaceUserRecords.map(({ user }) => user)}
          view={selectedView}
          onAddComment={(input) =>
            execute(
              {
                type: "ADD_COMMENT",
                actorId: currentUser.id,
                workItemId: selectedView.item.id,
                ...input,
              },
              input.parentCommentId
                ? "Ответ добавлен."
                : "Комментарий добавлен.",
            )
          }
          onArchive={archiveSelectedItem}
          onDismiss={closeSelectedWorkItem}
          onDirtyChange={setSelectedTaskDirty}
          onDeleteWorklog={(worklogId) =>
            execute(
              {
                type: "DELETE_WORKLOG",
                actorId: currentUser.id,
                worklogId,
              },
              "Запись времени удалена.",
            )
          }
          onDiscardTimer={() =>
            execute(
              { type: "DISCARD_TIMER", actorId: currentUser.id },
              "Таймер сброшен.",
            )
          }
          onLogWork={(input) =>
            execute(
              {
                type: "LOG_WORK",
                actorId: currentUser.id,
                workItemId: selectedView.item.id,
                input,
              },
              "Время записано.",
            )
          }
          onModeChange={changeTaskViewMode}
          onMove={() => setMoveDialogOpen(true)}
          onOpenRelatedItem={openWorkItem}
          onPanelWidthChange={setTaskPanelWidth}
          onSave={saveWorkItem}
          onStartTimer={() =>
            execute(
              {
                type: "START_TIMER",
                actorId: currentUser.id,
                workItemId: selectedView.item.id,
              },
              "Таймер запущен.",
            )
          }
          onStopTimer={(description) =>
            execute(
              {
                type: "STOP_TIMER",
                actorId: currentUser.id,
                description,
              },
              "Таймер остановлен, время записано.",
            )
          }
          onToggleBucket={() => toggleBucket(selectedView.item.id)}
          onToggleWatch={() =>
            execute(
              {
                type: selectedItemIsWatched
                  ? "UNWATCH_WORK_ITEM"
                  : "WATCH_WORK_ITEM",
                actorId: currentUser.id,
                workItemId: selectedView.item.id,
              },
              selectedItemIsWatched
                ? "Наблюдение за задачей отключено."
                : "Вы наблюдаете за задачей.",
            )
          }
          onTransition={(transitionId) =>
            execute(
              {
                type: "TRANSITION_WORK_ITEM",
                actorId: currentUser.id,
                workItemId: selectedView.item.id,
                transitionId,
              },
              "Статус обновлен.",
            )
          }
          onUpdateWorklog={(worklogId, input) =>
            execute(
              {
                type: "UPDATE_WORKLOG",
                actorId: currentUser.id,
                worklogId,
                input,
              },
              "Запись времени обновлена.",
            )
          }
            worklogs={state.worklogs}
          />
        </Suspense>
      ) : null}

      {moveDialogOpen && selectedItem ? (
        <Suspense fallback={<div className="section-loading" role="status">Открываем перенос…</div>}>
          <MoveWorkItemDialog
            state={state}
            workItemId={selectedItem.id}
            onDismiss={() => setMoveDialogOpen(false)}
            onMove={moveSelectedWorkItem}
          />
        </Suspense>
      ) : null}

      {createDialog ? (
        <QuickCreateDialog
          defaultAssigneeId={section === "MY_WORK" ? currentUser.id : undefined}
          defaultBucket={createDialog.destination?.planningBucket}
          defaultParentId={createDialog.parentId}
          defaultProjectId={selectedProject.id}
          defaultTypeId={createDialog.typeId}
          projects={activeProjects}
          stages={state.stages}
          types={state.workItemTypes}
          users={state.users}
          workItems={state.workItems}
          onCreate={handleCreateWorkItem}
          onDismiss={() => setCreateDialog(undefined)}
        />
      ) : null}

      {savedViewDialog ? (
        <SavedViewDialog
          initialName={
            savedViewDialog.mode === "COPY" && savedViewDialogSource
              ? `${savedViewDialogSource.name} — копия`
              : savedViewDialogSource?.name
          }
          initialVisibility={
            savedViewDialog.mode === "COPY"
              ? "PERSONAL"
              : savedViewDialogSource?.visibility
          }
          mode={savedViewDialog.mode}
          open
          onDismiss={() => setSavedViewDialog(undefined)}
          onSubmit={handleSavedViewSubmit}
        />
      ) : null}

      <BulkEditDialog
        assigneeOptions={bulkAssigneeOptions}
        draft={bulkDraft}
        onChange={setBulkDraft}
        onConfirm={handleBulkUpdate}
        onDismiss={() => setBulkDialogOpen(false)}
        open={bulkDialogOpen}
        planningOptions={bulkPlanningOptions}
        priorityOptions={bulkPriorityOptions}
        selectedCount={selectedBulkViews.length}
        stageDisabledReason={
          selectedBulkProjectIds.size > 1
            ? "Этап можно изменить только у задач одного проекта."
            : undefined
        }
        stageOptions={bulkStageOptions}
        statusOptions={bulkStatusOptions}
      />

      {projectDialog ? (
        <Suspense fallback={<div className="section-loading" role="status">Открываем проект…</div>}>
          <ProjectDialog
            defaultOwnerId={currentUser.id}
            project={dialogProject}
            users={state.users}
            onSave={saveProject}
            onDismiss={() => setProjectDialog(undefined)}
          />
        </Suspense>
      ) : null}

      {stageDialog ? (
        <Suspense fallback={<div className="section-loading" role="status">Открываем этап…</div>}>
          <StageDialog
            project={selectedProject}
            stage={dialogStage}
            onSave={saveStage}
            onDismiss={() => setStageDialog(undefined)}
          />
        </Suspense>
      ) : null}

      {financialDialog?.type === "PROJECT_BUDGET" &&
      financialDialogProject ? (
        <Suspense fallback={<div className="section-loading" role="status">Открываем бюджет…</div>}>
          <ProjectBudgetDialog
            budget={financialDialogBudget}
            clientCompanies={state.clientCompanies.filter(
              (company) =>
                company.workspaceId === financialDialogProject.workspaceId,
            )}
            currencyLocked={state.worklogs.some(
              (worklog) =>
                worklog.projectId === financialDialogProject.id &&
                worklog.currencyCodeSnapshot !== undefined,
            )}
            onDismiss={() => setFinancialDialog(undefined)}
            onSave={(input) =>
              saveProjectBudget(financialDialogProject.id, input)
            }
            project={financialDialogProject}
          />
        </Suspense>
      ) : null}

      {(financialDialog?.type === "CREATE_SERVICE" ||
        financialDialog?.type === "EDIT_SERVICE") &&
      financialDialogBudget ? (
        <Suspense fallback={<div className="section-loading" role="status">Открываем услугу…</div>}>
          <BudgetServiceDialog
            billingModelLocked={
              financialDialogService !== undefined &&
              state.worklogs.some(
                (worklog) =>
                  worklog.budgetServiceId === financialDialogService.id,
              )
            }
            budget={financialDialogBudget}
            onDismiss={() => setFinancialDialog(undefined)}
            onSave={(input) =>
              saveBudgetService(
                financialDialog.projectId,
                financialDialog.type === "EDIT_SERVICE"
                  ? financialDialog.serviceId
                  : undefined,
                input,
              )
            }
            service={financialDialogService}
          />
        </Suspense>
      ) : null}

      {dataDialogOpen ? (
        <Suspense fallback={<div className="section-loading" role="status">Открываем управление данными…</div>}>
          <DataManagementDialog
            allowImport={dataMode === "LOCAL" || canReplaceSharedState}
            state={state}
            recovery={recovery}
            onDismiss={() => setDataDialogOpen(false)}
            onDismissRecovery={dismissRecovery}
            onExportData={exportData}
            onPreviewImport={previewImport}
            onImportData={importData}
            onImported={handleImportedData}
          />
        </Suspense>
      ) : null}

      {notice ? (
        <div
          className="app-notice"
          data-tone={notice.tone}
          role={
            notice.tone === "danger" || notice.tone === "warning"
              ? "alert"
              : "status"
          }
        >
          {noticeIcon(notice.tone)}
          <span>{notice.message}</span>
          <IconButton label="Закрыть сообщение" size="sm" onClick={dismissNotice}>
            <X size={15} />
          </IconButton>
        </div>
      ) : null}
    </div>
  );
}
