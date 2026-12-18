import type { ClientIdentity } from "../../../domain/authorization/client-identity";

type AccessContext = Pick<CloudflareAccessContext, "getIdentity">;

type AccessAssertionVerifier = Readonly<{
  verify(
    assertion: string | null | undefined,
    audience: string,
  ): Promise<string | null>;
}>;

export class CloudflareAccessAuthenticator {
  constructor(private readonly assertionVerifier?: AccessAssertionVerifier) {}

  async authenticate(
    access: (AccessContext & Pick<CloudflareAccessContext, "aud">) | undefined,
    assertion?: string | null,
  ): Promise<ReadonlyArray<ClientIdentity>> {
    if (access === undefined) return [];

    const identity = await access.getIdentity();
    const identityPrincipals = resolveIdentityPrincipals(identity);
    if (identityPrincipals.length > 0) {
      const identityService = identityPrincipals.find(
        (principal) => principal.kind === "service",
      );
      if (identityService !== undefined && assertion) {
        const assertedClientId = await this.assertionVerifier?.verify(
          assertion,
          access.aud,
        );
        if (`service:${assertedClientId}` !== identityService.principalId) {
          return [];
        }
      }

      return identityPrincipals;
    }

    const assertedClientId = await this.assertionVerifier?.verify(
      assertion,
      access.aud,
    );
    return assertedClientId === null || assertedClientId === undefined
      ? []
      : [{ principalId: `service:${assertedClientId}`, kind: "service" }];
  }
}

function resolveIdentityPrincipals(
  identity: CloudflareAccessIdentity | undefined,
): Array<ClientIdentity> {
  const principals: Array<ClientIdentity> = [];
  const identityServiceTokenId = readNonEmptyString(identity?.service_token_id);
  if (identityServiceTokenId !== null) {
    return [
      {
        principalId: `service:${identityServiceTokenId}`,
        kind: "service",
      },
    ];
  }

  const userId = readNonEmptyString(identity?.user_uuid);
  if (userId !== null) {
    principals.push({ principalId: `user:${userId}`, kind: "user" });
  }

  const email = readNonEmptyString(identity?.email);
  if (email !== null) {
    principals.push({ principalId: `user:${email}`, kind: "user" });
  }

  return principals;
}

function readNonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}
