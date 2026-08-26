#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_MANIFEST_PATH = path.resolve(
  SCRIPT_DIR,
  "../../demo-data/jira-workspace/jira-workspace-2026-08-26.json",
);
const MAX_COMMANDS_PER_REQUEST = 50;
const APPLY_CONFIRMATION = "JIRA-WORKSPACE";
const JIRA_ADMIN_USER = "Nadir Akpayev";
const CURRENT_PROFILE_USER_ID = "user-alina";
const CURRENT_PROFILE_JIRA_USER = "Gleb Sologubov";
const SUPERSEDED_JIRA_USER_ID = "user-jira-gleb-sologubov";
const REPLACED_PROJECT_KEYS = new Set(["PM", "PORTAL", "MOBILE", "KB", "WEB", "BANK"]);
const REPLACED_USER_IDS = new Set([
  "user-alexey",
  "user-daniyar",
  "user-maria",
  "user-olga",
]);

const TYPE_IDS = {
  Epic: "type-epic",
  Task: "type-task",
  "Business Task": "type-task",
  Story: "type-task",
  Note: "type-task",
  Bug: "type-bug",
  "Sub-task": "type-subtask",
  Subtask: "type-subtask",
};

const TYPE_LEVELS = {
  "type-epic": 1,
  "type-task": 2,
  "type-bug": 2,
  "type-subtask": 3,
};

const PRIORITIES = {
  Highest: "URGENT",
  High: "HIGH",
  Medium: "MEDIUM",
  Low: "LOW",
  Lowest: "LOW",
};

function requireArray(value, name) {
  if (!Array.isArray(value)) throw new Error(`${name} must be an array.`);
  return value;
}

function assertUnique(items, selector, name) {
  const seen = new Set();
  for (const item of items) {
    const key = selector(item);
    if (!key || seen.has(key)) {
      throw new Error(`${name} contains an empty or duplicate key: ${String(key)}.`);
    }
    seen.add(key);
  }
}

function normalizeLabel(value) {
  return String(value)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9а-яё_-]+/giu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

function workItemId(issueKey) {
  return `work-item-jira-${issueKey.toLowerCase()}`;
}

function statusId(issue) {
  if (issue.statusCategory === "done") return "status-done";
  if (issue.statusCategory === "indeterminate") {
    return /review|ревью|провер/iu.test(issue.status) ? "status-review" : "status-in-progress";
  }
  return "status-todo";
}

function issueDepth(issue, issueByKey) {
  let depth = 0;
  let current = issue;
  const visited = new Set();
  while (current.parentKey) {
    if (visited.has(current.key)) throw new Error(`Jira hierarchy cycle at ${current.key}.`);
    visited.add(current.key);
    current = issueByKey.get(current.parentKey);
    if (!current) throw new Error(`Missing parent ${issue.parentKey} for ${issue.key}.`);
    depth += 1;
  }
  return depth;
}

function issueLabels(issue) {
  const labels = [
    "jira",
    `jira-${normalizeLabel(issue.projectKey)}`,
    `jira-type-${normalizeLabel(issue.type)}`,
    `jira-status-${normalizeLabel(issue.status)}`,
    ...(issue.labels ?? []).map((item) => `jira-label-${normalizeLabel(item)}`),
    ...(issue.components ?? []).map((item) => `component-${normalizeLabel(item)}`),
  ];
  if (issue.status === "Cancelled") labels.push("cancelled");
  return [...new Set(labels.filter((item) => item && !item.endsWith("-")))].slice(0, 30);
}

