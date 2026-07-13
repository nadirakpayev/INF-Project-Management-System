import { cleanup, fireEvent, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { createSeedState } from "../../data/seed";
import {
  buildProjectTimelineModel,
  buildTeamWorkloadModel,
} from "./release-view-model";
import { ProjectTimeline } from "./ProjectTimeline";
import { ReleaseDashboard } from "./ReleaseDashboard";
import { TeamWorkload } from "./TeamWorkload";

const now = new Date("2026-07-13T09:00:00.000Z");
const today = "2026-07-13";
const state = createSeedState(now);
const currentUser = state.users.find((user) => user.id === state.currentUserId)!;
const timelineProject = state.projects.find((project) =>
  buildProjectTimelineModel(state, project, currentUser.id, today).rows.some((row) =>
    row.items.some((item) => item.leftPercent !== undefined),
  ),
)!;
const riskProject = state.projects.find(
  (project) =>
    buildTeamWorkloadModel(state, project, currentUser.id, today).riskQueue.length > 0,
)!;

afterEach(cleanup);

describe("release page links", () => {
  it("uses real project, attention and activity links on the dashboard", () => {
    const onOpenProject = vi.fn();
    const onOpenWorkItem = vi.fn();
    const view = render(
      <ReleaseDashboard
        currentUser={currentUser}
        state={state}
        today={today}
        onOpenProject={onOpenProject}
        onOpenWorkItem={onOpenWorkItem}
      />,
    );

    const projectLink = view.container.querySelector<HTMLAnchorElement>(
      "a.release-project-row",
    );
    expect(projectLink).not.toBeNull();
    expect(projectLink).toHaveAttribute("href", expect.stringMatching(/^\/projects\/.+\/board$/));
    fireEvent.click(projectLink!);
    expect(onOpenProject).toHaveBeenCalledOnce();

    expect(
      view.container.querySelector(".release-attention__list > a[href]"),
    ).not.toBeNull();
    expect(
      view.container.querySelector(".release-activity__list a[href^='/browse/']"),
    ).not.toBeNull();
  });

  it("keeps dashboard navigation disabled when callbacks are unavailable", () => {
    const view = render(
      <ReleaseDashboard currentUser={currentUser} state={state} today={today} />,
    );

    expect(view.container.querySelector("a.release-project-row")).toBeNull();
    expect(view.container.querySelector("button.release-project-row")).toBeDisabled();
    expect(view.container.querySelector(".release-attention__list > button")).toBeDisabled();
    expect(view.container.querySelector(".release-activity__list button")).toBeDisabled();
  });

  it("uses work item links in timeline and risk queue while preserving normal-click callbacks", () => {
    const onOpenTimelineItem = vi.fn();
    const timeline = render(
      <ProjectTimeline
        currentUser={currentUser}
        project={timelineProject}
        state={state}
        today={today}
        onOpenWorkItem={onOpenTimelineItem}
      />,
    );
    const timelineLink = timeline.container.querySelector<HTMLAnchorElement>(
      "a.release-timeline-item",
    );
    expect(timelineLink).toHaveAttribute("href", expect.stringMatching(/^\/browse\/.+-\d+$/));
    fireEvent.click(timelineLink!);
    expect(onOpenTimelineItem).toHaveBeenCalledOnce();
    timeline.unmount();

    const onOpenRiskItem = vi.fn();
    const workload = render(
      <TeamWorkload
        currentUser={currentUser}
        project={riskProject}
        state={state}
        today={today}
        onOpenWorkItem={onOpenRiskItem}
      />,
    );
    const riskLink = workload.container.querySelector<HTMLAnchorElement>(
      ".release-workload__risk-list > a",
    );
    expect(riskLink).toHaveAttribute("href", expect.stringMatching(/^\/browse\/.+-\d+$/));
    fireEvent.click(riskLink!);
    expect(onOpenRiskItem).toHaveBeenCalledOnce();
  });

  it("keeps timeline and risk items as disabled controls without open handlers", () => {
    const timeline = render(
      <ProjectTimeline
        currentUser={currentUser}
        project={timelineProject}
        state={state}
        today={today}
      />,
    );
    expect(timeline.container.querySelector("a.release-timeline-item")).toBeNull();
    expect(timeline.container.querySelector("button.release-timeline-item")).toBeDisabled();
    timeline.unmount();

    const workload = render(
      <TeamWorkload
        currentUser={currentUser}
        project={riskProject}
        state={state}
        today={today}
      />,
    );
    expect(workload.container.querySelector(".release-workload__risk-list > a")).toBeNull();
    expect(
      workload.container.querySelector(".release-workload__risk-list > button"),
    ).toBeDisabled();
  });
});
