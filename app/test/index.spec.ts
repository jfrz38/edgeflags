import { env } from "cloudflare:workers";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import worker from "../src/index";
import { CloudflareAccessAssertionVerifier } from "../src/infrastructure/auth/cloudflare/cloudflare-access-assertion-verifier";

beforeAll(() => {
  vi.spyOn(
    CloudflareAccessAssertionVerifier.prototype,
    "verify",
  ).mockResolvedValue("local-test-token");
});

afterAll(() => {
  vi.restoreAllMocks();
});

describe("EdgeFlags Worker", () => {
  it("identifies the service from the root endpoint", async () => {
    const response = await fetchWorker(new Request("https://edgeflags.test/"));

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/json");
    await expect(response.json()).resolves.toEqual({
      service: "edgeflags",
      status: "ok",
    });
  });

  it("supports the complete boolean flag lifecycle", async () => {
    const createResponse = await request("PUT", "/flags/new-checkout", {
      enabled: true,
    });

    expect(createResponse.status).toBe(201);
    expect(createResponse.headers.get("location")).toBe("/flags/new-checkout");
    await expect(createResponse.json()).resolves.toEqual({
      key: "new-checkout",
      enabled: true,
    });

    const readResponse = await request("GET", "/flags/new-checkout");
    expect(readResponse.status).toBe(200);
    await expect(readResponse.json()).resolves.toEqual({
      key: "new-checkout",
      enabled: true,
    });

    const firstEvaluation = await request("GET", "/evaluate/new-checkout");
    await expect(firstEvaluation.json()).resolves.toEqual({
      key: "new-checkout",
      value: true,
    });

    const replaceResponse = await request("PUT", "/flags/new-checkout", {
      enabled: false,
    });
    expect(replaceResponse.status).toBe(200);

    const secondEvaluation = await request("GET", "/evaluate/new-checkout");
    await expect(secondEvaluation.json()).resolves.toEqual({
      key: "new-checkout",
      value: false,
    });

    expect((await request("DELETE", "/flags/new-checkout")).status).toBe(204);
    expect((await request("DELETE", "/flags/new-checkout")).status).toBe(204);

    const missingResponse = await request("GET", "/flags/new-checkout");
    expect(missingResponse.status).toBe(404);
    await expect(missingResponse.json()).resolves.toEqual({
      error: {
        code: "FLAG_NOT_FOUND",
        message: "Flag 'new-checkout' was not found",
      },
    });
  });

  it.each([
    ["GET", "/flags/Invalid", 400, "INVALID_FLAG_KEY"],
    ["GET", "/evaluate/absent", 404, "FLAG_NOT_FOUND"],
    ["GET", "/missing", 404, "ROUTE_NOT_FOUND"],
  ])("returns a stable error for %s %s", async (method, path, status, code) => {
    const response = await request(method, path);

    expect(response.status).toBe(status);
    await expect(response.json()).resolves.toMatchObject({ error: { code } });
  });

  it("rejects an unsupported method on a known route", async () => {
    const response = await request("POST", "/flags/method-check");

    expect(response.status).toBe(405);
    expect(response.headers.get("allow")).toBe("GET, PUT, DELETE");
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "METHOD_NOT_ALLOWED" },
    });
  });

  it("requires JSON for PUT requests", async () => {
    const response = await fetchWorker(
      new Request("https://edgeflags.test/flags/content-type-check", {
        method: "PUT",
        body: "enabled=true",
      }),
    );

    expect(response.status).toBe(415);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "UNSUPPORTED_MEDIA_TYPE" },
    });
  });

  it("returns a generic internal error for corrupt persisted data", async () => {
    await env.FLAGS_KV.put("flags:corrupt", "{");

    const response = await request("GET", "/flags/corrupt");

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      error: {
        code: "INTERNAL_ERROR",
        message: "An internal error occurred",
      },
    });
  });

  it.each(["%", "%FF", "invalid%2Fkey"])(
    "rejects the malformed or invalid encoded flag key %s",
    async (rawKey) => {
      const response = await request("GET", `/flags/${rawKey}`);

      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toMatchObject({
        error: { code: "INVALID_FLAG_KEY" },
      });
    },
  );

  it("keeps the public status route independent from invalid security configuration", async () => {
    const response = await worker.fetch(
      new Request("https://edgeflags.test/"),
      {
        ...env,
        ACCESS_ENFORCEMENT_ENABLED: "true",
        AUTHORIZATION_POLICY: "invalid",
      },
      {
        access: { aud: "test", getIdentity: async () => undefined },
      } as unknown as ExecutionContext,
    );

    expect(response.status).toBe(200);
  });

  it("fails closed without leaking malformed security configuration", async () => {
    const response = await worker.fetch(
      new Request("https://edgeflags.test/flags/test"),
      {
        ...env,
        ACCESS_ENFORCEMENT_ENABLED: "true",
        AUTHORIZATION_POLICY: "invalid",
      },
      {
        access: {
          aud: "test",
          getIdentity: async () => ({ user_uuid: "test" }),
        },
      } as unknown as ExecutionContext,
    );

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      error: { code: "INTERNAL_ERROR", message: "An internal error occurred" },
    });
  });

  it("rejects malformed Access service identity instead of falling back to a valid assertion", async () => {
    const response = await worker.fetch(
      new Request("https://edgeflags.test/flags/test", {
        headers: { "Cf-Access-Jwt-Assertion": "signed-access-assertion" },
      }),
      {
        ...env,
        ACCESS_ENFORCEMENT_ENABLED: "true",
        ACCESS_ISSUER: "https://edgeflags.cloudflareaccess.com",
        AUTHORIZATION_POLICY: JSON.stringify({
          "service:local-test-token": ["flags:read"],
        }),
      },
      {
        access: {
          aud: "local-development",
          getIdentity: async () => ({ service_token_id: "bad id" }),
        },
      } as unknown as ExecutionContext,
    );

    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "FORBIDDEN" },
    });
  });

  it.each([
    ["not json", "malformed JSON"],
    [JSON.stringify({ enabled: "true" }), "a non-boolean value"],
    [JSON.stringify({ enabled: true, extra: true }), "an unknown property"],
  ])("rejects %s as an invalid request", async (body) => {
    const response = await fetchWorker(
      new Request("https://edgeflags.test/flags/invalid-body-check", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body,
      }),
    );

    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "INVALID_REQUEST" },
    });
  });
});

function request(
  method: string,
  path: string,
  body?: unknown,
): Promise<Response> {
  return fetchWorker(
    new Request(`https://edgeflags.test${path}`, {
      method,
      headers:
        body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
}

function fetchWorker(request: Request): Promise<Response> {
  const headers = new Headers(request.headers);
  headers.set("Cf-Access-Jwt-Assertion", "signed-access-assertion");
  const authenticatedRequest = new Request(request, { headers });

  return worker.fetch(
    authenticatedRequest as Parameters<typeof worker.fetch>[0],
    {
      ...env,
      ACCESS_ENFORCEMENT_ENABLED: "true",
      ACCESS_ISSUER: "https://edgeflags.cloudflareaccess.com",
      AUTHORIZATION_POLICY: JSON.stringify({
        "service:local-test-token": [
          "flags:read",
          "flags:write",
          "flags:evaluate",
        ],
      }),
    },
    {
      access: {
        aud: "local-development",
        getIdentity: async () => undefined,
      },
    } as unknown as ExecutionContext,
  );
}