function issueDescription(issue) {
  const metadata = [
    `Источник: внутренняя Jira, ${issue.key}`,
    `Тип: ${issue.type}`,
    `Статус: ${issue.status}`,
    issue.assignee ? `Исполнитель: ${issue.assignee}` : "Исполнитель: не назначен",
    issue.reporter ? `Постановщик: ${issue.reporter}` : null,
    issue.creator && issue.creator !== issue.reporter ? `Автор: ${issue.creator}` : null,
    issue.created ? `Создано: ${issue.created}` : null,
    issue.updated ? `Обновлено: ${issue.updated}` : null,
    issue.resolutionDate ? `Завершено: ${issue.resolutionDate}` : null,
    issue.descriptionRedacted ? "Приватные адреса и секреты в описании отредактированы." : null,
  ].filter(Boolean);
  return issue.description
    ? `${metadata.join("\n")}\n\nОписание из Jira (санитизировано):\n${issue.description}`
    : metadata.join("\n");
}

function projectSummary(project, generatedAt) {
  return `Срез внутренней Jira на ${generatedAt}: ${project.issueCount} задач, ${project.openIssueCount} открытых.`;
}

function projectDescription(project, manifest) {
  return [
    `Источник: внутренняя Jira, проект ${project.key} (${project.jiraProjectType}).`,
    `Импортировано задач: ${project.issueCount}.`,
    `В работе: ${project.inProgressIssueCount}; завершено: ${project.doneIssueCount}.`,
    `Просрочено открытых задач по данным Jira: ${project.overdueOpenIssueCount}.`,
    `Снимок: ${manifest.snapshot.generatedAt}. Проект SD исключён.`,
  ].join("\n");
}

export function validateManifest(manifest) {
  if (!manifest?.snapshot || typeof manifest.snapshot !== "object") {
    throw new Error("Manifest snapshot metadata is missing.");
  }
  const users = requireArray(manifest.users, "manifest.users");
  const projects = requireArray(manifest.projects, "manifest.projects");
  const issues = requireArray(manifest.issues, "manifest.issues");
  if (manifest.snapshot.projectCount !== projects.length) throw new Error("Project count mismatch.");
  if (manifest.snapshot.issueCount !== issues.length) throw new Error("Issue count mismatch.");
  if (manifest.snapshot.userCount !== users.length) throw new Error("User count mismatch.");
  assertUnique(users, (item) => item.userId, "manifest.users userId");
  assertUnique(users, (item) => item.displayName, "manifest.users displayName");
  assertUnique(users, (item) => String(item.email).toLowerCase(), "manifest.users email");
  assertUnique(projects, (item) => item.key, "manifest.projects key");
  assertUnique(projects, (item) => item.projectId, "manifest.projects projectId");
  assertUnique(projects, (item) => item.stageId, "manifest.projects stageId");
  assertUnique(issues, (item) => item.key, "manifest.issues key");
  if (projects.some((project) => project.key === "SD") || issues.some((issue) => issue.projectKey === "SD")) {
    throw new Error("Project SD must not be present in the Jira demo manifest.");
  }
  if (users.some((user) => !String(user.email).endsWith("@demo.local"))) {
    throw new Error("Only privacy-safe demo.local e-mail addresses are allowed.");
  }
  const usersByName = new Map(users.map((user) => [user.displayName, user]));
  if (!usersByName.has(JIRA_ADMIN_USER)) throw new Error(`${JIRA_ADMIN_USER} is missing.`);
  if (usersByName.get(CURRENT_PROFILE_JIRA_USER)?.userId !== CURRENT_PROFILE_USER_ID) {
    throw new Error(`${CURRENT_PROFILE_JIRA_USER} must reuse the protected current profile ${CURRENT_PROFILE_USER_ID}.`);
  }
  const projectsByKey = new Map(projects.map((project) => [project.key, project]));
  const issueByKey = new Map(issues.map((issue) => [issue.key, issue]));
  const projectIssueCounts = new Map(projects.map((project) => [project.key, 0]));
  for (const issue of issues) {
    const project = projectsByKey.get(issue.projectKey);
    if (!project) throw new Error(`Unknown project ${issue.projectKey} on ${issue.key}.`);
    projectIssueCounts.set(issue.projectKey, projectIssueCounts.get(issue.projectKey) + 1);
    if (!TYPE_IDS[issue.type]) throw new Error(`Unsupported Jira type ${issue.type} on ${issue.key}.`);
    for (const name of [issue.assignee, issue.reporter, issue.creator].filter(Boolean)) {
      if (!usersByName.has(name)) throw new Error(`Unknown Jira user ${name} on ${issue.key}.`);
    }
    if (issue.parentKey) {
      const parent = issueByKey.get(issue.parentKey);
      if (!parent || parent.projectKey !== issue.projectKey) {
        throw new Error(`Invalid parent ${issue.parentKey} for ${issue.key}.`);
      }
      const parentLevel = TYPE_LEVELS[TYPE_IDS[parent.type]];
      const childLevel = TYPE_LEVELS[TYPE_IDS[issue.type]];
      if (parentLevel >= childLevel || childLevel - parentLevel !== 1) {
        throw new Error(`Unsupported hierarchy ${parent.type} -> ${issue.type} on ${issue.key}.`);
      }
    } else if (TYPE_IDS[issue.type] === "type-subtask") {
      throw new Error(`Sub-task ${issue.key} has no parent.`);
    }
    issueDepth(issue, issueByKey);
  }
  for (const project of projects) {
    if (projectIssueCounts.get(project.key) !== project.issueCount) {
      throw new Error(`Issue count mismatch for ${project.key}.`);
    }
  }
  return { users, projects, issues, usersByName, projectsByKey, issueByKey };
}

