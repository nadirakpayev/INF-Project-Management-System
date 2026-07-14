import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createSeedState } from "../../data/seed";
import { DataManagementDialog } from "./DataManagementDialog";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("DataManagementDialog", () => {
  it("запускает скачивание полной JSON-копии", async () => {
    const state = createSeedState(new Date("2026-07-11T09:00:00.000Z"));
    const onExportData = vi.fn(() => "{\"version\":1}");
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, "click")
      .mockImplementation(() => undefined);
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:inf-project-backup");
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined);

    render(
      <DataManagementDialog
        state={state}
        onDismiss={vi.fn()}
        onDismissRecovery={vi.fn()}
        onExportData={onExportData}
        onImportData={vi.fn(() => true)}
        onImported={vi.fn()}
        onPreviewImport={vi.fn()}
      />,
    );

    expect(screen.getByText(/schema v1–v4/)).toBeInTheDocument();

    await userEvent.click(
      screen.getByRole("button", { name: "Скачать JSON-копию" }),
    );

    expect(onExportData).toHaveBeenCalledOnce();
    expect(URL.createObjectURL).toHaveBeenCalledOnce();
    expect(click).toHaveBeenCalledOnce();
  });

  it("показывает recovery и оставляет исходный payload доступным", () => {
    const state = createSeedState(new Date("2026-07-11T09:00:00.000Z"));
    render(
      <DataManagementDialog
        state={state}
        recovery={{
          backupKey: "backup-corrupt",
          rawData: "{broken",
          reason: "Неверный JSON",
        }}
        onDismiss={vi.fn()}
        onDismissRecovery={vi.fn()}
        onExportData={vi.fn(() => "{}")}
        onImportData={vi.fn(() => true)}
        onImported={vi.fn()}
        onPreviewImport={vi.fn()}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Неверный JSON");
    expect(
      screen.getByRole("button", { name: "Скачать исходную копию" }),
    ).toBeInTheDocument();
  });

  it("блокирует неполный JSON export/import при наличии бинарных вложений", () => {
    const state = createSeedState(new Date("2026-07-11T09:00:00.000Z"));
    state.workItemAttachments.push({
      id: "attachment-1",
      contentType: "text/plain",
      createdAt: "2026-07-11T09:00:00.000Z",
      fileName: "brief.txt",
      sha256: "a".repeat(64),
      sizeBytes: 5,
      storageKey: "attachment-1",
      updatedAt: "2026-07-11T09:00:00.000Z",
      uploaderId: state.currentUserId,
      workItemId: state.workItems[0]!.id,
    });
    const onExportData = vi.fn(() => "{}");

    render(
      <DataManagementDialog
        state={state}
        onDismiss={vi.fn()}
        onDismissRecovery={vi.fn()}
        onExportData={onExportData}
        onImportData={vi.fn(() => true)}
        onImported={vi.fn()}
        onPreviewImport={vi.fn()}
      />,
    );

    expect(
      screen.getByRole("button", { name: "Скачать JSON-копию" }),
    ).toBeDisabled();
    expect(screen.getByLabelText("Выбрать JSON-файл")).toBeDisabled();
    expect(
      screen.getByText(/JSON-копия недоступна, пока в задачах есть вложения/),
    ).toBeInTheDocument();
    expect(onExportData).not.toHaveBeenCalled();
  });
});
