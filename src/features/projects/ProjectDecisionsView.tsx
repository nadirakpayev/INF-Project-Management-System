import { useState } from "react";
import type { MouseEvent } from "react";
import Archive from "lucide-react/dist/esm/icons/archive.mjs";
import CheckCircle2 from "lucide-react/dist/esm/icons/check-circle-2.mjs";
import FileCheck2 from "lucide-react/dist/esm/icons/file-check-2.mjs";
import GitCommitHorizontal from "lucide-react/dist/esm/icons/git-commit-horizontal.mjs";
import History from "lucide-react/dist/esm/icons/history.mjs";
import ListTodo from "lucide-react/dist/esm/icons/list-todo.mjs";
import Plus from "lucide-react/dist/esm/icons/plus.mjs";
import RefreshCw from "lucide-react/dist/esm/icons/refresh-cw.mjs";

import {
  shouldHandleClientNavigation,
  workItemRoutePath,
} from "../../app/routes";
import { Avatar } from "../../components/ui/Avatar";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import type {
  EntityId,
  Project,
  ProjectDecision,
  User,
  WorkItem,
  WorkItemApprovalRequest,
} from "../../domain/types";
import {
  formatDecisionDate,
  getSupersedingDecision,
  groupProjectDecisions,
} from "./project-decision-model";
import {
  ProjectDecisionDialog,
  type ProjectDecisionInput,
} from "./ProjectDecisionDialog";
import "./project-decisions.css";

export interface ProjectDecisionsViewProps {
  approvalRequests: readonly WorkItemApprovalRequest[];
  canManage: boolean;
  decisions: readonly ProjectDecision[];
  onCreate: (input: ProjectDecisionInput) => void | Promise<unknown>;
  onOpenWorkItem: (workItemId: EntityId) => void;
  onSupersede: (
    decisionId: EntityId,
    input: ProjectDecisionInput,
  ) => void | Promise<unknown>;
  project: Project;
  users: readonly User[];
  workItems: readonly WorkItem[];
}

interface DecisionCardProps {
  approvalRequests: readonly WorkItemApprovalRequest[];
  canManage: boolean;
  decision: ProjectDecision;
  decisions: readonly ProjectDecision[];
  onOpenWorkItem: (workItemId: EntityId) => void;
  onSupersede: (decision: ProjectDecision) => void;
  project: Project;
  usersById: ReadonlyMap<EntityId, User>;
  workItems: readonly WorkItem[];
}

function DecisionCard({
  approvalRequests,
  canManage,
  decision,
  decisions,
  onOpenWorkItem,
  onSupersede,
  project,
  usersById,
  workItems,
}: DecisionCardProps) {
  const author = usersById.get(decision.decidedById);
  const linkedItem = workItems.find((item) => item.id === decision.linkedWorkItemId);
  const linkedApproval = approvalRequests.find(
    (request) => request.id === decision.approvalRequestId,
  );
  const superseding = getSupersedingDecision(decisions, decision.id);

  function handleTaskClick(event: MouseEvent<HTMLAnchorElement>) {
    if (!linkedItem || !shouldHandleClientNavigation(event)) return;
    event.preventDefault();
    onOpenWorkItem(linkedItem.id);
  }

  return (
    <article className="decision-card" data-status={decision.status}>
      <div className="decision-card__rail" aria-hidden="true">
        <GitCommitHorizontal size={18} />
      </div>
      <div className="decision-card__content">
        <header>
          <div>
            <Badge
              tone={decision.status === "ACTIVE" ? "success" : "neutral"}
              withDot
            >
              {decision.status === "ACTIVE" ? "Актуально" : "Заменено"}
            </Badge>
            <time dateTime={decision.decidedAt}>
              {formatDecisionDate(decision.decidedAt)}
            </time>
          </div>
          {canManage && decision.status === "ACTIVE" ? (
            <Button size="sm" variant="secondary" onClick={() => onSupersede(decision)}>
              <RefreshCw size={14} />
              Заменить решение
            </Button>
          ) : null}
        </header>
        <h2>{decision.title}</h2>
        {decision.description ? (
          <p className="decision-card__description">{decision.description}</p>
        ) : (
          <p className="decision-card__description is-empty">
            Контекст решения не указан.
          </p>
        )}
        <div className="decision-card__links">
          {linkedItem ? (
            <a
              href={workItemRoutePath(`${project.key}-${linkedItem.sequence}`)}
              onClick={handleTaskClick}
            >
              <ListTodo size={14} aria-hidden="true" />
              {project.key}-{linkedItem.sequence} · {linkedItem.title}
            </a>
          ) : null}
          {linkedApproval ? (
            <span>
              <FileCheck2 size={14} aria-hidden="true" />
              {linkedApproval.status === "APPROVED"
                ? "Связано с согласованным запросом"
                : "Связано с отклонённым запросом"}
            </span>
          ) : null}
          {superseding ? (
            <span>
              <History size={14} aria-hidden="true" />
              Заменено решением «{superseding.title}»
            </span>
          ) : null}
        </div>
        <footer>
          {author ? <Avatar name={author.displayName} size="sm" /> : null}
          <span>Решение зафиксировал {author?.displayName ?? "неизвестный пользователь"}</span>
        </footer>
      </div>
    </article>
  );
}