function findActiveAdmin(state, workspaceId) {
  const active = new Set((state.users ?? []).filter((user) => user.status === "ACTIVE").map((user) => user.id));
  const member = (state.workspaceMembers ?? []).find(
    (item) => item.workspaceId === workspaceId && item.role === "ADMIN" && active.has(item.userId),
  );
  if (!member) throw new Error("PREPROD workspace has no active ADMIN for the import.");
  return member.userId;
}

function assertCatalog(state) {
  for (const typeId of new Set(Object.values(TYPE_IDS))) {
    if (!state.workItemTypes?.some((item) => item.id === typeId)) {
      throw new Error(`Required work-item type is missing: ${typeId}.`);
    }
  }
  for (const id of ["status-todo", "status-in-progress", "status-review", "status-done"]) {
    if (!state.workflowStatuses?.some((item) => item.id === id)) {
      throw new Error(`Required workflow status is missing: ${id}.`);
    }
  }
}

function resolveUsers(state, users) {
  const byId = new Map((state.users ?? []).map((user) => [user.id, user]));
  const byName = new Map((state.users ?? []).map((user) => [user.displayName, user]));
  const result = new Map();
  for (const person of users) {
    const idMatch = byId.get(person.userId);
    const nameMatch = byName.get(person.displayName);
    if (person.userId === CURRENT_PROFILE_USER_ID) {
      if (!idMatch) throw new Error(`Protected current profile ${CURRENT_PROFILE_USER_ID} is missing.`);
      result.set(person.displayName, CURRENT_PROFILE_USER_ID);
      continue;
    }
    if (idMatch && nameMatch && idMatch.id !== nameMatch.id) {
      throw new Error(`Jira user ${person.displayName} conflicts with ${idMatch.id}/${nameMatch.id}.`);
    }
    if (idMatch && idMatch.displayName !== person.displayName) {
      throw new Error(`${person.userId} is already used by ${idMatch.displayName}.`);
    }
    result.set(person.displayName, idMatch?.id ?? nameMatch?.id ?? person.userId);
  }
  return result;
}

