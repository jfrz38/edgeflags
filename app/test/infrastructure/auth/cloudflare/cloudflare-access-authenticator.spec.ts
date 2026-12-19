import { describe, expect, it } from "vitest";
import { CloudflareAccessAuthenticator } from "../../../../src/infrastructure/auth/cloudflare/cloudflare-access-authenticator";
import { PrincipalId } from "../../../../src/domain/authorization/principal-id";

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
      PrincipalId.create("user:person-id"),
      PrincipalId.create("user:operator@example.com"),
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
    ).resolves.toEqual([PrincipalId.create("service:token-id")]);
  });

  it("maps a verified assertion when identity is unavailable", async () => {
    const authenticator = new CloudflareAccessAuthenticator(
      verifier("token-id"),
    );

    await expect(
      authenticator.authenticate(accessContext(undefined), "signed-assertion"),
    ).resolves.toEqual([PrincipalId.create("service:token-id")]);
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
    ).resolves.toEqual([PrincipalId.create("user:person-id")]);
  });

  it("uses a verified email when the UUID is unavailable", async () => {
    await expect(
      new CloudflareAccessAuthenticator().authenticate(
        accessContext({ email: "operator@example.com" }),
      ),
    ).resolves.toEqual([PrincipalId.create("user:operator@example.com")]);
  });

  it("treats an identity without user or service fields as absent", async () => {
    const authenticator = new CloudflareAccessAuthenticator(
      verifier("token-id"),
    );

    await expect(
      authenticator.authenticate(accessContext({}), "signed-assertion"),
    ).resolves.toEqual([PrincipalId.create("service:token-id")]);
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
    ).resolves.toEqual([PrincipalId.create("service:token-id")]);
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

  it("fails closed for malformed service identity even if a human identity is present", async () => {
    await expect(
      new CloudflareAccessAuthenticator().authenticate(
        accessContext({ service_token_id: "bad id", user_uuid: "person-id" }),
      ),
    ).resolves.toEqual([]);
  });

  it("fails closed for an empty service identity instead of using a valid assertion", async () => {
    const authenticator = new CloudflareAccessAuthenticator(
      verifier("authorized-token"),
    );

    await expect(
      authenticator.authenticate(
        accessContext({ service_token_id: "", user_uuid: "person-id" }),
        "signed-assertion",
      ),
    ).resolves.toEqual([]);
  });

  it("does not fall back to a valid service assertion when the Access service identity is malformed", async () => {
    const authenticator = new CloudflareAccessAuthenticator(
      verifier("authorized-token"),
    );

    await expect(
      authenticator.authenticate(
        accessContext({ service_token_id: "bad id", user_uuid: "person-id" }),
        "signed-assertion",
      ),
    ).resolves.toEqual([]);
  });

  it("does not fall back to a service assertion when all provided human identities are malformed", async () => {
    const authenticator = new CloudflareAccessAuthenticator(
      verifier("authorized-token"),
    );

    await expect(
      authenticator.authenticate(
        accessContext({ user_uuid: "bad id", email: "bad email" }),
        "signed-assertion",
      ),
    ).resolves.toEqual([]);
  });

  it("ignores an invalid UUID while retaining a valid email fallback", async () => {
    await expect(
      new CloudflareAccessAuthenticator().authenticate(
        accessContext({ user_uuid: "bad id", email: "operator@example.com" }),
      ),
    ).resolves.toEqual([PrincipalId.create("user:operator@example.com")]);
  });

  it("fails closed for a malformed asserted service identifier", async () => {
    await expect(
      new CloudflareAccessAuthenticator(verifier("bad id")).authenticate(
        accessContext(undefined),
        "signed",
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