export function ProjectDecisionsView({
  approvalRequests,
  canManage,
  decisions,
  onCreate,
  onOpenWorkItem,
  onSupersede,
  project,
  users,
  workItems,
}: ProjectDecisionsViewProps) {
  const [createOpen, setCreateOpen] = useState(false);
  const [supersedingDecision, setSupersedingDecision] =
    useState<ProjectDecision>();
  const groups = groupProjectDecisions(decisions, project.id);
  const usersById = new Map(users.map((user) => [user.id, user]));
  const projectApprovals = approvalRequests.filter((request) =>
    workItems.some(
      (item) => item.id === request.workItemId && item.projectId === project.id,
    ),
  );
  const hasDecisions = groups.active.length + groups.superseded.length > 0;

  return (
    <div className="project-decisions">
      <header className="project-decisions__header">
        <div>
          <span className="project-decisions__eyebrow">
            <CheckCircle2 size={15} aria-hidden="true" />
            Контекст проекта
          </span>
          <h1>Журнал решений</h1>
          <p>
            Единое место для принятых решений, обоснований и связей с задачами.
          </p>
        </div>
        <Button
          variant="primary"
          disabled={!canManage}
          onClick={() => setCreateOpen(true)}
        >
          <Plus size={16} />
          Зафиксировать решение
        </Button>
      </header>

      {hasDecisions ? (
        <div className="project-decisions__groups">
          <section aria-labelledby="active-decisions-title">
            <header className="project-decisions__group-heading">
              <div>
                <h2 id="active-decisions-title">Актуальные решения</h2>
                <p>{groups.active.length} записей</p>
              </div>
            </header>
            <div className="decision-timeline">
              {groups.active.map((decision) => (
                <DecisionCard
                  key={decision.id}
                  approvalRequests={projectApprovals}
                  canManage={canManage}
                  decision={decision}
                  decisions={decisions}
                  onOpenWorkItem={onOpenWorkItem}
                  onSupersede={setSupersedingDecision}
                  project={project}
                  usersById={usersById}
                  workItems={workItems}
                />
              ))}
            </div>
          </section>

          {groups.superseded.length > 0 ? (
            <details className="project-decisions__archive">
              <summary>
                <Archive size={15} aria-hidden="true" />
                История заменённых решений
                <Badge>{groups.superseded.length}</Badge>
              </summary>
              <div className="decision-timeline">
                {groups.superseded.map((decision) => (
                  <DecisionCard
                    key={decision.id}
                    approvalRequests={projectApprovals}
                    canManage={false}
                    decision={decision}
                    decisions={decisions}
                    onOpenWorkItem={onOpenWorkItem}
                    onSupersede={setSupersedingDecision}
                    project={project}
                    usersById={usersById}
                    workItems={workItems}
                  />
                ))}
              </div>
            </details>
          ) : null}
        </div>
      ) : (
        <div className="project-decisions__empty" role="status">
          <span aria-hidden="true">
            <GitCommitHorizontal size={24} />
          </span>
          <h2>Решений пока нет</h2>
          <p>
            Зафиксируйте первое решение, чтобы команда знала не только что делать,
            но и почему.
          </p>
          {canManage ? (
            <Button variant="primary" onClick={() => setCreateOpen(true)}>
              Зафиксировать решение
            </Button>
          ) : null}
        </div>
      )}

      <ProjectDecisionDialog
        approvalRequests={projectApprovals}
        open={createOpen}
        project={project}
        users={users}
        workItems={workItems}
        onDismiss={() => setCreateOpen(false)}
        onSubmit={onCreate}
      />
      {supersedingDecision ? (
        <ProjectDecisionDialog
          approvalRequests={projectApprovals}
          initialDecision={supersedingDecision}
          open
          project={project}
          users={users}
          workItems={workItems}
          onDismiss={() => setSupersedingDecision(undefined)}
          onSubmit={(input) => onSupersede(supersedingDecision.id, input)}
        />
      ) : null}
    </div>
  );
}
