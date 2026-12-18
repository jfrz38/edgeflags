import { describe, expect, it } from "vitest";
import type { AuthenticationOutcome } from "../../../../src/infrastructure/http/authorization/authentication-outcome";
import { createOperationAuthorizer } from "../../../../src/infrastructure/http/authorization/create-operation-authorizer";
import { createFlagsRouter } from "../../../../src/infrastructure/http/routing/create-flags-router";
import { createHttpHandler } from "../../../../src/infrastructure/http/routing/create-http-handler";
import { FlagNotFoundError } from "../../../../src/domain/flags/errors/flag-not-found-error";
import { InvalidFlagKeyError } from "../../../../src/domain/flags/errors/invalid-flag-key-error";
import { PrincipalId } from "../../../../src/domain/authorization/principal-id";
import { GrantedScopes } from "../../../../src/domain/authorization/granted-scopes";

describe("HTTP routing and operation authorization", () => {
  it("hides unexpected failures", async () => {
    const handler = createHttpHandler(async () => {
      throw new Error("provider details");
    });

    const response = await handler(
      new Request("https://edgeflags.test/flags/test"),
    );

    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({
      error: { code: "INTERNAL_ERROR", message: "An internal error occurred" },
    });
  });

  it.each([
    ["missing", 401, "UNAUTHENTICATED"],
    ["rejected", 403, "FORBIDDEN"],
  ] as const)(
    "maps %s identity without running a flag action",
    async (status, expectedStatus, code) => {
      const { handler, calls } = setup(async () => ({ status }));

      const response = await handler(
        new Request("https://edgeflags.test/flags/test"),
      );

      expect(response.status).toBe(expectedStatus);
      await expect(response.json()).resolves.toMatchObject({ error: { code } });
      expect(calls).toEqual(["authenticate"]);
    },
  );

  it.each([
    ["GET", "/flags/test", "flags:evaluate"],
    ["PUT", "/flags/test", "flags:read"],
    ["DELETE", "/flags/test", "flags:read"],
    ["GET", "/evaluate/test", "flags:read"],
  ] as const)(
    "denies %s %s with only %s before invoking the action",
    async (method, path, scope) => {
      const { handler, calls } = setup(async () => ({
        status: "authenticated",
        client: {
          principalId: PrincipalId.create("user:test"),
          scopes: new GrantedScopes([scope]),
        },
      }));

      const response = await handler(
        new Request(`https://edgeflags.test${path}`, { method }),
      );

      expect(response.status).toBe(403);
      expect(calls).toEqual(["authenticate"]);
    },
  );

  it.each([
    ["GET", "/flags/test", "flags:read", "get"],
    ["PUT", "/flags/test", "flags:write", "put"],
    ["DELETE", "/flags/test", "flags:write", "delete"],
    ["GET", "/evaluate/test", "flags:evaluate", "evaluate"],
  ] as const)(
    "authorizes %s %s with %s",
    async (method, path, scope, action) => {
      const { handler, calls } = setup(async () => ({
        status: "authenticated",
        client: {
          principalId: PrincipalId.create("service:test"),
          scopes: new GrantedScopes([scope]),
        },
      }));

      const response = await handler(
        new Request(`https://edgeflags.test${path}`, { method }),
      );

      expect(response.status).toBe(200);
      expect(calls).toEqual(["authenticate", `${action}:test`]);
    },
  );

  it.each([
    ["GET", "/", 200],
    ["POST", "/", 405],
    ["GET", "/unknown", 404],
    ["POST", "/flags/test", 405],
    ["PUT", "/evaluate/test", 405],
    ["GET", "/flags/", 404],
    ["GET", "/flags/nested/key", 404],
  ] as const)("does not authenticate %s %s", async (method, path, status) => {
    const { handler, calls } = setup(async () => {
      throw new Error("must not authenticate");
    });

    const response = await handler(
      new Request(`https://edgeflags.test${path}`, { method }),
    );

    expect(response.status).toBe(status);
    expect(calls).toEqual([]);
  });

  it("does not authenticate when enforcement is disabled", async () => {
    const { handler, calls } = setup(async () => {
      throw new Error("must not authenticate");
    }, false);

    expect(
      (await handler(new Request("https://edgeflags.test/flags/test"))).status,
    ).toBe(200);
    expect(calls).toEqual(["get:test"]);
  });

  it.each([
    ["POST", "/flags/test", "GET, PUT, DELETE"],
    ["PUT", "/evaluate/test", "GET"],
  ] as const)(
    "preserves the Allow header for %s %s",
    async (method, path, allowed) => {
      const { handler, calls } = setup(async () => {
        throw new Error("must not authenticate");
      });

      const response = await handler(
        new Request(`https://edgeflags.test${path}`, { method }),
      );

      expect(response.status).toBe(405);
      expect(response.headers.get("Allow")).toBe(allowed);
      expect(calls).toEqual([]);
    },
  );

  it.each([
    [new InvalidFlagKeyError(), 400, "INVALID_FLAG_KEY"],
    [new FlagNotFoundError("test"), 404, "FLAG_NOT_FOUND"],
  ] as const)("centrally maps %s", async (error, status, code) => {
    const route = createFlagsRouter(
      {
        get: async () => {
          throw error;
        },
        put: async () => {
          throw error;
        },
        delete: async () => {
          throw error;
        },
        evaluate: async () => {
          throw error;
        },
      },
      async () => null,
    );

    const response = await createHttpHandler(route)(
      new Request("https://edgeflags.test/flags/test"),
    );

    expect(response.status).toBe(status);
    await expect(response.json()).resolves.toMatchObject({ error: { code } });
  });
});

function setup(
  authenticate: () => Promise<AuthenticationOutcome>,
  securityEnabled = true,
) {
  const calls: string[] = [];
  const action = (name: string, key: string) => {
    calls.push(`${name}:${key}`);
    return Promise.resolve(Response.json({ key }));
  };
  const authorize = createOperationAuthorizer(async () => {
    calls.push("authenticate");
    return authenticate();
  }, securityEnabled);
  const handler = createHttpHandler(
    createFlagsRouter(
      {
        get: (key) => action("get", key),
        put: (_request, key) => action("put", key),
        delete: (key) => action("delete", key),
        evaluate: (key) => action("evaluate", key),
      },
      authorize,
    ),
  );
  return { handler, calls };
}
