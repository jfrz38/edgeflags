import { PrincipalId } from "../../../domain/authorization/principal-id";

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
  ): Promise<ReadonlyArray<PrincipalId>> {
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
        const assertedPrincipal =
          assertedClientId === null || assertedClientId === undefined
            ? null
            : PrincipalId.from("service", assertedClientId);
        if (
          assertedPrincipal === null ||
          !identityService.equals(assertedPrincipal)
        ) {
          return [];
        }
      }

      return identityPrincipals;
    }

    const assertedClientId = await this.assertionVerifier?.verify(
      assertion,
      access.aud,
    );
    const assertedPrincipal =
      assertedClientId === null || assertedClientId === undefined
        ? null
        : PrincipalId.from("service", assertedClientId);
    return assertedPrincipal === null ? [] : [assertedPrincipal];
  }
}

function resolveIdentityPrincipals(
  identity: CloudflareAccessIdentity | undefined,
): Array<PrincipalId> {
  const principals: Array<PrincipalId> = [];
  const identityServiceTokenId = readNonEmptyString(identity?.service_token_id);
  if (identityServiceTokenId !== null) {
    const principal = PrincipalId.from("service", identityServiceTokenId);
    return principal === null ? [] : [principal];
  }

  const userId = readNonEmptyString(identity?.user_uuid);
  if (userId !== null) {
    const principal = PrincipalId.from("user", userId);
    if (principal !== null) principals.push(principal);
  }

  const email = readNonEmptyString(identity?.email);
  if (email !== null) {
    const principal = PrincipalId.from("user", email);
    if (principal !== null) principals.push(principal);
  }

  return principals;
}

function readNonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}
