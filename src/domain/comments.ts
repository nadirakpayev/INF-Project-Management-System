import { DomainError } from "./errors";
import { getProjectOrThrow, getWorkItemOrThrow } from "./selectors";
import type {
  Comment,
  CommentMention,
  DomainState,
  EntityId,
} from "./types";

export const MAX_COMMENT_MENTIONS = 50;

interface NormalizedCommentInput {
  body: string;
  mentions?: CommentMention[];
}

function assertMentionRanges(
  state: DomainState,
  workItemId: EntityId,
  body: string,
  mentions: readonly CommentMention[],
  options: {
    code: "INVALID_INPUT" | "CORRUPTED_STATE";
    requireActiveUser: boolean;
    requireCurrentToken: boolean;
  },
): void {
  if (mentions.length > MAX_COMMENT_MENTIONS) {
    throw new DomainError(
      options.code,
      `В комментарии может быть не более ${MAX_COMMENT_MENTIONS} упоминаний.`,
    );
  }

  const workItem = getWorkItemOrThrow(state, workItemId);
  const project = getProjectOrThrow(state, workItem.projectId);
  let previousEnd = 0;

  for (const [index, mention] of mentions.entries()) {
    if (
      !Number.isSafeInteger(mention.start) ||
      !Number.isSafeInteger(mention.end) ||
      mention.start < 0 ||
      mention.start >= mention.end ||
      mention.end > body.length ||
      (index > 0 && mention.start < previousEnd)
    ) {
      throw new DomainError(
        options.code,
        "Диапазоны упоминаний в комментарии повреждены или пересекаются.",
        { index, workItemId },
      );
    }

    const user = state.users.find((candidate) => candidate.id === mention.userId);
    const isWorkspaceMember = state.workspaceMembers.some(
      (member) =>
        member.workspaceId === project.workspaceId &&
        member.userId === mention.userId,
    );
    if (
      !user ||
      !isWorkspaceMember ||
      (options.requireActiveUser && user.status !== "ACTIVE")
    ) {
      throw new DomainError(
        options.code,
        "Упомянутый пользователь недоступен в рабочей области задачи.",
        { userId: mention.userId, workItemId },
      );
    }

    const token = body.slice(mention.start, mention.end);
    if (
      !token.startsWith("@") ||
      (options.requireCurrentToken && token !== `@${user.displayName}`)
    ) {
      throw new DomainError(
        options.code,
        "Текст упоминания не соответствует выбранному пользователю.",
        { userId: mention.userId, workItemId },
      );
    }
    previousEnd = mention.end;
  }
}

export function normalizeNewComment(
  state: DomainState,
  workItemId: EntityId,
  body: string,
  mentions: readonly CommentMention[] | undefined,
): NormalizedCommentInput {
  const leadingWhitespace = body.length - body.trimStart().length;
  const normalizedBody = body.trim();
  if (!normalizedBody) {
    throw new DomainError("INVALID_INPUT", "Комментарий не может быть пустым.");
  }

  const normalizedMentions = (mentions ?? [])
    .map((mention) => ({
      ...mention,
      start: mention.start - leadingWhitespace,
      end: mention.end - leadingWhitespace,
    }))
    .toSorted((left, right) => left.start - right.start || left.end - right.end);

  assertMentionRanges(state, workItemId, normalizedBody, normalizedMentions, {
    code: "INVALID_INPUT",
    requireActiveUser: true,
    requireCurrentToken: true,
  });

  return {
    body: normalizedBody,
    ...(normalizedMentions.length > 0 ? { mentions: normalizedMentions } : {}),
  };
}

export function assertStoredCommentMentionsValid(
  state: DomainState,
  comment: Comment,
): void {
  assertMentionRanges(
    state,
    comment.workItemId,
    comment.body,
    comment.mentions ?? [],
    {
      code: "CORRUPTED_STATE",
      requireActiveUser: false,
      requireCurrentToken: false,
    },
  );
}