function makeCurrentProfileMigration(state, manifest, actorId, workspaceId) {
  const desired = manifest.users.find((person) => person.userId === CURRENT_PROFILE_USER_ID);
  if (!desired) throw new Error(`Manifest does not define ${CURRENT_PROFILE_USER_ID}.`);
  const target = (state.users ?? []).find((user) => user.id === CURRENT_PROFILE_USER_ID);
  if (!target || target.status !== "ACTIVE" || state.currentUserId !== target.id) {
    throw new Error(`Protected current profile ${CURRENT_PROFILE_USER_ID} is unavailable.`);
  }
  const planningState = {
    ...state,
    users: (state.users ?? []).map((user) => ({ ...user })),
    workItems: (state.workItems ?? []).map((item) => ({ ...item })),
    projects: (state.projects ?? []).map((project) => ({ ...project })),
  };
  const commands = [];
  const duplicate = planningState.users.find(
    (user) =>
      user.id !== target.id &&
      (user.id === SUPERSEDED_JIRA_USER_ID ||
        user.displayName === desired.displayName ||
        String(user.email).toLowerCase() === desired.email.toLowerCase()),
  );
  if (!duplicate) return { commands, planningState };

  const archivedEmail = `archived.${SUPERSEDED_JIRA_USER_ID}@demo.local`;
  const archivedDisplayName = `${desired.displayName} · архивный дубль`;
  if (
    duplicate.displayName !== archivedDisplayName ||
    duplicate.email !== archivedEmail ||
    duplicate.jobTitle !== undefined ||
    duplicate.capacityMinutesPerDay !== undefined
  ) {
    commands.push({
      type: "UPDATE_USER",
      actorId,
      workspaceId,
      userId: duplicate.id,
      input: {
        displayName: archivedDisplayName,
        email: archivedEmail,
        jobTitle: null,
        capacityMinutesPerDay: null,
      },
    });
  }
  duplicate.displayName = archivedDisplayName;
  duplicate.email = archivedEmail;
  delete duplicate.jobTitle;
  delete duplicate.capacityMinutesPerDay;

  for (const item of planningState.workItems.filter((workItem) => workItem.assigneeId === duplicate.id)) {
    commands.push({
      type: "UPDATE_WORK_ITEM",
      actorId,
      workItemId: item.id,
      input: { assigneeId: target.id },
    });
    item.assigneeId = target.id;
  }
  for (const project of planningState.projects.filter((item) => item.ownerId === duplicate.id)) {
    commands.push({
      type: "UPDATE_PROJECT",
      actorId,
      projectId: project.id,
      input: { ownerId: target.id },
    });
    project.ownerId = target.id;
  }
  if (duplicate.status === "ACTIVE") {
    commands.push({
      type: "SET_USER_STATUS",
      actorId,
      workspaceId,
      userId: duplicate.id,
      status: "INACTIVE",
    });
    duplicate.status = "INACTIVE";
  }
  return { commands, planningState };
}

function sameOptional(left, right) {
  return (left ?? undefined) === (right ?? undefined);
}

function makeUserCommands(state, manifest, actorId, workspaceId, teamId, resolvedUserIds) {
  const commands = [];
  const usersById = new Map((state.users ?? []).map((user) => [user.id, user]));
  const membersByUser = new Map(
    (state.workspaceMembers ?? []).filter((member) => member.workspaceId === workspaceId).map((member) => [member.userId, member]),
  );
  const emailOwners = new Map((state.users ?? []).map((user) => [String(user.email).toLowerCase(), user.id]));
  for (const person of manifest.users) {
    const userId = resolvedUserIds.get(person.displayName);
    const existing = usersById.get(userId);
    const emailOwner = emailOwners.get(person.email.toLowerCase());
    if (emailOwner && emailOwner !== userId) throw new Error(`${person.email} is already used by ${emailOwner}.`);
    if (!existing) {
      commands.push({
        type: "ADD_WORKSPACE_USER",
        actorId,
        input: {
          id: userId,
          workspaceMemberId: `workspace-member-${userId}`,
          teamMemberId: `team-member-${userId}`,
          workspaceId,
          teamId,
          displayName: person.displayName,
          email: person.email,
          role: person.role,
          avatarColor: person.avatarColor,
        },
      });
      continue;
    }
    if (!membersByUser.has(userId)) throw new Error(`${userId} is not a member of ${workspaceId}.`);
    const desired = {
      displayName: person.displayName,
      email: person.email,
      jobTitle: null,
      avatarColor: person.avatarColor,
      capacityMinutesPerDay: null,
    };
    if (
      existing.displayName !== desired.displayName ||
      existing.email !== desired.email ||
      !sameOptional(existing.jobTitle, desired.jobTitle) ||
      !sameOptional(existing.avatarColor, desired.avatarColor) ||
      !sameOptional(existing.capacityMinutesPerDay, desired.capacityMinutesPerDay)
    ) {
      commands.push({ type: "UPDATE_USER", actorId, workspaceId, userId, input: desired });
    }
    if (existing.status !== "ACTIVE") {
      commands.push({ type: "SET_USER_STATUS", actorId, workspaceId, userId, status: "ACTIVE" });
    }
    const member = membersByUser.get(userId);
    if (member.role !== person.role) {
      commands.push({ type: "SET_USER_ROLE", actorId, workspaceId, userId, role: person.role });
    }
  }
  return commands;
}

