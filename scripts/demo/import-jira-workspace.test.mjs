import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createSeedState } from "../../src/data/seed";
import { buildImportPlan, validateManifest } from "./import-jira-workspace.mjs";

const TEST_DIR = path.dirname(fileURLToPath(import.meta.url));

async function fixture() {
  return readFile(
    path.resolve(TEST_DIR, "../../demo-data/jira-workspace/jira-workspace-2026-08-26.json"),
    "utf8",
  ).then(JSON.parse);
}

function simulatePlan(initial, plan) {
  const state = structuredClone(initial);
  for (const command of plan.batches.flat()) {
    switch (command.type) {
      case "ADD_WORKSPACE_USER":
        state.users.push({
          id: command.input.id,
          displayName: command.input.displayName,
          email: command.input.email,
          status: "ACTIVE",
          avatarColor: command.input.avatarColor,
        });
        state.workspaceMembers.push({
          id: command.input.workspaceMemberId,
          workspaceId: command.input.workspaceId,
          userId: command.input.id,
          role: command.input.role,
        });
        break;
      case "UPDATE_USER": {
        const user = state.users.find((item) => item.id === command.userId);
        Object.assign(user, command.input);
        for (const key of ["jobTitle", "avatarColor", "capacityMinutesPerDay"]) {
          if (command.input[key] === null) delete user[key];
        }
        break;
      }
      case "SET_USER_STATUS":
        state.users.find((item) => item.id === command.userId).status = command.status;
        break;
      case "SET_USER_ROLE":
        state.workspaceMembers.find(
          (item) => item.workspaceId === command.workspaceId && item.userId === command.userId,
        ).role = command.role;
        break;
      case "SET_CURRENT_USER":
        state.currentUserId = command.userId;
        break;
      case "CREATE_PROJECT":
        state.projects.push({ ...command.input });
        break;
      case "UPDATE_PROJECT":
        Object.assign(state.projects.find((item) => item.id === command.projectId), command.input);
        break;
      case "ARCHIVE_PROJECT": {
        const project = state.projects.find((item) => item.id === command.projectId);
        project.status = "ARCHIVED";
        project.archivedAt = "2026-08-26T00:00:00.000Z";
        break;
      }
      case "CREATE_STAGE":
        state.stages.push({ ...command.input });
        break;
      case "UPDATE_STAGE":
        Object.assign(state.stages.find((item) => item.id === command.stageId), command.input);
        break;
      case "CREATE_WORK_ITEM":
        state.workItems.push({ ...command.input });
        break;
      default:
        throw new Error(`Unexpected command ${command.type}.`);
    }
  }
  return state;
}

