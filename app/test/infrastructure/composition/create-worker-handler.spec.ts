import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { createWorkerHandler } from "../../../src/infrastructure/composition/create-worker-handler";
import type { RuntimeEnv } from "../../../src/infrastructure/composition/runtime-env";

describe("Worker security composition", () => {
  it.each([
    ["UUID", { user_uuid: "person-id" }, { "user:person-id": ["flags:read"] }],
    [
      "email fallback",
      { user_uuid: "unmapped", email: "operator@example.com" },
      { "user:operator@example.com": ["flags:read"] },
    ],
    [
      "service identity",
      { service_token_id: "token-id" },
      { "service:token-id": ["flags:read"] },
    ],
  ] as const)(
    "connects verified %s to local permissions and the flag use case",
    async (_name, identity, policy) => {
      await storeFlag();
      const handle = createWorkerHandler(
        {
          ...env,
          ACCESS_ENFORCEMENT_ENABLED: "true",
          AUTHORIZATION_POLICY: JSON.stringify(policy),
        },
        accessContext(identity),
        null,
      );

      const response = await handle(
        new Request("https://edgeflags.test/flags/secured"),
      );

      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({
        key: "secured",
        enabled: true,
      });
    },
  );

  it("does not merge email grants into the configured UUID's grants", async () => {
    const handle = createWorkerHandler(
      {
        ...env,
        ACCESS_ENFORCEMENT_ENABLED: "true",
        AUTHORIZATION_POLICY: JSON.stringify({
          "user:person-id": ["flags:write"],
          "user:operator@example.com": ["flags:read"],
        }),
      },
      accessContext({ user_uuid: "person-id", email: "operator@example.com" }),
      null,
    );

    const response = await handle(
      new Request("https://edgeflags.test/flags/secured"),
    );

    expect(response.status).toBe(403);
  });

  it.each([undefined, { user_uuid: "unknown" }])(
    "rejects an unrecognized or unconfigured identity %s",
    async (identity) => {
      const handle = createWorkerHandler(
        {
          ...env,
          ACCESS_ENFORCEMENT_ENABLED: "true",
          AUTHORIZATION_POLICY: JSON.stringify({
            "user:known": ["flags:read"],
          }),
        },
        accessContext(identity),
        null,
      );

      const response = await handle(
        new Request("https://edgeflags.test/flags/secured"),
      );

      expect(response.status).toBe(403);
    },
  );

  it("returns unauthenticated before parsing configuration when the Access context is absent", async () => {
    const handle = createWorkerHandler(
      {
        ...env,
        ACCESS_ENFORCEMENT_ENABLED: "true",
        AUTHORIZATION_POLICY: "invalid",
      },
      undefined,
      "invalid-assertion",
    );

    const response = await handle(
      new Request("https://edgeflags.test/flags/secured"),
    );

    expect(response.status).toBe(401);
  });

  it("does not parse policy, construct a verifier or obtain identity with enforcement disabled", async () => {
    await storeFlag();
    const handle = createWorkerHandler(
      {
        ...env,
        ACCESS_ENFORCEMENT_ENABLED: "false",
        AUTHORIZATION_POLICY: "invalid",
        ACCESS_ISSUER: "invalid",
      },
      {
        aud: "test",
        getIdentity: async () => {
          throw new Error("must not obtain identity");
        },
      },
      "invalid-assertion",
    );

    const response = await handle(
      new Request("https://edgeflags.test/flags/secured"),
    );

    expect(response.status).toBe(200);
  });

  it("hides unexpected identity provider failures", async () => {
    const handle = createWorkerHandler(
      {
        ...env,
        ACCESS_ENFORCEMENT_ENABLED: "true",
        AUTHORIZATION_POLICY: JSON.stringify({ "user:known": ["flags:read"] }),
      },
      {
        aud: "test",
        getIdentity: async () => {
          throw new Error("private provider details");
        },
      },
      null,
    );

    const response = await handle(
      new Request("https://edgeflags.test/flags/secured"),
    );

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      error: { code: "INTERNAL_ERROR", message: "An internal error occurred" },
    });
  });

  it.each([
    ["authorization policy", { AUTHORIZATION_POLICY: undefined }, null],
    [
      "Access issuer",
      {
        AUTHORIZATION_POLICY: JSON.stringify({
          "service:token-id": ["flags:read"],
        }),
        ACCESS_ISSUER: undefined,
      },
      "signed-assertion",
    ],
  ] as const)(
    "fails closed without a configured %s",
    async (_configuration, overrides, assertion) => {
      const handle = createWorkerHandler(
        {
          ...env,
          ACCESS_ENFORCEMENT_ENABLED: "true",
          ...overrides,
        } as unknown as RuntimeEnv,
        accessContext({ service_token_id: "token-id" }),
        assertion,
      );

      const response = await handle(
        new Request("https://edgeflags.test/flags/secured"),
      );

      expect(response.status).toBe(500);
      await expect(response.json()).resolves.toEqual({
        error: {
          code: "INTERNAL_ERROR",
          message: "An internal error occurred",
        },
      });
    },
  );
});

function accessContext(
  identity: CloudflareAccessIdentity | undefined,
): CloudflareAccessContext {
  return { aud: "test", getIdentity: async () => identity };
}

async function storeFlag() {
  await env.FLAGS_KV.put(
    "flags:secured",
    JSON.stringify({ version: 1, key: "secured", enabled: true }),
  );
}
