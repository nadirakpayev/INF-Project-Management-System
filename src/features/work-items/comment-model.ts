import type { Comment, CommentMention, User } from "../../domain/types";

export interface CommentDraftValue {
  body: string;
  mentions: CommentMention[];
  selectionStart: number;
  selectionEnd: number;
}

export interface CommentThread {
  root: Comment;
  replies: Comment[];
}

function shiftMentionsForReplacement(
  mentions: readonly CommentMention[],
  start: number,
  end: number,
  replacementLength: number,
): CommentMention[] {
  const delta = replacementLength - (end - start);
  return mentions.flatMap((mention) => {
    if (mention.end <= start) return [mention];
    if (mention.start >= end) {
      return [
        {
          ...mention,
          start: mention.start + delta,
          end: mention.end + delta,
        },
      ];
    }
    return [];
  });
}

export function reconcileCommentMentions(
  previousBody: string,
  nextBody: string,
  mentions: readonly CommentMention[],
): CommentMention[] {
  let prefixLength = 0;
  const maximumPrefix = Math.min(previousBody.length, nextBody.length);
  while (
    prefixLength < maximumPrefix &&
    previousBody[prefixLength] === nextBody[prefixLength]
  ) {
    prefixLength += 1;
  }

  let suffixLength = 0;
  while (
    suffixLength < previousBody.length - prefixLength &&
    suffixLength < nextBody.length - prefixLength &&
    previousBody[previousBody.length - suffixLength - 1] ===
      nextBody[nextBody.length - suffixLength - 1]
  ) {
    suffixLength += 1;
  }

  return shiftMentionsForReplacement(
    mentions,
    prefixLength,
    previousBody.length - suffixLength,
    nextBody.length - prefixLength - suffixLength,
  );
}

export function insertCommentMention(
  body: string,
  mentions: readonly CommentMention[],
  user: Pick<User, "displayName" | "id">,
  selectionStart: number,
  selectionEnd: number,
): CommentDraftValue {
  const safeStart = Math.max(0, Math.min(selectionStart, body.length));
  const safeEnd = Math.max(safeStart, Math.min(selectionEnd, body.length));
  const beforeCaret = body.slice(0, safeStart);
  const typedMention = /(^|\s)@[^\s@]*$/u.exec(beforeCaret);
  const replacementStart = typedMention
    ? safeStart - typedMention[0].length + typedMention[1].length
    : safeStart;
  const token = `@${user.displayName}`;
  const needsLeadingSpace =
    replacementStart > 0 && !/\s/u.test(body[replacementStart - 1] ?? "");
  const needsTrailingSpace =
    safeEnd >= body.length || !/\s|[.,!?;:)]/u.test(body[safeEnd] ?? "");
  const replacement = `${needsLeadingSpace ? " " : ""}${token}${
    needsTrailingSpace ? " " : ""
  }`;
  const tokenStart = replacementStart + (needsLeadingSpace ? 1 : 0);
  const tokenEnd = tokenStart + token.length;
  const nextBody = `${body.slice(0, replacementStart)}${replacement}${body.slice(
    safeEnd,
  )}`;
  const nextMentions = [
    ...shiftMentionsForReplacement(
      mentions,
      replacementStart,
      safeEnd,
      replacement.length,
    ),
    { userId: user.id, start: tokenStart, end: tokenEnd },
  ].toSorted((left, right) => left.start - right.start || left.end - right.end);

  return {
    body: nextBody,
    mentions: nextMentions,
    selectionStart: tokenEnd + (needsTrailingSpace ? 1 : 0),
    selectionEnd: tokenEnd + (needsTrailingSpace ? 1 : 0),
  };
}

export function normalizeCommentDraft(
  body: string,
  mentions: readonly CommentMention[],
): { body: string; mentions?: CommentMention[] } {
  const leadingWhitespace = body.length - body.trimStart().length;
  const trimmedEnd = body.trimEnd().length;
  const normalizedBody = body.trim();
  const normalizedMentions = mentions
    .filter(
      (mention) =>
        mention.start >= leadingWhitespace && mention.end <= trimmedEnd,
    )
    .map((mention) => ({
      ...mention,
      start: mention.start - leadingWhitespace,
      end: mention.end - leadingWhitespace,
    }));
  return {
    body: normalizedBody,
    ...(normalizedMentions.length > 0 ? { mentions: normalizedMentions } : {}),
  };
}

export function removeTrackedCommentMention(
  body: string,
  mentions: readonly CommentMention[],
  trackedMention: CommentMention | undefined,
): { body: string; mentions: CommentMention[] } {
  if (
    !trackedMention ||
    !mentions.some(
      (mention) =>
        mention.userId === trackedMention.userId &&
        mention.start === trackedMention.start &&
        mention.end === trackedMention.end,
    ) ||
    !body.slice(trackedMention.start, trackedMention.end).startsWith("@")
  ) {
    return { body, mentions: [...mentions] };
  }

  let start = trackedMention.start;
  let end = trackedMention.end;
  if (body[end] === " ") {
    end += 1;
  } else if (start > 0 && body[start - 1] === " ") {
    start -= 1;
  }
  const nextBody = `${body.slice(0, start)}${body.slice(end)}`;
  return {
    body: nextBody,
    mentions: reconcileCommentMentions(body, nextBody, mentions),
  };
}

export function getCommentReplyRoot(
  comment: Comment,
  comments: readonly Comment[],
): Comment {
  if (!comment.parentCommentId) return comment;
  return (
    comments.find((candidate) => candidate.id === comment.parentCommentId) ??
    comment
  );
}

export function buildCommentThreads(
  comments: readonly Comment[],
): CommentThread[] {
  const roots = comments
    .filter((comment) => !comment.parentCommentId)
    .toSorted((left, right) => right.createdAt.localeCompare(left.createdAt));
  const rootIds = new Set(roots.map((comment) => comment.id));
  const orphaned = comments
    .filter(
      (comment) =>
        comment.parentCommentId && !rootIds.has(comment.parentCommentId),
    )
    .toSorted((left, right) => right.createdAt.localeCompare(left.createdAt));

  return [...roots, ...orphaned].map((root) => ({
    root,
    replies: comments
      .filter((comment) => comment.parentCommentId === root.id)
      .toSorted((left, right) => left.createdAt.localeCompare(right.createdAt)),
  }));
}
