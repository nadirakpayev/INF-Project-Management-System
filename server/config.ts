import process from "node:process";

export interface ServerConfig {
  appVersion?: string;
  attachmentRetentionHours: number;
  attachmentStorageRoot: string;
  databaseUrl: string;
  gitSha?: string;
  host: string;
  port: number;
  logLevel: "fatal" | "error" | "warn" | "info" | "debug" | "trace" | "silent";
  poolMax: number;
  poolIdleTimeoutMs: number;
  statementTimeoutMs: number;
  receiptRetentionHours: number;
  receiptMaxRows: number;
  bodyLimitBytes: number;
  connectionTimeoutMs: number;
  maxHeaderSizeBytes: number;
  maxRequestsPerSocket: number;
  rateLimitMax: number;
  rateLimitWindowMs: number;
  requestTimeoutMs: number;
  trustedProxyHops: number;
  allowSharedStateReplace: boolean;
}

function requiredString(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(`${name} must be set.`);
  }
  return value;
}

function optionalString(name: string, fallback: string): string {
  return process.env[name]?.trim() || fallback;
}

function integerInRange(
  name: string,
  fallback: number,
  minimum: number,
  maximum: number,
): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") {
    return fallback;
  }
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new Error(`${name} must be an integer from ${minimum} to ${maximum}.`);
  }
  return value;
}

function booleanValue(name: string, fallback: boolean): boolean {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") {
    return fallback;
  }
  switch (raw.trim().toLowerCase()) {
    case "true":
    case "1":
      return true;
    case "false":
    case "0":
      return false;
    default:
      throw new Error(`${name} must be true, false, 1, or 0.`);
  }
}

function logLevelValue(): ServerConfig["logLevel"] {
  const value = optionalString("LOG_LEVEL", "info");
  const levels: ServerConfig["logLevel"][] = [
    "fatal",
    "error",
    "warn",
    "info",
    "debug",
    "trace",
    "silent",
  ];
  if (!levels.includes(value as ServerConfig["logLevel"])) {
    throw new Error("LOG_LEVEL contains an unsupported value.");
  }
  return value as ServerConfig["logLevel"];
}

export function readServerConfig(): ServerConfig {
  return {
    appVersion: process.env.APP_VERSION?.trim() || undefined,
    attachmentRetentionHours: integerInRange(
      "ATTACHMENT_RETENTION_HOURS",
      24 * 7,
      1,
      24 * 365,
    ),
    attachmentStorageRoot: optionalString(
      "ATTACHMENT_STORAGE_ROOT",
      "/var/lib/inf-project/attachments",
    ),
    databaseUrl: requiredString("DATABASE_URL"),
    gitSha: process.env.APP_GIT_SHA?.trim() || undefined,
    host: optionalString("API_HOST", "0.0.0.0"),
    port: integerInRange("API_PORT", 3000, 1, 65_535),
    logLevel: logLevelValue(),
    poolMax: integerInRange("PG_POOL_MAX", 10, 1, 50),
    poolIdleTimeoutMs: integerInRange(
      "PG_IDLE_TIMEOUT_MS",
      30_000,
      1_000,
      600_000,
    ),
    statementTimeoutMs: integerInRange(
      "PG_STATEMENT_TIMEOUT_MS",
      5_000,
      500,
      60_000,
    ),
    receiptRetentionHours: integerInRange(
      "COMMAND_RECEIPT_RETENTION_HOURS",
      24 * 7,
      1,
      24 * 365,
    ),
    receiptMaxRows: integerInRange(
      "COMMAND_RECEIPT_MAX_ROWS",
      10_000,
      100,
      1_000_000,
    ),
    bodyLimitBytes: integerInRange(
      "BODY_LIMIT_BYTES",
      5 * 1024 * 1024,
      64 * 1024,
      50 * 1024 * 1024,
    ),
    connectionTimeoutMs: integerInRange(
      "CONNECTION_TIMEOUT_MS",
      15_000,
      1_000,
      120_000,
    ),
    maxHeaderSizeBytes: integerInRange(
      "MAX_HEADER_SIZE_BYTES",
      16 * 1024,
      8 * 1024,
      64 * 1024,
    ),
    maxRequestsPerSocket: integerInRange(
      "MAX_REQUESTS_PER_SOCKET",
      1_000,
      1,
      10_000,
    ),
    rateLimitMax: integerInRange(
      "RATE_LIMIT_MAX",
      300,
      10,
      10_000,
    ),
    rateLimitWindowMs: integerInRange(
      "RATE_LIMIT_WINDOW_MS",
      60_000,
      1_000,
      3_600_000,
    ),
    requestTimeoutMs: integerInRange(
      "REQUEST_TIMEOUT_MS",
      30_000,
      1_000,
      120_000,
    ),
    trustedProxyHops: integerInRange("TRUSTED_PROXY_HOPS", 2, 0, 10),
    allowSharedStateReplace: booleanValue(
      "ALLOW_SHARED_STATE_REPLACE",
      false,
    ),
  };
}
