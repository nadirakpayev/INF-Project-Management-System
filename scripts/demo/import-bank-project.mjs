#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_CONTEXT_PATH = path.resolve(
  SCRIPT_DIR,
  "../../demo-data/bank-project/project-context-2026-08-26.json",
);
const DEFAULT_ISSUES_PATH = path.resolve(
  SCRIPT_DIR,
  "../../demo-data/bank-project/kptl-issues-2026-08-26.json",
);

const PROJECT_ID = "project-bank-kptl-demo";
const PROJECT_KEY = "BANK";
const MAX_COMMANDS_PER_REQUEST = 50;

const TYPE_IDS = {
  Epic: "type-epic",
  Task: "type-task",
  "Business Task": "type-task",
  Bug: "type-bug",
  "Sub-task": "type-subtask",
};

const STATUS_IDS = {
  Backlog: "status-todo",
  "To Do": "status-todo",
  "In Progress": "status-in-progress",
  "Internal Review": "status-review",
  Done: "status-done",
  Closed: "status-done",
  Cancelled: "status-done",
};

const PRIORITIES = {
  Highest: "URGENT",
  High: "HIGH",
  Medium: "MEDIUM",
  Low: "LOW",
  Lowest: "LOW",
};

const FOUNDATION_EPICS = new Set([
  "KPTL-1",
  "KPTL-5",
  "KPTL-13",
  "KPTL-20",
  "KPTL-23",
  "KPTL-26",
  "KPTL-27",
  "KPTL-28",
  "KPTL-29",
]);
const STAGE_THREE_EPICS = new Set(["KPTL-234", "KPTL-246", "KPTL-255", "KPTL-258"]);
const PROD_EPICS = new Set(["KPTL-266"]);

function requireArray(value, name) {
  if (!Array.isArray(value)) {
    throw new Error(`${name} must be an array.`);
  }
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

export function validateManifest(context, issueSnapshot) {
  if (context?.project?.id !== PROJECT_ID || context?.project?.key !== PROJECT_KEY) {
    throw new Error(`Demo context must target ${PROJECT_KEY}/${PROJECT_ID}.`);
  }
  const people = requireArray(context.people, "context.people");
  const stages = requireArray(context.stages, "context.stages");
  const decisions = requireArray(context.decisions, "context.decisions");
  const contextWorkItems = requireArray(context.contextWorkItems, "context.contextWorkItems");
  const issues = requireArray(issueSnapshot.issues, "issueSnapshot.issues");
  assertUnique(people, (item) => item.userId, "context.people");
  assertUnique(stages, (item) => item.id, "context.stages");
  assertUnique(decisions, (item) => item.id, "context.decisions");
  assertUnique(contextWorkItems, (item) => item.id, "context.contextWorkItems");
  assertUnique(issues, (item) => item.key, "issueSnapshot.issues");
  if (issues.length !== issueSnapshot.snapshot.issueCount) {
    throw new Error("Jira snapshot issue count does not match its metadata.");
  }
  const byKey = new Map(issues.map((item) => [item.key, item]));
  for (const issue of issues) {
    if (!TYPE_IDS[issue.type]) {
      throw new Error(`Unsupported Jira type ${issue.type} on ${issue.key}.`);
    }
    if (!STATUS_IDS[issue.status]) {
      throw new Error(`Unsupported Jira status ${issue.status} on ${issue.key}.`);
    }
    if (issue.parentKey && !byKey.has(issue.parentKey)) {
      throw new Error(`Missing parent ${issue.parentKey} for ${issue.key}.`);
    }
  }
  return { people, stages, decisions, contextWorkItems, issues };
}

function getRootIssue(issue, issuesByKey) {
  let current = issue;
  const visited = new Set();
  while (current.parentKey) {
    if (visited.has(current.key)) {
      throw new Error(`Jira hierarchy cycle detected at ${current.key}.`);
    }
    visited.add(current.key);
    current = issuesByKey.get(current.parentKey);
    if (!current) {
      throw new Error(`Missing parent ${issue.parentKey} for ${issue.key}.`);
    }
  }
  return current;
}

export function stageForIssue(issue, issuesByKey) {
  const root = getRootIssue(issue, issuesByKey);
  if (PROD_EPICS.has(root.key)) return "stage-bank-prod";
  if (STAGE_THREE_EPICS.has(root.key)) return "stage-bank-stage3";
  if (FOUNDATION_EPICS.has(root.key)) return "stage-bank-foundation";
  return "stage-bank-stage2";
}

function issueDepth(issue, issuesByKey) {
  let depth = 0;
  let current = issue;
  const visited = new Set();
  while (current.parentKey) {
    if (visited.has(current.key)) {
      throw new Error(`Jira hierarchy cycle detected at ${current.key}.`);
    }
    visited.add(current.key);
    current = issuesByKey.get(current.parentKey);
    if (!current) throw new Error(`Missing parent for ${issue.key}.`);
    depth += 1;
  }
  return depth;
}

function normalizeLabel(value) {
  return String(value)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9а-яё_-]+/giu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64);
}

