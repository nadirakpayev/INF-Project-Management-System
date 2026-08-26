import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { buildImportPlan, stageForIssue, validateManifest } from "./import-bank-project.mjs";

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));

async function fixtures() {
  const [context, issueSnapshot] = await Promise.all([
    readFile(
      path.resolve(TEST_DIR, "../../demo-data/bank-project/project-context-2026-08-26.json"),
      "utf8",
    ).then(JSON.parse),
    readFile(
      path.resolve(TEST_DIR, "../../demo-data/bank-project/kptl-issues-2026-08-26.json"),
      "utf8",
    ).then(JSON.parse),
  ]);
  return { context, issueSnapshot };
}

function emptyState() {
  return {
    currentUserId: "user-admin",
    workspaces: [{ id: "workspace-inf-pmo", name: "INF" }],
    users: [
      {
        id: "user-admin",
        displayName: "Admin",
        email: "admin@demo.local",
        status: "ACTIVE",
      },
    ],
    workspaceMembers: [
      {
        id: "workspace-member-admin",
        workspaceId: "workspace-inf-pmo",
        userId: "user-admin",
        role: "ADMIN",
      },
    ],
    teams: [{ id: "team-digital", workspaceId: "workspace-inf-pmo", name: "Delivery" }],
    teamMembers: [],
    projects: [],
    stages: [],
    projectDecisions: [],
    workItems: [],
    workItemChecklists: [],
    workItemChecklistItems: [],
    workItemTypes: [
      { id: "type-epic" },
      { id: "type-task" },
      { id: "type-bug" },
      { id: "type-subtask" },
    ],
    workflowStatuses: [
      { id: "status-todo" },
      { id: "status-in-progress" },
      { id: "status-review" },
      { id: "status-done" },
    ],
  };
}

describe("Bank Project demo import", () => {
  it("validates the complete sanitized Jira snapshot", async () => {
    const { context, issueSnapshot } = await fixtures();
    const result = validateManifest(context, issueSnapshot);

    expect(result.issues).toHaveLength(270);
    expect(new Set(result.issues.map((issue) => issue.key)).size).toBe(270);
    expect(result.issues.filter((issue) => issue.parentKey)).not.toHaveLength(0);
  });

  it("builds dependency-safe batches within the API limit", async () => {
    const { context, issueSnapshot } = await fixtures();
    const plan = buildImportPlan({ revision: 44, state: emptyState() }, context, issueSnapshot);

    expect(plan.bootstrapCommands).toBe(38);
    expect(plan.jiraCommands).toBe(270);
    expect(plan.totalCommands).toBe(308);
    expect(plan.batches.map((batch) => batch.length)).toEqual([38, 50, 50, 50, 50, 50, 20]);
    expect(plan.batches.every((batch) => batch.length <= 50)).toBe(true);

    const jiraCommands = plan.batches.slice(1).flat();
    const position = new Map(jiraCommands.map((command, index) => [command.input.id, index]));
    for (const command of jiraCommands) {
      if (command.input.parentId) {
        expect(position.get(command.input.parentId)).toBeLessThan(position.get(command.input.id));
        expect(command.input.directStageId).toBeUndefined();
      }
    }
  });

  it("maps the major Jira epics to intuitive project stages", async () => {
    const { issueSnapshot } = await fixtures();
    const byKey = new Map(issueSnapshot.issues.map((issue) => [issue.key, issue]));

    expect(stageForIssue(byKey.get("KPTL-5"), byKey)).toBe("stage-bank-foundation");
    expect(stageForIssue(byKey.get("KPTL-117"), byKey)).toBe("stage-bank-stage2");
    expect(stageForIssue(byKey.get("KPTL-246"), byKey)).toBe("stage-bank-stage3");
    expect(stageForIssue(byKey.get("KPTL-266"), byKey)).toBe("stage-bank-prod");
  });

  it("becomes a no-op after all deterministic entities exist", async () => {
    const { context, issueSnapshot } = await fixtures();
    const initial = emptyState();
    const firstPlan = buildImportPlan({ revision: 44, state: initial }, context, issueSnapshot);
    const commands = firstPlan.batches.flat();
    const state = structuredClone(initial);

    for (const command of commands) {
      if (command.type === "ADD_WORKSPACE_USER") {
        state.users.push({
          id: command.input.id,
          email: command.input.email,
          displayName: command.input.displayName,
          status: "ACTIVE",
        });
        state.workspaceMembers.push({
          id: command.input.workspaceMemberId,
          workspaceId: command.input.workspaceId,
          userId: command.input.id,
          role: command.input.role,
        });
      } else if (command.type === "CREATE_PROJECT") {
        state.projects.push({ ...command.input });
      } else if (command.type === "CREATE_STAGE") {
        state.stages.push({ ...command.input });
      } else if (command.type === "CREATE_PROJECT_DECISION") {
        state.projectDecisions.push({ ...command.input });
      } else if (command.type === "CREATE_WORK_ITEM") {
        state.workItems.push({ ...command.input });
      } else if (command.type === "CREATE_WORK_ITEM_CHECKLIST") {
        state.workItemChecklists.push({ ...command.input });
      } else if (command.type === "CREATE_WORK_ITEM_CHECKLIST_ITEM") {
        state.workItemChecklistItems.push({ ...command.input });
      }
    }

    const secondPlan = buildImportPlan({ revision: 51, state }, context, issueSnapshot);
    expect(secondPlan.totalCommands).toBe(0);
    expect(secondPlan.batches).toEqual([]);
  });
});
