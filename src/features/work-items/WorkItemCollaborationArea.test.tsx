import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createSeedState } from "../../data/seed";
import type {
  WorkItemApprovalRequest,
  WorkItemAttachment,
  WorkItemChecklist,
  WorkItemChecklistItem,
} from "../../domain/types";
import { WorkItemApprovalPanel } from "./WorkItemApprovalPanel";
import { WorkItemCollaborationArea } from "./WorkItemCollaborationArea";

const NOW = "2026-07-14T09:00:00.000Z";

afterEach(cleanup);

function fixture() {
  const state = createSeedState(new Date(NOW));
  const workItem = state.workItems[0]!;
  const currentUser = state.users.find((user) => user.id === state.currentUserId)!;
  const otherUsers = state.users.filter(
    (user) => user.status === "ACTIVE" && user.id !== currentUser.id,
  );
  const checklist: WorkItemChecklist = {
    id: "checklist-ui",
    workItemId: workItem.id,
    title: "Перед релизом",
    createdAt: NOW,
    updatedAt: NOW,
  };
  const items: WorkItemChecklistItem[] = [
    {
      id: "item-a",
      checklistId: checklist.id,
      text: "Проверить сценарии",
      position: 1,
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: "item-b",
      checklistId: checklist.id,
      text: "Обновить заметки",
      position: 2,
      createdAt: NOW,
      updatedAt: NOW,
    },
  ];
  const attachment: WorkItemAttachment = {
    id: "attachment-ui",
    workItemId: workItem.id,
    uploaderId: currentUser.id,
    fileName: "release-notes.pdf",
    contentType: "application/pdf",
    sizeBytes: 1_536,
    sha256: "a".repeat(64),
    storageKey: "ab/cd/file",
    createdAt: NOW,
    updatedAt: NOW,
  };
  const approval: WorkItemApprovalRequest = {
    id: "approval-ui",
    workItemId: workItem.id,
    requesterId: otherUsers[0]!.id,
    approverIds: [currentUser.id],
    status: "PENDING",
    createdAt: NOW,
    updatedAt: NOW,
  };
  const handlers = {
    onCancel: vi.fn(),
    onCreateApproval: vi.fn(),
    onCreateChecklist: vi.fn(),
    onCreateItem: vi.fn(),
    onDeleteAttachment: vi.fn(),
    onDeleteChecklist: vi.fn(),
    onDeleteItem: vi.fn(),
    onDownload: vi.fn(),
    onReorderItems: vi.fn(),
    onRespond: vi.fn(),
    onUpdateChecklist: vi.fn(),
    onUpdateItem: vi.fn(),
    onUpload: vi.fn(),
  };

  return {
    approval,
    attachment,
    checklist,
    currentUser,
    handlers,
    items,
    otherUsers,
    state,
    workItem,
  };
}

function renderArea() {
  const data = fixture();
  const { handlers } = data;
  const view = render(
    <WorkItemCollaborationArea
      workItemId={data.workItem.id}
      checklists={{
        canEdit: true,
        checklists: [data.checklist],
        currentUserId: data.currentUser.id,
        items: data.items,
        users: data.state.users,
        onCreateChecklist: handlers.onCreateChecklist,
        onCreateItem: handlers.onCreateItem,
        onDeleteChecklist: handlers.onDeleteChecklist,
        onDeleteItem: handlers.onDeleteItem,
        onReorderItems: handlers.onReorderItems,
        onUpdateChecklist: handlers.onUpdateChecklist,
        onUpdateItem: handlers.onUpdateItem,
      }}
      attachments={{
        attachments: [data.attachment],
        canManage: true,
        users: data.state.users,
        onDelete: handlers.onDeleteAttachment,
        onDownload: handlers.onDownload,
        onUpload: handlers.onUpload,
      }}
      approval={{
        canCancel: true,
        canRequest: true,
        currentUserId: data.currentUser.id,
        requests: [data.approval],
        responses: [],
        users: data.state.users,
        onCancel: handlers.onCancel,
        onCreate: handlers.onCreateApproval,
        onRespond: handlers.onRespond,
      }}
    />,
  );
  return { ...data, view };
}

