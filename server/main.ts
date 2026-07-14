import process from "node:process";

import { buildApp } from "./app";
import { readServerConfig } from "./config";
import { PostgresSharedStateStore } from "./postgres-shared-state-store";
import { createSeedState } from "../src/data/seed";

async function startServer(): Promise<void> {
  const config = readServerConfig();
  const store = new PostgresSharedStateStore({
    connectionString: config.databaseUrl,
    maxConnections: config.poolMax,
    idleTimeoutMs: config.poolIdleTimeoutMs,
    statementTimeoutMs: config.statementTimeoutMs,
    receiptRetentionHours: config.receiptRetentionHours,
    receiptMaxRows: config.receiptMaxRows,
    onPoolError: () => {
      process.stderr.write("Unexpected idle PostgreSQL client error.\n");
    },
  });

  try {
    await store.initialize(createSeedState());
    const app = buildApp({
      store,
      allowSharedStateReplace: config.allowSharedStateReplace,
      attachmentRetentionHours: config.attachmentRetentionHours,
      attachmentStorageRoot: config.attachmentStorageRoot,
      bodyLimitBytes: config.bodyLimitBytes,
      connectionTimeoutMs: config.connectionTimeoutMs,
      gitSha: config.gitSha,
      logger: { level: config.logLevel },
      maxHeaderSizeBytes: config.maxHeaderSizeBytes,
      maxRequestsPerSocket: config.maxRequestsPerSocket,
      rateLimitMax: config.rateLimitMax,
      rateLimitWindowMs: config.rateLimitWindowMs,
      releaseVersion: config.appVersion,
      requestTimeoutMs: config.requestTimeoutMs,
      trustedProxyHops: config.trustedProxyHops,
    });

    const shutdown = async (signal: string): Promise<void> => {
      app.log.info({ signal }, "Stopping API server");
      await app.close();
    };
    process.once("SIGTERM", () => {
      void shutdown("SIGTERM");
    });
    process.once("SIGINT", () => {
      void shutdown("SIGINT");
    });

    await app.listen({ host: config.host, port: config.port });
  } catch (error) {
    await store.close().catch(() => undefined);
    throw error;
  }
}

void startServer().catch(() => {
  // Startup details may contain connection information. Keep the process-level
  // message generic; request-time failures are logged by Fastify.
  process.stderr.write("API server failed to start.\n");
  process.exitCode = 1;
});