describe("internal Jira workspace demo import", () => {
  it("contains the complete non-SD Jira snapshot and privacy-safe users", async () => {
    const manifest = await fixture();
    const result = validateManifest(manifest);

    expect(result.projects).toHaveLength(10);
    expect(result.issues).toHaveLength(1157);
    expect(result.users).toHaveLength(11);
    expect(result.projects.map((project) => project.key)).not.toContain("SD");
    expect(result.projects.find((project) => project.key === "KFT")?.issueCount).toBe(0);
    expect(result.issues.filter((issue) => issue.parentKey).length).toBe(957);
    expect(result.users.every((user) => user.email.endsWith("@demo.local"))).toBe(true);
  });

  it("does not persist raw e-mail addresses, URLs, IP addresses, or Atlassian account IDs", async () => {
    const manifest = await fixture();
    const content = manifest.issues.map((issue) => `${issue.summary}\n${issue.description ?? ""}`).join("\n");

    expect(content).not.toMatch(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/iu);
    expect(content).not.toMatch(/https?:\/\//iu);
    expect(content).not.toMatch(/\b(?:\d{1,3}\.){3}\d{1,3}\b/u);
    expect(JSON.stringify(manifest)).not.toMatch(/accountId|account_id/u);
  });

  it("builds dependency-safe batches within the commands API limit", async () => {
    const manifest = await fixture();
    const plan = buildImportPlan({ revision: 59, state: createSeedState() }, manifest);

    expect(plan.jiraCommands).toBe(1157);
    expect(plan.batches.every((batch) => batch.length <= 50)).toBe(true);
    const commands = plan.batches.flat();
    const position = new Map(
      commands
        .filter((command) => command.type === "CREATE_WORK_ITEM")
        .map((command, index) => [command.input.id, index]),
    );
    for (const command of commands.filter((item) => item.type === "CREATE_WORK_ITEM")) {
      if (command.input.parentId) {
        expect(position.get(command.input.parentId)).toBeLessThan(position.get(command.input.id));
        expect(command.input.directStageId).toBeUndefined();
      }
    }
    expect(commands.at(-1).type).toBe("SET_USER_STATUS");
  });

  it("preserves Jira type, status, reporter, assignee, and hierarchy mappings", async () => {
    const manifest = await fixture();
    const plan = buildImportPlan({ revision: 59, state: createSeedState() }, manifest);
    const commands = plan.batches.flat();
    const byId = new Map(
      commands.filter((command) => command.type === "CREATE_WORK_ITEM").map((command) => [command.input.id, command]),
    );
    const kptlSubtask = manifest.issues.find(
      (issue) => issue.projectKey === "KPTL" && issue.type === "Sub-task" && issue.assignee,
    );
    const command = byId.get(`work-item-jira-${kptlSubtask.key.toLowerCase()}`);

    expect(command.input.typeId).toBe("type-subtask");
    expect(command.input.parentId).toBe(`work-item-jira-${kptlSubtask.parentKey.toLowerCase()}`);
    expect(command.input.assigneeId).toBeTruthy();
    expect(command.input.reporterId).toBeTruthy();
    expect(command.input.description).toContain(`Источник: внутренняя Jira, ${kptlSubtask.key}`);
  });

  it("becomes a no-op after every deterministic entity and cleanup action exists", async () => {
    const manifest = await fixture();
    const initial = createSeedState();
    const first = buildImportPlan({ revision: 59, state: initial }, manifest);
    const imported = simulatePlan(initial, first);
    const second = buildImportPlan({ revision: 100, state: imported }, manifest);

    expect(second.totalCommands).toBe(0);
    expect(second.batches).toEqual([]);
    expect(imported.currentUserId).toBe("user-alina");
    expect(imported.users.find((user) => user.id === "user-alina")?.displayName).toBe(
      "Gleb Sologubov",
    );
    expect(imported.projects.filter((project) => !project.archivedAt)).toHaveLength(10);
    expect(imported.users.filter((user) => user.status === "ACTIVE")).toHaveLength(11);
  });

  it("converges when a partial run already created the superseded Jira profile", async () => {
    const manifest = await fixture();
    const initial = createSeedState();
    initial.users.push({
      id: "user-jira-gleb-sologubov",
      displayName: "Gleb Sologubov",
      email: "gleb.sologubov@demo.local",
      status: "ACTIVE",
      createdAt: "2026-08-26T00:00:00.000Z",
      updatedAt: "2026-08-26T00:00:00.000Z",
    });
    initial.workspaceMembers.push({
      id: "workspace-member-user-jira-gleb-sologubov",
      workspaceId: "workspace-inf-pmo",
      userId: "user-jira-gleb-sologubov",
      role: "MEMBER",
      createdAt: "2026-08-26T00:00:00.000Z",
      updatedAt: "2026-08-26T00:00:00.000Z",
    });
    const first = buildImportPlan({ revision: 84, state: initial }, manifest);
    const imported = simulatePlan(initial, first);
    const second = buildImportPlan({ revision: 100, state: imported }, manifest);

    expect(first.batches.flat().map((command) => command.type)).toContain("UPDATE_USER");
    expect(imported.users.find((user) => user.id === "user-jira-gleb-sologubov")?.status).toBe(
      "INACTIVE",
    );
    expect(second.totalCommands).toBe(0);
  });
});