describe("WorkItemCollaborationArea", () => {
  it("переключает доступные вкладки и вызывает операции вложения", async () => {
    const user = userEvent.setup();
    const { handlers } = renderArea();

    expect(screen.getByRole("tabpanel")).toHaveTextContent("Перед релизом");
    await user.click(screen.getByRole("tab", { name: /Вложения/ }));
    expect(screen.getByText("release-notes.pdf")).toBeInTheDocument();
    expect(screen.getByText(/1,5 КБ/)).toBeInTheDocument();
    await user.click(
      screen.getByRole("button", { name: "Скачать release-notes.pdf" }),
    );
    expect(handlers.onDownload).toHaveBeenCalledWith("attachment-ui");

    const file = new File(["notes"], "notes.txt", { type: "text/plain" });
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    await user.upload(input, file);
    expect(handlers.onUpload).toHaveBeenCalledWith([file]);
  });

  it("переключает вкладки клавишами Home и End", async () => {
    const user = userEvent.setup();
    renderArea();

    const checklistsTab = screen.getByRole("tab", { name: /Чек-листы/ });
    checklistsTab.focus();
    await user.keyboard("{End}");

    const approvalTab = screen.getByRole("tab", { name: /Согласование/ });
    expect(approvalTab).toHaveAttribute("aria-selected", "true");
    expect(approvalTab).toHaveFocus();

    await user.keyboard("{Home}");
    expect(checklistsTab).toHaveAttribute("aria-selected", "true");
    expect(checklistsTab).toHaveFocus();
  });

  it("отмечает пункт и поддерживает клавиатурную сортировку", async () => {
    const user = userEvent.setup();
    const { handlers } = renderArea();

    await user.click(
      screen.getByRole("checkbox", {
        name: "Отметить пункт «Проверить сценарии» выполненным",
      }),
    );
    expect(handlers.onUpdateItem).toHaveBeenCalledWith("item-a", {
      completed: true,
    });

    const handle = screen.getByRole("button", {
      name: "Изменить порядок: Проверить сценарии",
    });
    handle.focus();
    await user.keyboard("{Space}{ArrowDown}{Space}");
    expect(handlers.onReorderItems).toHaveBeenCalledWith("checklist-ui", [
      "item-b",
      "item-a",
    ]);

    handlers.onReorderItems.mockClear();
    handle.focus();
    await user.keyboard("{Enter}{End}{Enter}");
    expect(handlers.onReorderItems).toHaveBeenCalledWith("checklist-ui", [
      "item-b",
      "item-a",
    ]);
  });

  it("запрашивает подтверждение перед каскадным удалением чек-листа", async () => {
    const user = userEvent.setup();
    const { handlers } = renderArea();

    await user.click(
      screen.getByRole("button", {
        name: "Удалить чек-лист «Перед релизом»",
      }),
    );

    expect(handlers.onDeleteChecklist).not.toHaveBeenCalled();
    const dialog = screen.getByRole("dialog", {
      name: "Удалить чек-лист «Перед релизом»?",
    });
    expect(dialog).toHaveTextContent(
      "Вместе с чек-листом будут удалены все его пункты (2).",
    );

    await user.click(
      within(dialog).getByRole("button", { name: "Удалить чек-лист" }),
    );
    expect(handlers.onDeleteChecklist).toHaveBeenCalledWith("checklist-ui");
  });

  it("даёт согласующему принять запрос с комментарием", async () => {
    const user = userEvent.setup();
    const { handlers } = renderArea();
    await user.click(screen.getByRole("tab", { name: /Согласование/ }));
    await user.click(screen.getByRole("button", { name: "Согласовать" }));

    const dialog = screen.getByRole("dialog", { name: "Согласовать задачу" });
    await user.type(within(dialog).getByLabelText("Комментарий"), "Можно выпускать");
    await user.click(within(dialog).getByRole("button", { name: "Согласовать" }));
    expect(handlers.onRespond).toHaveBeenCalledWith("approval-ui", {
      decision: "APPROVED",
      comment: "Можно выпускать",
    });
  });

  it("создаёт запрос для выбранных согласующих и не предлагает автора", async () => {
    const user = userEvent.setup();
    const { currentUser, otherUsers, state } = fixture();
    const onCreate = vi.fn();
    render(
      <WorkItemApprovalPanel
        canCancel
        canRequest
        currentUserId={currentUser.id}
        requests={[]}
        responses={[]}
        users={state.users}
        onCancel={vi.fn()}
        onCreate={onCreate}
        onRespond={vi.fn()}
      />,
    );

    await user.click(
      screen.getByRole("button", { name: "Запросить согласование" }),
    );
    const dialog = screen.getByRole("dialog", { name: "Запросить согласование" });
    expect(
      within(dialog).queryByRole("checkbox", {
        name: new RegExp(currentUser.displayName),
      }),
    ).not.toBeInTheDocument();
    await user.click(
      within(dialog).getByRole("checkbox", { name: new RegExp(otherUsers[0]!.displayName) }),
    );
    await user.click(
      within(dialog).getByRole("button", { name: "Отправить запрос" }),
    );
    expect(onCreate).toHaveBeenCalledWith({ approverIds: [otherUsers[0]!.id] });
  });
});
