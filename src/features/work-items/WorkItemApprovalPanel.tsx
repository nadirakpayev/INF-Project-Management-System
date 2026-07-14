import { useId, useState } from "react";
import Check from "lucide-react/dist/esm/icons/check.mjs";
import CircleCheck from "lucide-react/dist/esm/icons/circle-check.mjs";
import CircleX from "lucide-react/dist/esm/icons/circle-x.mjs";
import Clock3 from "lucide-react/dist/esm/icons/clock-3.mjs";
import ShieldCheck from "lucide-react/dist/esm/icons/shield-check.mjs";
import X from "lucide-react/dist/esm/icons/x.mjs";

import { Avatar } from "../../components/ui/Avatar";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import type {
  EntityId,
  User,
  WorkItemApprovalRequest,
  WorkItemApprovalResponse,
} from "../../domain/types";
import {
  getApprovalActorState,
  getCurrentApprovalRequest,
} from "./collaboration-model";
import {
  ApprovalRequestDialog,
  ApprovalResponseDialog,
} from "./WorkItemApprovalDialog";

const APPROVAL_STATUS_COPY: Record<
  WorkItemApprovalRequest["status"],
  { label: string; tone: "neutral" | "success" | "danger" | "warning" }
> = {
  APPROVED: { label: "Согласовано", tone: "success" },
  CANCELED: { label: "Отменено", tone: "neutral" },
  PENDING: { label: "На согласовании", tone: "warning" },
  REJECTED: { label: "Отклонено", tone: "danger" },
};

const APPROVER_STATE_COPY = {
  APPROVED: { icon: CircleCheck, label: "Согласовано", className: "is-approved" },
  CANCELED: { icon: X, label: "Запрос отменён", className: "is-neutral" },
  NOT_REQUIRED: {
    icon: Clock3,
    label: "Ответ не требовался",
    className: "is-neutral",
  },
  REJECTED: { icon: CircleX, label: "Отклонено", className: "is-rejected" },
  WAITING: { icon: Clock3, label: "Ожидает ответа", className: "is-waiting" },
} as const;

export interface CreateApprovalInput {
  approverIds: EntityId[];
}

export interface RespondApprovalInput {
  comment?: string;
  decision: "APPROVED" | "REJECTED";
}

export interface WorkItemApprovalPanelProps {
  canCancel: boolean;
  canRequest: boolean;
  currentUserId: EntityId;
  onCancel: (requestId: EntityId) => void | Promise<unknown>;
  onCreate: (input: CreateApprovalInput) => void | Promise<unknown>;
  onRespond: (
    requestId: EntityId,
    input: RespondApprovalInput,
  ) => void | Promise<unknown>;
  requests: readonly WorkItemApprovalRequest[];
  responses: readonly WorkItemApprovalResponse[];
  users: readonly User[];
}

