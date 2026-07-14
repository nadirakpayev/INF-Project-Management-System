import { afterEach, describe, expect, it, vi } from "vitest";

import { readServerConfig } from "./config";

const SECURITY_ENV_NAMES = [
  "CONNECTION_TIMEOUT_MS",
  "MAX_HEADER_SIZE_BYTES",
  "MAX_REQUESTS_PER_SOCKET",
  "RATE_LIMIT_MAX",
  "RATE_LIMIT_WINDOW_MS",
  "REQUEST_TIMEOUT_MS",
  "TRUSTED_PROXY_HOPS",
] as const;

function prepareEnvironment(): void {
  vi.stubEnv("DATABASE_URL", "postgresql://test:test@localhost/test");
  for (const name of SECURITY_ENV_NAMES) {
    vi.stubEnv(name, "");
  }
}

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("server security configuration", () => {
  it("uses bounded defaults suitable for the two-proxy PREPROD topology", () => {
    prepareEnvironment();

    expect(readServerConfig()).toMatchObject({
      connectionTimeoutMs: 15_000,
      maxHeaderSizeBytes: 16 * 1024,
      maxRequestsPerSocket: 1_000,
      rateLimitMax: 300,
      rateLimitWindowMs: 60_000,
      requestTimeoutMs: 30_000,
      trustedProxyHops: 2,
    });
  });

  it("reads explicit security limits", () => {
    prepareEnvironment();
    vi.stubEnv("CONNECTION_TIMEOUT_MS", "20000");
    vi.stubEnv("MAX_HEADER_SIZE_BYTES", "32768");
    vi.stubEnv("MAX_REQUESTS_PER_SOCKET", "500");
    vi.stubEnv("RATE_LIMIT_MAX", "450");
    vi.stubEnv("RATE_LIMIT_WINDOW_MS", "120000");
    vi.stubEnv("REQUEST_TIMEOUT_MS", "45000");
    vi.stubEnv("TRUSTED_PROXY_HOPS", "1");

    expect(readServerConfig()).toMatchObject({
      connectionTimeoutMs: 20_000,
      maxHeaderSizeBytes: 32_768,
      maxRequestsPerSocket: 500,
      rateLimitMax: 450,
      rateLimitWindowMs: 120_000,
      requestTimeoutMs: 45_000,
      trustedProxyHops: 1,
    });
  });

  it("rejects unsafe header limits", () => {
    prepareEnvironment();
    vi.stubEnv("MAX_HEADER_SIZE_BYTES", "1024");

    expect(() => readServerConfig()).toThrow(
      "MAX_HEADER_SIZE_BYTES must be an integer from 8192 to 65536.",
    );
  });
});
