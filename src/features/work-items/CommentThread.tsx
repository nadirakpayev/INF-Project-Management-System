import Reply from "lucide-react/dist/esm/icons/reply.mjs";
import type { ReactNode } from "react";

import { Avatar } from "../../components/ui/Avatar";
import type { Comment, EntityId, User } from "../../domain/types";
import { buildCommentThreads } from "./comment-model";

const DATE_TIME_FORMATTER = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  month: "short",
});

function CommentBody({ comment, users }: { comment: Comment; users: User[] }) {
  const mentions = (comment.mentions ?? []).toSorted(
    (left, right) => left.start - right.start,
  );
  const content: ReactNode[] = [];
  let cursor = 0;

  for (const mention of mentions) {
    if (
      mention.start < cursor ||
      mention.start < 0 ||
      mention.end > comment.body.length
    ) {
      continue;
    }
    if (mention.start > cursor) {
      content.push(comment.body.slice(cursor, mention.start));
    }
    const user = users.find((candidate) => candidate.id === mention.userId);
    content.push(
      <mark
        className="comment-mention"
        data-user-id={mention.userId}
        key={`${mention.start}:${mention.end}:${mention.userId}`}
        title={user ? `${user.displayName} · ${user.email}` : undefined}
      >
        {comment.body.slice(mention.start, mention.end)}
      </mark>,
    );
    cursor = mention.end;
  }
  if (cursor < comment.body.length) {
    content.push(comment.body.slice(cursor));
  }

  return <p>{content}</p>;
}

function CommentEntry({
  canReply,
  comment,
  isReply,
  onReply,
  users,
}: {
  canReply: boolean;
  comment: Comment;
  isReply: boolean;
  onReply: (commentId: EntityId) => void;
  users: User[];
}) {
  const author = users.find((user) => user.id === comment.authorId);
  return (
    <article className="comment-entry" data-reply={isReply || undefined}>
      {author ? <Avatar name={author.displayName} size="sm" /> : null}
      <div className="comment-entry__content">
        <header>
          <strong>{author?.displayName ?? "Пользователь"}</strong>
          <time dateTime={comment.createdAt}>
            {DATE_TIME_FORMATTER.format(new Date(comment.createdAt))}
          </time>
        </header>
        <CommentBody comment={comment} users={users} />
        {canReply ? (
          <button
            className="comment-reply-action"
            type="button"
            onClick={() => onReply(comment.id)}
          >
            <Reply size={13} aria-hidden="true" />
            Ответить
          </button>
        ) : null}
      </div>
    </article>
  );
}

export function CommentThreadList({
  canReply,
  comments,
  onReply,
  users,
}: {
  canReply: boolean;
  comments: Comment[];
  onReply: (commentId: EntityId) => void;
  users: User[];
}) {
  if (comments.length === 0) {
    return <p className="muted">Комментариев пока нет.</p>;
  }

  return (
    <div className="comment-list">
      {buildCommentThreads(comments).map((thread) => (
        <section className="comment-thread" key={thread.root.id}>
          <CommentEntry
            canReply={canReply}
            comment={thread.root}
            isReply={false}
            onReply={onReply}
            users={users}
          />
          {thread.replies.length > 0 ? (
            <div className="comment-thread__replies">
              {thread.replies.map((reply) => (
                <CommentEntry
                  canReply={canReply}
                  comment={reply}
                  isReply
                  key={reply.id}
                  onReply={onReply}
                  users={users}
                />
              ))}
            </div>
          ) : null}
        </section>
      ))}
    </div>
  );
}