export function WorkItemApprovalPanel({
  canCancel,
  canRequest,
  currentUserId,
  onCancel,
  onCreate,
  onRespond,
  requests,
  responses,
  users,
}: WorkItemApprovalPanelProps) {
  const titleId = useId();
  const [requestDialogOpen, setRequestDialogOpen] = useState(false);
  const [responseDecision, setResponseDecision] = useState<
    "APPROVED" | "REJECTED"
  >();
  const usersById = new Map(users.map((user) => [user.id, user]));
  const currentRequest = getCurrentApprovalRequest(requests);
  const orderedRequests = requests.toSorted((left, right) =>
    right.createdAt.localeCompare(left.createdAt),
  );
  const canCurrentUserRespond = Boolean(
    currentRequest?.approverIds.includes(currentUserId) &&
      getApprovalActorState(currentRequest, responses, currentUserId) === "WAITING",
  );

  return (
    <section className="collaboration-section" aria-labelledby={titleId}>
      <header className="collaboration-section__header">
        <div className="collaboration-section__heading">
          <span className="collaboration-section__icon" aria-hidden="true">
            <ShieldCheck size={17} />
          </span>
          <div>
            <h3 id={titleId}>Согласование</h3>
            <p>Фиксирует решение всех согласующих</p>
          </div>
        </div>
        {canRequest && !currentRequest ? (
          <Button size="sm" onClick={() => setRequestDialogOpen(true)}>
            Запросить согласование
          </Button>
        ) : null}
      </header>

      {currentRequest && canCurrentUserRespond ? (
        <div className="approval-callout">
          <div>
            <strong>Нужно ваше решение</strong>
            <p>Проверьте задачу и подтвердите или отклоните запрос.</p>
          </div>
          <div>
            <Button
              size="sm"
              variant="primary"
              onClick={() => setResponseDecision("APPROVED")}
            >
              <Check size={14} />
              Согласовать
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setResponseDecision("REJECTED")}
            >
              <X size={14} />
              Отклонить
            </Button>
          </div>
        </div>
      ) : null}

      {orderedRequests.length > 0 ? (
        <div className="approval-history">
          {orderedRequests.map((request, index) => {
            const requester = usersById.get(request.requesterId);
            const status = APPROVAL_STATUS_COPY[request.status];
            return (
              <article className="approval-card" key={request.id}>
                <header>
                  <div>
                    <strong>
                      {index === 0 ? "Текущий запрос" : "Предыдущий запрос"}
                    </strong>
                    <span>
                      {requester?.displayName ?? "Неизвестный пользователь"}
                    </span>
                  </div>
                  <Badge tone={status.tone} withDot>
                    {status.label}
                  </Badge>
                </header>
                <ul className="approval-card__approvers">
                  {request.approverIds.map((approverId) => {
                    const approver = usersById.get(approverId);
                    const actorState = getApprovalActorState(
                      request,
                      responses,
                      approverId,
                    );
                    const stateCopy = APPROVER_STATE_COPY[actorState];
                    const StateIcon = stateCopy.icon;
                    const response = responses.find(
                      (candidate) =>
                        candidate.approvalRequestId === request.id &&
                        candidate.approverId === approverId,
                    );
                    return (
                      <li key={approverId}>
                        {approver ? (
                          <Avatar name={approver.displayName} size="sm" />
                        ) : null}
                        <span>
                          <strong>
                            {approver?.displayName ?? "Неизвестный пользователь"}
                          </strong>
                          {response?.comment ? <small>{response.comment}</small> : null}
                        </span>
                        <span className={stateCopy.className}>
                          <StateIcon size={14} aria-hidden="true" />
                          {stateCopy.label}
                        </span>
                      </li>
                    );
                  })}
                </ul>
                {request.status === "PENDING" &&
                (canCancel || request.requesterId === currentUserId) ? (
                  <Button
                    className="approval-card__cancel"
                    size="sm"
                    variant="ghost"
                    onClick={() => void onCancel(request.id)}
                  >
                    Отменить запрос
                  </Button>
                ) : null}
              </article>
            );
          })}
        </div>
      ) : (
        <div className="collaboration-empty" role="status">
          <ShieldCheck size={20} aria-hidden="true" />
          <div>
            <strong>Согласований пока нет</strong>
            <p>Назначьте участников, когда задаче понадобится формальное решение.</p>
          </div>
        </div>
      )}

      <ApprovalRequestDialog
        currentUserId={currentUserId}
        open={requestDialogOpen}
        users={users}
        onDismiss={() => setRequestDialogOpen(false)}
        onSubmit={(approverIds) => onCreate({ approverIds })}
      />
      {currentRequest && responseDecision ? (
        <ApprovalResponseDialog
          decision={responseDecision}
          open
          onDismiss={() => setResponseDecision(undefined)}
          onSubmit={(comment) =>
            onRespond(currentRequest.id, {
              decision: responseDecision,
              comment,
            })
          }
        />
      ) : null}
    </section>
  );
}
