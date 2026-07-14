import { cleanup, render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createSeedState } from "../../data/seed";
import { ProjectHeader } from "./ProjectHeader";

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  Reflect.deleteProperty(Element.prototype, "scrollIntoView");
});

describe("ProjectHeader", () => {
  it("показывает активную вкладку deep link и восстанавливает позицию страницы", async () => {
    const state = createSeedState(new Date("2026-07-14T09:00:00.000Z"));
    const project = state.projects[0]!;
    Object.defineProperty(window, "scrollX", {
      configurable: true,
      value: 12,
      writable: true,
    });
    Object.defineProperty(window, "scrollY", {
      configurable: true,
      value: 44,
      writable: true,
    });
    const scrollIntoView = vi.fn(() => {
        window.scrollX = 48;
        window.scrollY = 180;
      });
    Object.defineProperty(Element.prototype, "scrollIntoView", {
      configurable: true,
      value: scrollIntoView,
      writable: true,
    });
    const scrollTo = vi.spyOn(window, "scrollTo").mockImplementation(() => {
      window.scrollX = 12;
      window.scrollY = 44;
    });

    const view = render(
      <ProjectHeader
        canCreate
        project={project}
        search=""
        tab="DECISIONS"
        onCreate={vi.fn()}
        onOpenSidebar={vi.fn()}
        onSearchChange={vi.fn()}
        onTabChange={vi.fn()}
      />,
    );

    const activeTab = view.getByRole("link", { name: "Решения" });
    expect(activeTab).toHaveAttribute("aria-current", "page");
    await waitFor(() =>
      expect(scrollIntoView).toHaveBeenCalledWith({
        behavior: "auto",
        block: "nearest",
        inline: "nearest",
      }),
    );
    expect(scrollTo).toHaveBeenCalledWith({
      behavior: "auto",
      left: 12,
      top: 44,
    });
    expect(window.scrollX).toBe(12);
    expect(window.scrollY).toBe(44);
  });
});
