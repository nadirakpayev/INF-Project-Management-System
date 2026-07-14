import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createSeedState } from "../../data/seed";
import type { ProjectDecision, WorkItemApprovalRequest } from "../../domain/types";
import { ProjectDecisionsView } from "./ProjectDecisionsView";

const NOW = "2026-07-14T09:00:00.000Z";

afterEach(cleanup);

function fixture() {
  const state = createSeedState(new Date(NOW));
  const project = state.projects.find((candidate) => !candidate.archivedAt)!;
  const item = state.workItems.find(
    (candidate) => candidate.projectId === project.id && !candidate.archivedAt,
  )!;
  const currentUser = state.users.find((user) => user.id === state.currentUserId)!;
  const approval: WorkItemApprovalRequest = {
    id: "approval-decision-ui",
    workItemId: item.id,
    requesterId: currentUser.id,
    approverIds: [state.users.find((user) => user.id !== currentUser.id)!.id],
    status: "APPROVED",
    resolvedAt: NOW,
    createdAt: NOW,
    updatedAt: NOW,
  };
  const activeDecision: ProjectDecision = {
    id: "decision-active",
    projectId: project.id,
    title: "Выпустить мобильную версию первым этапом",
    description: "Это быстрее даст обратную связь полевой команде.",
    status: "ACTIVE",
    decidedById: currentUser.id,
    decidedAt: NOW,
    linkedWorkItemId: item.id,
    approvalRequestId: approval.id,
    createdAt: NOW,
    updatedAt: NOW,
  };
  const oldDecision: ProjectDecision = {
    ...activeDecision,
    id: "decision-old",
    title: "Выпустить всё одновременно",
    description: undefined,
    status: "SUPERSEDED",
    linkedWorkItemId: undefined,
    approvalRequestId: undefined,
    decidedAt: "2026-07-10T09:00:00.000Z",
    createdAt: "2026-07-10T09:00:00.000Z",
    updatedAt: NOW,
  };
  activeDecision.supersedesDecisionId = oldDecision.id;

  return { activeDecision, approval, item, oldDecision, project, state };
}

function renderView() {
  const data = fixture();
  const onCreate = vi.fn();
  const onOpenWorkItem = vi.fn();
  const onSupersede = vi.fn();
  const view = render(
    <ProjectDecisionsView
      approvalRequests={[data.approval]}
      canManage
      decisions={[data.activeDecision, data.oldDecision]}
      project={data.project}
      users={data.state.users}
      workItems={data.state.workItems}
      onCreate={onCreate}
      onOpenWorkItem={onOpenWorkItem}
      onSupersede={onSupersede}
    />,
  );
  return { ...data, onCreate, onOpenWorkItem, onSupersede, view };
}

describe("ProjectDecisionsView", () => {
  it("показывает актуальный журнал, историю и настоящую ссылку на задачу", async () => {
    const user = userEvent.setup();
    const { activeDecision, item, onOpenWorkItem, project } = renderView();

    expect(
      screen.getByRole("heading", { name: activeDecision.title }),
    ).toBeInTheDocument();
    const taskLink = screen.getByRole("link", {
      name: new RegExp(`${project.key}-${item.sequence}`),
    });
    expect(taskLink).toHaveAttribute(
      "href",
      expect.stringContaining(`${project.key}-${item.sequence}`),
    );
    await user.click(taskLink);
    expect(onOpenWorkItem).toHaveBeenCalledWith(item.id);

    await user.click(
      screen.getByText("История заменённых решений", { exact: false }),
    );
    expect(
      screen.getByRole("heading", { name: "Выпустить всё одновременно" }),
    ).toBeInTheDocument();
  });

  it("создаёт решение через содержательный диалог", async () => {
    const user = userEvent.setup();
    const { onCreate } = renderView();
    await user.click(
      screen.getByRole("button", { name: "Зафиксировать решение" }),
    );
    const dialog = screen.getByRole("dialog", { name: "Зафиксировать решение" });
    await user.type(
      within(dialog).getByRole("textbox", { name: /Решение/ }),
      "Открыть пилот для двух команд",
    );
    await user.type(
      within(dialog).getByRole("textbox", { name: "Контекст и обоснование" }),
      "Так мы проверим процесс на реальной нагрузке.",
    );
    await user.click(within(dialog).getByRole("button", { name: "Зафиксировать" }));

    expect(onCreate).toHaveBeenCalledWith({
      title: "Открыть пилот для двух команд",
      description: "Так мы проверим процесс на реальной нагрузке.",
      linkedWorkItemId: undefined,
      approvalRequestId: undefined,
    });
  });

  it("заменяет решение отдельной записью", async () => {
    const user = userEvent.setup();
    const { activeDecision, onSupersede } = renderView();
    await user.click(screen.getByRole("button", { name: "Заменить решение" }));
    const dialog = screen.getByRole("dialog", { name: "Заменить решение" });
    const title = within(dialog).getByRole("textbox", { name: /Решение/ });
    await user.clear(title);
    await user.type(title, "Расширить пилот после первой недели");
    await user.click(within(dialog).getByRole("button", { name: "Заменить решение" }));

    expect(onSupersede).toHaveBeenCalledWith(activeDecision.id, {
      title: "Расширить пилот после первой недели",
      description: activeDecision.description,
      linkedWorkItemId: activeDecision.linkedWorkItemId,
      approvalRequestId: activeDecision.approvalRequestId,
    });
  });
});
