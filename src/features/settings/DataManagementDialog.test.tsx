import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createSeedState } from "../../data/seed";
import { DataManagementDialog } from "./DataManagementDialog";

afterEach(() => {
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
});
