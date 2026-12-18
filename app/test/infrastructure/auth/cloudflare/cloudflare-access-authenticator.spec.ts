import { describe, expect, it } from "vitest";
import { CloudflareAccessAuthenticator } from "../../../../src/infrastructure/auth/cloudflare/cloudflare-access-authenticator";

describe("CloudflareAccessAuthenticator", () => {
  it("maps a human to ordered UUID and verified email identities without granting scopes", async () => {
    const authenticator = new CloudflareAccessAuthenticator();

    await expect(
      authenticator.authenticate(
        accessContext({
          user_uuid: "person-id",
          email: "operator@example.com",
        }),
      ),
    ).resolves.toEqual([
      { principalId: "user:person-id", kind: "user" },
      { principalId: "user:operator@example.com", kind: "user" },
    ]);
  });

  it("prefers a service token ID over user-shaped fields", async () => {
    const authenticator = new CloudflareAccessAuthenticator();

    await expect(
      authenticator.authenticate(
        accessContext({
          service_token_id: "token-id",
          user_uuid: "person-id",
          email: "non-identity@example.com",
        }),
      ),
    ).resolves.toEqual([{ principalId: "service:token-id", kind: "service" }]);
  });

  it("maps a verified assertion when identity is unavailable", async () => {
    const authenticator = new CloudflareAccessAuthenticator(
      verifier("token-id"),
    );

    await expect(
      authenticator.authenticate(accessContext(undefined), "signed-assertion"),
    ).resolves.toEqual([{ principalId: "service:token-id", kind: "service" }]);
  });

  it("does not verify an assertion without an Access context", async () => {
    const authenticator = new CloudflareAccessAuthenticator({
      verify: async () => {
        throw new Error("must not verify");
      },
    });

    await expect(
      authenticator.authenticate(undefined, "signed-assertion"),
    ).resolves.toEqual([]);
  });

  it("prefers human identity over a supplied service assertion", async () => {
    const authenticator = new CloudflareAccessAuthenticator({
      verify: async () => {
        throw new Error("must not verify");
      },
    });

    await expect(
      authenticator.authenticate(
        accessContext({ user_uuid: "person-id" }),
        "signed",
      ),
    ).resolves.toEqual([{ principalId: "user:person-id", kind: "user" }]);
  });

  it("accepts consistent service identity sources", async () => {
    const authenticator = new CloudflareAccessAuthenticator(
      verifier("token-id"),
    );

    await expect(
      authenticator.authenticate(
        accessContext({ service_token_id: "token-id" }),
        "signed",
      ),
    ).resolves.toEqual([{ principalId: "service:token-id", kind: "service" }]);
  });

  it.each(["other-token", null])(
    "rejects inconsistent service identity sources: %s",
    async (assertedId) => {
      const authenticator = new CloudflareAccessAuthenticator(
        verifier(assertedId),
      );

      await expect(
        authenticator.authenticate(
          accessContext({ service_token_id: "token-id" }),
          "signed",
        ),
      ).resolves.toEqual([]);
    },
  );

  it("does not trust an assertion without a verifier", async () => {
    await expect(
      new CloudflareAccessAuthenticator().authenticate(
        accessContext({ service_token_id: "token-id" }),
        "signed",
      ),
    ).resolves.toEqual([]);
  });

  it("does not treat an audience as a client identity", async () => {
    await expect(
      new CloudflareAccessAuthenticator().authenticate(
        accessContext(undefined),
      ),
    ).resolves.toEqual([]);
  });

  it("rejects an invalid assertion without identity", async () => {
    await expect(
      new CloudflareAccessAuthenticator(verifier(null)).authenticate(
        accessContext(undefined),
        "invalid",
      ),
    ).resolves.toEqual([]);
  });

  it("propagates unexpected verification failures", async () => {
    const authenticator = new CloudflareAccessAuthenticator({
      verify: async () => {
        throw new Error("provider failure");
      },
    });

    await expect(
      authenticator.authenticate(accessContext(undefined), "signed"),
    ).rejects.toThrow("provider failure");
  });
});

function accessContext(
  identity: CloudflareAccessIdentity | undefined,
): CloudflareAccessContext {
  return { aud: "test-audience", getIdentity: async () => identity };
}

function verifier(clientId: string | null) {
  return { verify: async () => clientId };
}