function findProject(state, desired) {
  const byId = (state.projects ?? []).find((project) => project.id === desired.projectId);
  const byKey = (state.projects ?? []).find((project) => project.key === desired.key);
  if (byId && byKey && byId.id !== byKey.id) throw new Error(`Project ${desired.key} conflicts by id/key.`);
  if (byId && byId.key !== desired.key) throw new Error(`${desired.projectId} already uses key ${byId.key}.`);
  if (byKey && byKey.id !== desired.projectId) throw new Error(`Key ${desired.key} is already used by ${byKey.id}.`);
  return byId ?? byKey;
}

function makeProjectCommands(state, manifest, actorId, workspaceId, teamId, resolvedUserIds) {
  const commands = [];
  const stagesById = new Map((state.stages ?? []).map((stage) => [stage.id, stage]));
  for (const desired of manifest.projects) {
    const ownerId = resolvedUserIds.get(desired.owner);
    if (!ownerId) throw new Error(`Project owner ${desired.owner} is not in the user catalog.`);
    const projectInput = {
      id: desired.projectId,
      workspaceId,
      teamId,
      key: desired.key,
      name: desired.name,
      ownerId,
      status: desired.status,
      health: desired.health,
      summary: projectSummary(desired, manifest.snapshot.generatedAt),
      description: projectDescription(desired, manifest),
      startDate: desired.startDate,
      targetDate: desired.targetDate,
      color: desired.color,
    };
    const existing = findProject(state, desired);
    if (!existing) {
      commands.push({ type: "CREATE_PROJECT", actorId, input: projectInput });
    } else {
      if (existing.archivedAt || existing.status === "ARCHIVED") {
        throw new Error(`Jira project ${desired.key} already exists but is archived.`);
      }
      const update = { ...projectInput };
      delete update.id;
      delete update.workspaceId;
      delete update.teamId;
      const changed = Object.entries(update).some(([key, value]) => !sameOptional(existing[key], value));
      if (changed) commands.push({ type: "UPDATE_PROJECT", actorId, projectId: existing.id, input: update });
    }
    const stageInput = {
      id: desired.stageId,
      projectId: desired.projectId,
      title: `Срез Jira · ${manifest.snapshot.generatedAt}`,
      startDate: desired.startDate,
      endDate: desired.targetDate,
      description: `Полный период задач проекта ${desired.key} в импортированном снимке Jira.`,
      sequence: 1,
    };
    const stage = stagesById.get(desired.stageId);
    if (!stage) {
      commands.push({ type: "CREATE_STAGE", actorId, input: stageInput });
    } else {
      if (stage.projectId !== desired.projectId) throw new Error(`Stage ${desired.stageId} belongs to another project.`);
      const update = { ...stageInput };
      delete update.id;
      delete update.projectId;
      delete update.sequence;
      const changed = Object.entries(update).some(([key, value]) => !sameOptional(stage[key], value));
      if (changed) commands.push({ type: "UPDATE_STAGE", actorId, stageId: stage.id, input: update });
    }
  }
  return commands;
}

