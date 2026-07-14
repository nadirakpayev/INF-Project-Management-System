import { DomainError } from "./errors";
import {
  WORKSPACE_ROLES,
  type DomainState,
  type EntityId,
  type WorkspaceRole,
} from "./types";

export const PERMISSION_ACTIONS = [
  "READ",
  "MANAGE_WORKSPACE",
  "MANAGE_PROJECTS",
  "MANAGE_STAGES",
  "CREATE_WORK_ITEMS",
  "EDIT_WORK_ITEMS",
  "TRANSITION_WORK_ITEMS",
  "ARCHIVE_WORK_ITEMS",
  "ADD_COMMENTS",
  "TRACK_TIME",
  "MANAGE_WORKLOGS",
  "MANAGE_RESOURCES",
] as const;

export type PermissionAction = (typeof PERMISSION_ACTIONS)[number];

const ACTION_ROLES: Record<PermissionAction, readonly WorkspaceRole[]> = {
  READ: ["ADMIN", "MANAGER", "MEMBER", "VIEWER"],
  MANAGE_WORKSPACE: ["ADMIN"],
  MANAGE_PROJECTS: ["ADMIN", "MANAGER"],
  MANAGE_STAGES: ["ADMIN", "MANAGER"],
  CREATE_WORK_ITEMS: ["ADMIN", "MANAGER", "MEMBER"],
  EDIT_WORK_ITEMS: ["ADMIN", "MANAGER", "MEMBER"],
  TRANSITION_WORK_ITEMS: ["ADMIN", "MANAGER", "MEMBER"],
  ARCHIVE_WORK_ITEMS: ["ADMIN", "MANAGER", "MEMBER"],
  ADD_COMMENTS: ["ADMIN", "MANAGER", "MEMBER"],
  TRACK_TIME: ["ADMIN", "MANAGER", "MEMBER"],
  MANAGE_WORKLOGS: ["ADMIN", "MANAGER"],
  MANAGE_RESOURCES: ["ADMIN", "MANAGER"],
};

export type RolePermissionMatrix = Readonly<
  Record<WorkspaceRole, Readonly<Record<PermissionAction, boolean>>>
>;

/**
 * Единая read-only матрица для экранов ролей и проверок прав. Она строится из
 * ACTION_ROLES, поэтому UI не приходится поддерживать вторую копию правил.
 */
export const ROLE_PERMISSION_MATRIX = Object.freeze(
  Object.fromEntries(
    WORKSPACE_ROLES.map((role) => [
      role,
      Object.freeze(
        Object.fromEntries(
          PERMISSION_ACTIONS.map((action) => [
            action,
            ACTION_ROLES[action].includes(role),
          ]),
        ),
      ),
    ]),
  ),
) as RolePermissionMatrix;

export function can(role: WorkspaceRole, action: PermissionAction): boolean {
  return ROLE_PERMISSION_MATRIX[role][action];
}

export function isReadOnlyRole(role: WorkspaceRole): boolean {
  return role === "VIEWER";
}

export function getWorkspaceRole(
  state: DomainState,
  userId: EntityId,
  workspaceId?: EntityId,
): WorkspaceRole | undefined {
  const membership = state.workspaceMembers.find(
    (candidate) =>
      candidate.userId === userId &&
      (workspaceId === undefined || candidate.workspaceId === workspaceId),
  );

  return membership?.role;
}

export function assertPermission(
  state: DomainState,
  actorId: EntityId,
  action: PermissionAction,
  workspaceId?: EntityId,
): WorkspaceRole {
  const actor = state.users.find((user) => user.id === actorId);
  const role = getWorkspaceRole(state, actorId, workspaceId);

  if (!actor || actor.status !== "ACTIVE" || !role || !can(role, action)) {
    throw new DomainError(
      "FORBIDDEN",
      "У текущей роли нет прав на это действие.",
      { actorId, action, workspaceId },
    );
  }

  return role;
}