function issueLabels(issue) {
  const labels = [
    "jira",
    "kptl",
    `jira-type-${normalizeLabel(issue.type)}`,
    `jira-status-${normalizeLabel(issue.status)}`,
    ...(issue.labels ?? []).map((item) => `jira-label-${normalizeLabel(item)}`),
    ...(issue.components ?? []).map((item) => `component-${normalizeLabel(item)}`),
  ];
  if (issue.status === "Cancelled") labels.push("cancelled");
  return [...new Set(labels.filter((item) => item && !item.endsWith("-")))].slice(0, 20);
}

function jiraDescription(issue) {
  const metadata = [
    `Источник: https://inforce.atlassian.net/browse/${issue.key}`,
    `Jira type: ${issue.type}`,
    `Jira status: ${issue.status}`,
    issue.assignee ? `Jira assignee: ${issue.assignee}` : "Jira assignee: не назначен",
    issue.created ? `Создано: ${issue.created}` : null,
    issue.updated ? `Обновлено: ${issue.updated}` : null,
    issue.descriptionTruncated ? "Примечание: описание сокращено до безопасного демо-среза." : null,
  ].filter(Boolean);
  return issue.description
    ? `${metadata.join("\n")}\n\nОписание из Jira (санитизировано):\n${issue.description}`
    : metadata.join("\n");
}

function jiraWorkItemId(key) {
  return `work-item-bank-${key.toLowerCase()}`;
}

function findActiveAdmin(state, workspaceId) {
  const activeUserIds = new Set(
    requireArray(state.users, "state.users")
      .filter((user) => user.status === "ACTIVE")
      .map((user) => user.id),
  );
  const admin = requireArray(state.workspaceMembers, "state.workspaceMembers").find(
    (member) =>
      member.workspaceId === workspaceId &&
      member.role === "ADMIN" &&
      activeUserIds.has(member.userId),
  );
  if (!admin) throw new Error("PREPROD workspace has no active ADMIN for the import.");
  return admin.userId;
}

function assertCatalog(state) {
  for (const typeId of new Set(Object.values(TYPE_IDS))) {
    if (!state.workItemTypes?.some((item) => item.id === typeId)) {
      throw new Error(`Required work-item type is missing: ${typeId}.`);
    }
  }
  for (const statusId of new Set(Object.values(STATUS_IDS))) {
    if (!state.workflowStatuses?.some((item) => item.id === statusId)) {
      throw new Error(`Required workflow status is missing: ${statusId}.`);
    }
  }
}

function checkExistingProject(state) {
  const byId = state.projects?.find((project) => project.id === PROJECT_ID);
  const byKey = state.projects?.find(
    (project) => project.workspaceId && project.key === PROJECT_KEY,
  );
  if (byId && byId.key !== PROJECT_KEY) {
    throw new Error(`${PROJECT_ID} already exists with another key.`);
  }
  if (byKey && byKey.id !== PROJECT_ID) {
    throw new Error(`Project key ${PROJECT_KEY} is already used by ${byKey.id}.`);
  }
  return byId ?? byKey;
}

