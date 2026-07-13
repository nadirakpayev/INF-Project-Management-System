export type DomainErrorCode =
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "INVALID_INPUT"
  | "DUPLICATE_KEY"
  | "INVALID_DATE_RANGE"
  | "INVALID_PARENT"
  | "PARENT_CYCLE"
  | "STAGE_REQUIRED"
  | "STAGE_READ_ONLY"
  | "INVALID_STAGE"
  | "INVALID_TRANSITION"
  | "ENTITY_IN_USE"
  | "CORRUPTED_STATE";

export class DomainError extends Error {
  readonly code: DomainErrorCode;
  readonly details?: Record<string, unknown>;

  constructor(
    code: DomainErrorCode,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = "DomainError";
    this.code = code;
    this.details = details;
  }
}

export function isDomainError(error: unknown): error is DomainError {
  return error instanceof DomainError;
}

