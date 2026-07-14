import { useId, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import Download from "lucide-react/dist/esm/icons/download.mjs";
import File from "lucide-react/dist/esm/icons/file.mjs";
import Paperclip from "lucide-react/dist/esm/icons/paperclip.mjs";
import Plus from "lucide-react/dist/esm/icons/plus.mjs";
import Trash2 from "lucide-react/dist/esm/icons/trash-2.mjs";

import { Avatar } from "../../components/ui/Avatar";
import { Button } from "../../components/ui/Button";
import { IconButton } from "../../components/ui/IconButton";
import type { EntityId, User, WorkItemAttachment } from "../../domain/types";
import { formatAttachmentSize } from "./collaboration-model";

const ATTACHMENT_DATE_FORMATTER = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export interface WorkItemAttachmentsSectionProps {
  attachments: readonly WorkItemAttachment[];
  canManage: boolean;
  getDownloadHref?: (attachmentId: EntityId) => string;
  isUploading?: boolean;
  onDelete: (attachmentId: EntityId) => void | Promise<unknown>;
  onDownload?: (attachmentId: EntityId) => void;
  onUpload: (files: File[]) => void | Promise<unknown>;
  users: readonly User[];
}

export function WorkItemAttachmentsSection({
  attachments,
  canManage,
  getDownloadHref,
  isUploading = false,
  onDelete,
  onDownload,
  onUpload,
  users,
}: WorkItemAttachmentsSectionProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [deletingId, setDeletingId] = useState<EntityId>();
  const usersById = new Map(users.map((user) => [user.id, user]));
  const sortedAttachments = attachments.toSorted((left, right) =>
    right.createdAt.localeCompare(left.createdAt),
  );

  function handleFiles(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (files.length > 0) void onUpload(files);
  }

  async function deleteAttachment(attachmentId: EntityId) {
    setDeletingId(attachmentId);
    try {
      await onDelete(attachmentId);
    } finally {
      setDeletingId(undefined);
    }
  }

  return (
    <section className="collaboration-section" aria-labelledby={`${inputId}-title`}>
      <header className="collaboration-section__header">
        <div className="collaboration-section__heading">
          <span className="collaboration-section__icon" aria-hidden="true">
            <Paperclip size={17} />
          </span>
          <div>
            <h3 id={`${inputId}-title`}>Вложения</h3>
            <p>{attachments.length} файлов</p>
          </div>
        </div>
        {canManage ? (
          <>
            <input
              ref={inputRef}
              className="sr-only"
              id={inputId}
              type="file"
              multiple
              onChange={handleFiles}
            />
            <Button
              size="sm"
              loading={isUploading}
              disabled={isUploading}
              onClick={() => inputRef.current?.click()}
            >
              <Plus size={14} aria-hidden="true" />
              Добавить файл
            </Button>
          </>
        ) : null}
      </header>

      {sortedAttachments.length > 0 ? (
        <ul className="attachment-list">
          {sortedAttachments.map((attachment) => {
            const uploader = usersById.get(attachment.uploaderId);
            const downloadHref = getDownloadHref?.(attachment.id);
            return (
              <li className="attachment-row" key={attachment.id}>
                <span className="attachment-row__preview" aria-hidden="true">
                  <File size={18} />
                </span>
                <div className="attachment-row__main">
                  {downloadHref ? (
                    <a href={downloadHref} download={attachment.fileName}>
                      {attachment.fileName}
                    </a>
                  ) : (
                    <button
                      className="attachment-row__name"
                      type="button"
                      disabled={!onDownload}
                      onClick={() => onDownload?.(attachment.id)}
                    >
                      {attachment.fileName}
                    </button>
                  )}
                  <span>
                    {formatAttachmentSize(attachment.sizeBytes)} ·{" "}
                    {ATTACHMENT_DATE_FORMATTER.format(new Date(attachment.createdAt))}
                  </span>
                </div>
                <span className="attachment-row__uploader">
                  {uploader ? <Avatar name={uploader.displayName} size="sm" /> : null}
                  <span>{uploader?.displayName ?? "Неизвестный пользователь"}</span>
                </span>
                {downloadHref ? (
                  <a
                    className="attachment-row__download"
                    href={downloadHref}
                    download={attachment.fileName}
                    aria-label={`Скачать ${attachment.fileName}`}
                  >
                    <Download size={15} aria-hidden="true" />
                  </a>
                ) : onDownload ? (
                  <IconButton
                    label={`Скачать ${attachment.fileName}`}
                    size="sm"
                    onClick={() => onDownload(attachment.id)}
                  >
                    <Download size={15} />
                  </IconButton>
                ) : null}
                {canManage ? (
                  <IconButton
                    label={`Удалить ${attachment.fileName}`}
                    size="sm"
                    variant="danger"
                    disabled={deletingId === attachment.id}
                    onClick={() => void deleteAttachment(attachment.id)}
                  >
                    <Trash2 size={15} />
                  </IconButton>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="collaboration-empty" role="status">
          <File size={20} aria-hidden="true" />
          <div>
            <strong>Файлов пока нет</strong>
            <p>Добавьте макеты, документы или другие материалы по задаче.</p>
          </div>
        </div>
      )}
    </section>
  );
}