function assertExistingIdsBelongToProject(state, desiredIds) {
  const collections = [
    state.stages ?? [],
    state.workItems ?? [],
    state.projectDecisions ?? [],
  ];
  for (const collection of collections) {
    for (const entity of collection) {
      if (desiredIds.has(entity.id) && entity.projectId !== PROJECT_ID) {
        throw new Error(`Entity ${entity.id} already belongs to another project.`);
      }
    }
  }
}

function makeBootstrapCommands(state, context, actorId, workspaceId, teamId) {
  const commands = [];
  const existingUserIds = new Set((state.users ?? []).map((item) => item.id));
  const existingEmails = new Map(
    (state.users ?? []).map((item) => [String(item.email).toLowerCase(), item.id]),
  );
  for (const person of context.people) {
    const emailOwner = existingEmails.get(person.email.toLowerCase());
    if (emailOwner && emailOwner !== person.userId) {
      throw new Error(`Demo e-mail ${person.email} is already used by ${emailOwner}.`);
    }
    if (!existingUserIds.has(person.userId)) {
      commands.push({
        type: "ADD_WORKSPACE_USER",
        actorId,
        input: {
          id: person.userId,
          workspaceMemberId: `workspace-member-${person.userId}`,
          teamMemberId: `team-member-${person.userId}`,
          workspaceId,
          teamId,
          displayName: person.displayName,
          email: person.email,
          role: person.role,
          jobTitle: person.jobTitle,
          avatarColor: person.avatarColor,
          capacityMinutesPerDay: 480,
        },
      });
    }
  }

  if (!checkExistingProject(state)) {
    commands.push({
      type: "CREATE_PROJECT",
      actorId,
      input: {
        id: context.project.id,
        workspaceId,
        teamId,
        key: context.project.key,
        name: context.project.name,
        ownerId: context.people.find((person) => person.displayName === context.project.owner)?.userId,
        status: context.project.status,
        health: context.project.health,
        summary: context.project.summary,
        description: context.project.description,
        startDate: context.project.startDate,
        targetDate: context.project.targetDate,
        color: context.project.color,
      },
    });
  }

  const existingStageIds = new Set((state.stages ?? []).map((item) => item.id));
  context.stages.forEach((stage, index) => {
    if (!existingStageIds.has(stage.id)) {
      commands.push({
        type: "CREATE_STAGE",
        actorId,
        input: {
          id: stage.id,
          projectId: PROJECT_ID,
          title: stage.title,
          startDate: stage.startDate,
          endDate: stage.endDate,
          description: stage.description,
          sequence: index + 1,
        },
      });
    }
  });

  const existingDecisionIds = new Set((state.projectDecisions ?? []).map((item) => item.id));
  for (const decision of context.decisions) {
    if (!existingDecisionIds.has(decision.id)) {
      commands.push({
        type: "CREATE_PROJECT_DECISION",
        actorId,
        input: {
          id: decision.id,
          projectId: PROJECT_ID,
          title: decision.title,
          description: decision.description,
        },
      });
    }
  }

  const peopleByName = new Map(context.people.map((person) => [person.displayName, person.userId]));
  const existingWorkItemIds = new Set((state.workItems ?? []).map((item) => item.id));
  for (const item of context.contextWorkItems) {
    if (!existingWorkItemIds.has(item.id)) {
      commands.push({
        type: "CREATE_WORK_ITEM",
        actorId,
        input: {
          id: item.id,
          projectId: PROJECT_ID,
          title: item.title,
          typeId: "type-task",
          statusId: STATUS_IDS[item.status] ?? `status-${item.status.toLowerCase().replaceAll("_", "-")}`,
          reporterId: actorId,
          priority: item.priority,
          planningBucket: item.status === "TODO" ? "BACKLOG" : "ACTIVE",
          description: item.description,
          assigneeId: peopleByName.get(item.assignee),
          dueDate: item.dueDate,
          labels: ["bank-project", "context", item.title.includes("Риск") ? "risk" : "gate"],
          directStageId: item.stageId,
        },
      });
    }
  }

  const checklist = context.prodChecklist;
  const existingChecklistIds = new Set((state.workItemChecklists ?? []).map((item) => item.id));
  if (!existingChecklistIds.has(checklist.id)) {
    commands.push({
      type: "CREATE_WORK_ITEM_CHECKLIST",
      actorId,
      input: { id: checklist.id, workItemId: checklist.workItemId, title: checklist.title },
    });
  }
  const existingChecklistItemIds = new Set(
    (state.workItemChecklistItems ?? []).map((item) => item.id),
  );
  for (const item of checklist.items) {
    if (!existingChecklistItemIds.has(item.id)) {
      commands.push({
        type: "CREATE_WORK_ITEM_CHECKLIST_ITEM",
        actorId,
        input: { id: item.id, checklistId: checklist.id, text: item.text },
      });
    }
  }
  return commands;
}

