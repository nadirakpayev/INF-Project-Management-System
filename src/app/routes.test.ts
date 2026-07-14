import { describe, expect, it } from "vitest";

import {
  parseAppRoute,
  projectRoutePath,
  sectionRoutePath,
  shouldHandleClientNavigation,
  workItemRoutePath,
} from "./routes";

describe("app routes", () => {
  it("parses sections, project tabs and Jira-like work item routes", () => {
    expect(parseAppRoute("/resources")).toEqual({ section: "RESOURCES" });
    expect(parseAppRoute("/financials")).toEqual({ section: "FINANCIALS" });
    expect(parseAppRoute("/inbox")).toEqual({ section: "INBOX" });
    expect(parseAppRoute("/projects/PM/timeline")).toEqual({
      section: "PROJECT",
      projectKey: "PM",
      projectTab: "TIMELINE",
    });
    expect(parseAppRoute("/projects/PM/decisions")).toEqual({
      section: "PROJECT",
      projectKey: "PM",
      projectTab: "DECISIONS",
    });
    expect(parseAppRoute("/browse/PM-7", "?view=dialog")).toEqual({
      section: "PROJECT",
      taskViewMode: "DIALOG",
      workItemKey: "PM-7",
    });
  });

  it("serializes encoded stable links", () => {
    expect(sectionRoutePath("INBOX")).toBe("/inbox");
    expect(projectRoutePath("INF PM", "WORKLOAD")).toBe(
      "/projects/INF%20PM/resources",
    );
    expect(projectRoutePath("INF PM", "DECISIONS")).toBe(
      "/projects/INF%20PM/decisions",
    );
    expect(projectRoutePath("INF PM", "BUDGET")).toBe(
      "/projects/INF%20PM/budget",
    );
    expect(sectionRoutePath("FINANCIALS")).toBe("/financials");
    expect(workItemRoutePath("PM-7", "PANEL")).toBe(
      "/browse/PM-7?view=panel",
    );
  });

  it("preserves list query parameters for addressable views", () => {
    expect(parseAppRoute("/tasks", "?viewId=view-1&q=encoded")).toEqual({
      section: "ALL_TASKS",
      search: "?viewId=view-1&q=encoded",
    });
    expect(parseAppRoute("/projects/PM/list", "q=encoded")).toEqual({
      section: "PROJECT",
      projectKey: "PM",
      projectTab: "LIST",
      search: "?q=encoded",
    });
  });

  it("intercepts only an unmodified primary click", () => {
    const click = {
      altKey: false,
      button: 0,
      ctrlKey: false,
      defaultPrevented: false,
      metaKey: false,
      shiftKey: false,
    };
    expect(shouldHandleClientNavigation(click)).toBe(true);
    expect(shouldHandleClientNavigation({ ...click, ctrlKey: true })).toBe(false);
    expect(shouldHandleClientNavigation({ ...click, button: 1 })).toBe(false);
  });
});
