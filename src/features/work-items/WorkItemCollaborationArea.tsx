import { useId, useState } from "react";
import CheckSquare2 from "lucide-react/dist/esm/icons/check-square-2.mjs";
import Paperclip from "lucide-react/dist/esm/icons/paperclip.mjs";
import ShieldCheck from "lucide-react/dist/esm/icons/shield-check.mjs";

import type { EntityId } from "../../domain/types";
import {
  WorkItemApprovalPanel,
  type WorkItemApprovalPanelProps,
} from "./WorkItemApprovalPanel";
import {
  WorkItemAttachmentsSection,
  type WorkItemAttachmentsSectionProps,
} from "./WorkItemAttachmentsSection";
import {
  WorkItemChecklistsSection,
  type WorkItemChecklistsSectionProps,
} from "./WorkItemChecklistsSection";
import "./release-0.14.css";

export type CollaborationTab = "CHECKLISTS" | "ATTACHMENTS" | "APPROVAL";

export interface WorkItemCollaborationAreaProps {
  approval: WorkItemApprovalPanelProps;
  attachments: WorkItemAttachmentsSectionProps;
  checklists: WorkItemChecklistsSectionProps;
  initialTab?: CollaborationTab;
  workItemId: EntityId;
}

const TAB_COPY: Record<
  CollaborationTab,
  { icon: typeof CheckSquare2; label: string }
> = {
  CHECKLISTS: { icon: CheckSquare2, label: "Чек-листы" },
  ATTACHMENTS: { icon: Paperclip, label: "Вложения" },
  APPROVAL: { icon: ShieldCheck, label: "Согласование" },
};

const COLLABORATION_TABS: readonly CollaborationTab[] = [
  "CHECKLISTS",
  "ATTACHMENTS",
  "APPROVAL",
];

export function WorkItemCollaborationArea({
  approval,
  attachments,
  checklists,
  initialTab = "CHECKLISTS",
  workItemId,
}: WorkItemCollaborationAreaProps) {
  const [activeTab, setActiveTab] = useState<CollaborationTab>(initialTab);
  const tabsId = useId();
  const counts: Record<CollaborationTab, number> = {
    APPROVAL: approval.requests.length,
    ATTACHMENTS: attachments.attachments.length,
    CHECKLISTS: checklists.checklists.length,
  };

  return (
    <section
      className="work-item-collaboration"
      aria-label="Совместная работа по задаче"
      data-work-item-id={workItemId}
    >
      <div className="work-item-collaboration__tabs" role="tablist">
        {COLLABORATION_TABS.map((tab) => {
          const copy = TAB_COPY[tab];
          const Icon = copy.icon;
          const selected = activeTab === tab;
          return (
            <button
              key={tab}
              id={`${tabsId}-${tab}-tab`}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={`${tabsId}-${tab}-panel`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setActiveTab(tab)}
              onKeyDown={(event) => {
                if (
                  event.key !== "ArrowLeft" &&
                  event.key !== "ArrowRight" &&
                  event.key !== "Home" &&
                  event.key !== "End"
                ) {
                  return;
                }
                event.preventDefault();
                const currentIndex = COLLABORATION_TABS.indexOf(tab);
                const direction = event.key === "ArrowRight" ? 1 : -1;
                const nextTab =
                  event.key === "Home"
                    ? COLLABORATION_TABS[0]
                    : event.key === "End"
                      ? COLLABORATION_TABS[COLLABORATION_TABS.length - 1]
                      : COLLABORATION_TABS[
                          (currentIndex + direction + COLLABORATION_TABS.length) %
                            COLLABORATION_TABS.length
                        ];
                if (!nextTab) return;
                setActiveTab(nextTab);
                document.getElementById(`${tabsId}-${nextTab}-tab`)?.focus();
              }}
            >
              <Icon size={15} aria-hidden="true" />
              {copy.label}
              {counts[tab] > 0 ? <span>{counts[tab]}</span> : null}
            </button>
          );
        })}
      </div>

      {COLLABORATION_TABS.map((tab) => (
        <div
          key={tab}
          id={`${tabsId}-${tab}-panel`}
          role="tabpanel"
          aria-labelledby={`${tabsId}-${tab}-tab`}
          hidden={activeTab !== tab}
          tabIndex={0}
        >
          {activeTab === tab ? (
            tab === "CHECKLISTS" ? (
              <WorkItemChecklistsSection {...checklists} />
            ) : tab === "ATTACHMENTS" ? (
              <WorkItemAttachmentsSection {...attachments} />
            ) : (
              <WorkItemApprovalPanel {...approval} />
            )
          ) : null}
        </div>
      ))}
    </section>
  );
}