function makeJiraCommands(state, context, issues, actorId) {
  const issuesByKey = new Map(issues.map((issue) => [issue.key, issue]));
  const peopleByName = new Map(context.people.map((person) => [person.displayName, person.userId]));
  const existingWorkItemIds = new Set((state.workItems ?? []).map((item) => item.id));
  const sorted = [...issues].sort((left, right) => {
    const depthDifference = issueDepth(left, issuesByKey) - issueDepth(right, issuesByKey);
    if (depthDifference !== 0) return depthDifference;
    return Number(left.key.split("-")[1]) - Number(right.key.split("-")[1]);
  });
  return sorted
    .filter((issue) => !existingWorkItemIds.has(jiraWorkItemId(issue.key)))
    .map((issue) => ({
      type: "CREATE_WORK_ITEM",
      actorId,
      input: {
        id: jiraWorkItemId(issue.key),
        projectId: PROJECT_ID,
        title: `[${issue.key}] ${issue.summary}`,
        typeId: TYPE_IDS[issue.type],
        statusId: STATUS_IDS[issue.status],
        reporterId: actorId,
        priority: PRIORITIES[issue.priority] ?? "NO_PRIORITY",
        planningBucket: issue.status === "Backlog" ? "BACKLOG" : "ACTIVE",
        description: jiraDescription(issue),
        ...(peopleByName.has(issue.assignee)
          ? { assigneeId: peopleByName.get(issue.assignee) }
          : {}),
        ...(issue.dueDate ? { dueDate: issue.dueDate } : {}),
        labels: issueLabels(issue),
        ...(issue.parentKey
          ? { parentId: jiraWorkItemId(issue.parentKey) }
          : { directStageId: stageForIssue(issue, issuesByKey) }),
      },
    }));
}

export function buildImportPlan(snapshot, context, issueSnapshot) {
  const state = snapshot?.state ?? snapshot;
  if (!state || typeof state !== "object") throw new Error("Invalid state snapshot.");
  const { issues } = validateManifest(context, issueSnapshot);
  assertCatalog(state);
  const workspace = state.workspaces?.find((item) => item.id === "workspace-inf-pmo") ?? state.workspaces?.[0];
  if (!workspace) throw new Error("No workspace found in PREPROD state.");
  const team =
    state.teams?.find((item) => item.id === "team-digital" && item.workspaceId === workspace.id) ??
    state.teams?.find((item) => item.workspaceId === workspace.id);
  if (!team) throw new Error("No team found in the target workspace.");
  const actorId = findActiveAdmin(state, workspace.id);

  const desiredIds = new Set([
    ...context.stages.map((item) => item.id),
    ...context.decisions.map((item) => item.id),
    ...context.contextWorkItems.map((item) => item.id),
    ...issues.map((item) => jiraWorkItemId(item.key)),
  ]);
  assertExistingIdsBelongToProject(state, desiredIds);
  checkExistingProject(state);

  const bootstrap = makeBootstrapCommands(state, context, actorId, workspace.id, team.id);
  if (bootstrap.length > MAX_COMMANDS_PER_REQUEST) {
    throw new Error(`Bootstrap requires ${bootstrap.length} commands; maximum is ${MAX_COMMANDS_PER_REQUEST}.`);
  }
  const jira = makeJiraCommands(state, context, issues, actorId);
  const batches = [];
  if (bootstrap.length) batches.push(bootstrap);
  for (let index = 0; index < jira.length; index += MAX_COMMANDS_PER_REQUEST) {
    batches.push(jira.slice(index, index + MAX_COMMANDS_PER_REQUEST));
  }
  return {
    actorId,
    workspaceId: workspace.id,
    teamId: team.id,
    projectId: PROJECT_ID,
    projectKey: PROJECT_KEY,
    bootstrapCommands: bootstrap.length,
    jiraCommands: jira.length,
    totalCommands: bootstrap.length + jira.length,
    batches,
  };
}