function makeIssueCommands(state, manifest, actorId, resolvedUserIds) {
  const existingById = new Map((state.workItems ?? []).map((item) => [item.id, item]));
  const projectByKey = new Map(manifest.projects.map((project) => [project.key, project]));
  const issueByKey = new Map(manifest.issues.map((issue) => [issue.key, issue]));
  const sorted = [...manifest.issues].sort((left, right) => {
    const projectDifference = left.projectKey.localeCompare(right.projectKey);
    if (projectDifference !== 0) return projectDifference;
    const depthDifference = issueDepth(left, issueByKey) - issueDepth(right, issueByKey);
    if (depthDifference !== 0) return depthDifference;
    return Number(left.key.split("-").at(-1)) - Number(right.key.split("-").at(-1));
  });
  const commands = [];
  for (const issue of sorted) {
    const id = workItemId(issue.key);
    const existing = existingById.get(id);
    const project = projectByKey.get(issue.projectKey);
    if (existing) {
      if (existing.projectId !== project.projectId) throw new Error(`${id} belongs to another project.`);
      continue;
    }
    commands.push({
      type: "CREATE_WORK_ITEM",
      actorId,
      input: {
        id,
        projectId: project.projectId,
        title: `[${issue.key}] ${issue.summary}`,
        typeId: TYPE_IDS[issue.type],
        statusId: statusId(issue),
        reporterId: resolvedUserIds.get(issue.reporter) ?? actorId,
        priority: PRIORITIES[issue.priority] ?? "NO_PRIORITY",
        planningBucket: issue.status === "Backlog" ? "BACKLOG" : "ACTIVE",
        description: issueDescription(issue),
        ...(issue.assignee ? { assigneeId: resolvedUserIds.get(issue.assignee) } : {}),
        ...(issue.dueDate ? { dueDate: issue.dueDate } : {}),
        labels: issueLabels(issue),
        ...(issue.parentKey
          ? { parentId: workItemId(issue.parentKey) }
          : { directStageId: project.stageId }),
      },
    });
  }
  return commands;
}

function makeCleanupCommands(state, workspaceId, jiraAdminId) {
  const commands = [];
  const activeTimerUsers = new Set((state.activeTimers ?? []).map((timer) => timer.userId));
  for (const userId of REPLACED_USER_IDS) {
    const user = (state.users ?? []).find((item) => item.id === userId);
    if (user?.status === "ACTIVE" && activeTimerUsers.has(userId)) {
      throw new Error(`Cannot replace ${userId}: the user has an active timer.`);
    }
  }
  for (const project of state.projects ?? []) {
    if (REPLACED_PROJECT_KEYS.has(project.key) && !project.archivedAt && project.status !== "ARCHIVED") {
      commands.push({ type: "ARCHIVE_PROJECT", actorId: jiraAdminId, projectId: project.id });
    }
  }
  for (const userId of REPLACED_USER_IDS) {
    const user = (state.users ?? []).find((item) => item.id === userId);
    if (user?.status === "ACTIVE") {
      commands.push({ type: "SET_USER_STATUS", actorId: jiraAdminId, workspaceId, userId, status: "INACTIVE" });
    }
  }
  return commands;
}

function chunk(commands) {
  const result = [];
  for (let index = 0; index < commands.length; index += MAX_COMMANDS_PER_REQUEST) {
    result.push(commands.slice(index, index + MAX_COMMANDS_PER_REQUEST));
  }
  return result;
}

