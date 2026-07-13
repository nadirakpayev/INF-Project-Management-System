import { describe, expect, it } from "vitest";

import type { Comment } from "../../domain/types";
import {
  buildCommentThreads,
  insertCommentMention,
  normalizeCommentDraft,
  reconcileCommentMentions,
  removeTrackedCommentMention,
} from "./comment-model";

describe("comment model", () => {
  it("inserts a semantic mention and shifts it after edits before the token", () => {
    const inserted = insertCommentMention(
      "Привет, @ма",
      [],
      { id: "user-maria", displayName: "Мария Волкова" },
      11,
      11,
    );
    expect(inserted.body).toBe("Привет, @Мария Волкова ");
    expect(inserted.mentions).toEqual([
      { userId: "user-maria", start: 8, end: 22 },
    ]);

    expect(
      reconcileCommentMentions(
        inserted.body,
        `Важно: ${inserted.body}`,
        inserted.mentions,
      ),
    ).toEqual([{ userId: "user-maria", start: 15, end: 29 }]);
  });

  it("drops mention metadata when the token is edited and remaps trim", () => {
    const body = "  @Мария Волкова  ";
    const mentions = [{ userId: "user-maria", start: 2, end: 16 }];
    expect(normalizeCommentDraft(body, mentions)).toEqual({
      body: "@Мария Волкова",
      mentions: [{ userId: "user-maria", start: 0, end: 14 }],
    });
    expect(
      reconcileCommentMentions(body, "  @Марина Волкова  ", mentions),
    ).toEqual([]);
  });

  it("groups roots newest first and replies oldest first", () => {
    const makeComment = (
      id: string,
      createdAt: string,
      parentCommentId?: string,
    ): Comment => ({
      id,
      authorId: "user",
      body: id,
      createdAt,
      updatedAt: createdAt,
      workItemId: "work-item",
      ...(parentCommentId ? { parentCommentId } : {}),
    });
    const threads = buildCommentThreads([
      makeComment("root-old", "2026-01-01T00:00:00.000Z"),
      makeComment("reply-new", "2026-01-03T00:00:00.000Z", "root-old"),
      makeComment("reply-old", "2026-01-02T00:00:00.000Z", "root-old"),
      makeComment("root-new", "2026-01-04T00:00:00.000Z"),
    ]);
    expect(threads.map((thread) => thread.root.id)).toEqual([
      "root-new",
      "root-old",
    ]);
    expect(threads[1]?.replies.map((comment) => comment.id)).toEqual([
      "reply-old",
      "reply-new",
    ]);
  });

  it("removes only the tracked automatic reply mention", () => {
    const body = "Уже @Мария Волкова @Данияр Ким проверьте";
    const mentions = [
      { userId: "maria", start: 4, end: 18 },
      { userId: "daniyar", start: 19, end: 30 },
    ];
    expect(
      removeTrackedCommentMention(body, mentions, mentions[1]),
    ).toEqual({
      body: "Уже @Мария Волкова проверьте",
      mentions: [{ userId: "maria", start: 4, end: 18 }],
    });
  });
});