function parseArgs(argv) {
  const result = { apply: false, confirm: null, baseUrl: null };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--apply") result.apply = true;
    else if (arg === "--confirm") result.confirm = argv[++index];
    else if (arg === "--base-url") result.baseUrl = argv[++index];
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
    const requestId = `bank-demo-20260826-${Date.now()}-${index + 1}`;
    const next = await requestJson(`${root}/commands`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ requestId, expectedRevision: revision, commands }),
    });
    revision = next.revision;
    process.stdout.write(
      `${JSON.stringify({ batch: index + 1, commands: commands.length, revision })}\n`,
    );
  }
  return revision;
}

function printUsage() {
  process.stdout.write(
    [
      "Bank Project demo importer",
      "",
      "Dry-run:",
      "  node scripts/demo/import-bank-project.mjs --base-url http://server:8081",
      "",
      "Apply:",
      "  node scripts/demo/import-bank-project.mjs --base-url http://server:8081 --apply --confirm BANK",
      "",
      "The importer is additive and idempotent: deterministic entities already present are skipped.",
    ].join("\n") + "\n",
  );
}

export async function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  if (args.help) {
    printUsage();
    return;
  }
  if (!args.baseUrl) throw new Error("--base-url is required.");
  if (args.apply && args.confirm !== PROJECT_KEY) {
    throw new Error(`Applying requires --confirm ${PROJECT_KEY}.`);
  }
  const root = apiRoot(args.baseUrl);
  const [context, issueSnapshot, snapshot] = await Promise.all([
    loadJson(DEFAULT_CONTEXT_PATH),
    loadJson(DEFAULT_ISSUES_PATH),
    requestJson(`${root}/state`),
  ]);
  const plan = buildImportPlan(snapshot, context, issueSnapshot);
  process.stdout.write(
    `${JSON.stringify({
      mode: args.apply ? "apply" : "dry-run",
      revision: snapshot.revision,
      projectKey: plan.projectKey,
      bootstrapCommands: plan.bootstrapCommands,
      jiraCommands: plan.jiraCommands,
      totalCommands: plan.totalCommands,
      batches: plan.batches.map((batch) => batch.length),
    })}\n`,
  );
  if (!args.apply || plan.totalCommands === 0) return;
  const revision = await executePlan(root, snapshot, plan);
  const finalSnapshot = await requestJson(`${root}/state`);
  const state = finalSnapshot.state ?? finalSnapshot;
  const project = state.projects.find((item) => item.id === PROJECT_ID);
  const projectWorkItems = state.workItems.filter((item) => item.projectId === PROJECT_ID);
  const result = {
    applied: true,
    revision,
    verifiedRevision: finalSnapshot.revision,
    project: project ? { id: project.id, key: project.key, name: project.name } : null,
    stages: state.stages.filter((item) => item.projectId === PROJECT_ID).length,
    workItems: projectWorkItems.length,
    jiraWorkItems: projectWorkItems.filter((item) => item.id.startsWith("work-item-bank-kptl-")).length,
    decisions: state.projectDecisions.filter((item) => item.projectId === PROJECT_ID).length,
  };
  if (!project || result.jiraWorkItems !== issueSnapshot.issues.length) {
    throw new Error(`Post-import verification failed: ${JSON.stringify(result)}.`);
  }
  process.stdout.write(`${JSON.stringify(result)}\n`);
}

const invokedPath = process.argv[1] ? path.resolve(process.argv[1]) : null;
if (invokedPath === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    process.stderr.write(`Bank demo import failed: ${error.message}\n`);
    process.exitCode = 1;
  });
}