export function buildImportPlan(snapshot, manifest) {
  const state = snapshot?.state ?? snapshot;
  if (!state || typeof state !== "object") throw new Error("Invalid state snapshot.");
  const validated = validateManifest(manifest);
  assertCatalog(state);
  const workspace = state.workspaces?.find((item) => item.id === "workspace-inf-pmo") ?? state.workspaces?.[0];
  if (!workspace) throw new Error("No workspace found in PREPROD state.");
  const team = state.teams?.find((item) => item.id === "team-digital" && item.workspaceId === workspace.id)
    ?? state.teams?.find((item) => item.workspaceId === workspace.id);
  if (!team) throw new Error("No team found in target workspace.");
  const originalActorId = findActiveAdmin(state, workspace.id);
  const migration = makeCurrentProfileMigration(
    state,
    manifest,
    originalActorId,
    workspace.id,
  );
  const planningState = migration.planningState;
  const resolvedUserIds = resolveUsers(planningState, validated.users);
  const jiraAdminId = resolvedUserIds.get(JIRA_ADMIN_USER);
  const bootstrap = [
    ...migration.commands,
    ...makeUserCommands(
      planningState,
      manifest,
      originalActorId,
      workspace.id,
      team.id,
      resolvedUserIds,
    ),
    ...makeProjectCommands(
      planningState,
      manifest,
      originalActorId,
      workspace.id,
      team.id,
      resolvedUserIds,
    ),
  ];
  const jira = makeIssueCommands(planningState, manifest, originalActorId, resolvedUserIds);
  const cleanup = makeCleanupCommands(planningState, workspace.id, jiraAdminId);
  const batches = [...chunk(bootstrap), ...chunk(jira), ...chunk(cleanup)];
  return {
    actorId: originalActorId,
    jiraAdminId,
    workspaceId: workspace.id,
    teamId: team.id,
    bootstrapCommands: bootstrap.length,
    jiraCommands: jira.length,
    cleanupCommands: cleanup.length,
    totalCommands: bootstrap.length + jira.length + cleanup.length,
    batches,
  };
}

function parseArgs(argv) {
  const result = { apply: false, confirm: null, baseUrl: null, manifestPath: DEFAULT_MANIFEST_PATH };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--apply") result.apply = true;
    else if (arg === "--confirm") result.confirm = argv[++index];
    else if (arg === "--base-url") result.baseUrl = argv[++index];
    else if (arg === "--manifest") result.manifestPath = path.resolve(argv[++index]);
    else if (arg === "--help" || arg === "-h") result.help = true;
    else throw new Error(`Unknown argument: ${arg}`);
  }
  return result;
}

function apiRoot(baseUrl) {
  const normalized = baseUrl.replace(/\/+$/, "");
  return normalized.endsWith("/api") ? normalized : `${normalized}/api`;
}

async function loadJson(filePath) {
  return JSON.parse(await readFile(filePath, "utf8"));
}

async function requestJson(url, options) {
  const response = await fetch(url, options);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = body?.error?.message ?? body?.message ?? JSON.stringify(body);
    throw new Error(`${response.status} ${response.statusText}: ${message}`);
  }
  return body;
}

async function executePlan(root, snapshot, plan) {
  let revision = snapshot.revision;
  if (!Number.isSafeInteger(revision)) throw new Error("State response has no valid revision.");
  for (let index = 0; index < plan.batches.length; index += 1) {
    const commands = plan.batches[index];
    const requestId = `jira-workspace-20260826-${Date.now()}-${index + 1}`;
    const next = await requestJson(`${root}/commands`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ requestId, expectedRevision: revision, commands }),
    });
    revision = next.revision;
    process.stdout.write(`${JSON.stringify({ batch: index + 1, commands: commands.length, revision })}\n`);
  }
  return revision;
}

function verifyImportedState(finalSnapshot, manifest, plan) {
  const state = finalSnapshot.state ?? finalSnapshot;
  const expectedKeys = new Set(manifest.projects.map((project) => project.key));
  const activeProjects = state.projects.filter((project) => !project.archivedAt && project.status !== "ARCHIVED");
  const importedIssues = state.workItems.filter((item) => item.id.startsWith("work-item-jira-"));
  const projectCounts = Object.fromEntries(manifest.projects.map((project) => [
    project.key,
    importedIssues.filter((item) => item.projectId === project.projectId).length,
  ]));
  const result = {
    revision: finalSnapshot.revision,
    currentUserId: state.currentUserId,
    currentUserDisplayName: state.users.find((user) => user.id === state.currentUserId)?.displayName,
    activeProjectKeys: activeProjects.map((project) => project.key).sort(),
    importedIssues: importedIssues.length,
    projectCounts,
    archivedReplacedProjects: state.projects.filter((project) => REPLACED_PROJECT_KEYS.has(project.key) && project.archivedAt).length,
    inactiveReplacedUsers: state.users.filter((user) => REPLACED_USER_IDS.has(user.id) && user.status === "INACTIVE").length,
    supersededJiraUserInactive:
      state.users.find((user) => user.id === SUPERSEDED_JIRA_USER_ID)?.status === "INACTIVE",
  };
  const activeKeysMatch = result.activeProjectKeys.length === expectedKeys.size
    && result.activeProjectKeys.every((key) => expectedKeys.has(key));
  const countsMatch = manifest.projects.every((project) => projectCounts[project.key] === project.issueCount);
  if (
    !activeKeysMatch ||
    !countsMatch ||
    result.importedIssues !== manifest.snapshot.issueCount ||
    result.currentUserId !== CURRENT_PROFILE_USER_ID ||
    result.currentUserDisplayName !== CURRENT_PROFILE_JIRA_USER ||
    result.archivedReplacedProjects !== REPLACED_PROJECT_KEYS.size ||
    result.inactiveReplacedUsers !== REPLACED_USER_IDS.size ||
    (state.users.some((user) => user.id === SUPERSEDED_JIRA_USER_ID) && !result.supersededJiraUserInactive)
  ) {
    throw new Error(`Post-import verification failed: ${JSON.stringify(result)}.`);
  }
  return result;
}

function printUsage() {
  process.stdout.write([
    "Internal Jira workspace demo importer",
    "",
    "Dry-run:",
    "  node scripts/demo/import-jira-workspace.mjs --base-url http://server:8081",
    "",
    "Apply:",
    `  node scripts/demo/import-jira-workspace.mjs --base-url http://server:8081 --apply --confirm ${APPLY_CONFIRMATION}`,
    "",
    "The importer is deterministic and idempotent. It imports all manifest projects, then archives",
    "the old generated demo projects and deactivates their generated user profiles.",
  ].join("\n") + "\n");
}

export async function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  if (args.help) return printUsage();
  if (!args.baseUrl) throw new Error("--base-url is required.");
  if (args.apply && args.confirm !== APPLY_CONFIRMATION) {
    throw new Error(`Applying requires --confirm ${APPLY_CONFIRMATION}.`);
  }
  const root = apiRoot(args.baseUrl);
  const [manifest, snapshot] = await Promise.all([
    loadJson(args.manifestPath),
    requestJson(`${root}/state`),
  ]);
  const plan = buildImportPlan(snapshot, manifest);
  process.stdout.write(`${JSON.stringify({
    mode: args.apply ? "apply" : "dry-run",
    revision: snapshot.revision,
    projects: manifest.snapshot.projectCount,
    issues: manifest.snapshot.issueCount,
    users: manifest.snapshot.userCount,
    bootstrapCommands: plan.bootstrapCommands,
    jiraCommands: plan.jiraCommands,
    cleanupCommands: plan.cleanupCommands,
    totalCommands: plan.totalCommands,
    batches: plan.batches.map((batch) => batch.length),
  })}\n`);
  if (!args.apply || plan.totalCommands === 0) return;
  await executePlan(root, snapshot, plan);
  const finalSnapshot = await requestJson(`${root}/state`);
  process.stdout.write(`${JSON.stringify({ applied: true, ...verifyImportedState(finalSnapshot, manifest, plan) })}\n`);
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : null;
if (invokedPath === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    process.stderr.write(`Jira workspace demo import failed: ${error.message}\n`);
    process.exitCode = 1;
  });
}
