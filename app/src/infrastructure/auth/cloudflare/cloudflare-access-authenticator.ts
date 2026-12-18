import { PrincipalId } from "../../../domain/authorization/principal-id";

type AccessContext = Pick<CloudflareAccessContext, "getIdentity">;

type AccessAssertionVerifier = Readonly<{
  verify(
    assertion: string | null | undefined,
    audience: string,
  ): Promise<string | null>;
}>;

type AccessIdentity =
  | Readonly<{ kind: "absent" | "invalid" }>
  | Readonly<{ kind: "human"; principals: ReadonlyArray<PrincipalId> }>
  | Readonly<{ kind: "service"; principal: PrincipalId }>;

export class CloudflareAccessAuthenticator {
  constructor(private readonly assertionVerifier?: AccessAssertionVerifier) {}

  async authenticate(
    access: (AccessContext & Pick<CloudflareAccessContext, "aud">) | undefined,
    assertion?: string | null,
  ): Promise<ReadonlyArray<PrincipalId>> {
    if (access === undefined) return [];

    const identity = resolveAccessIdentity(await access.getIdentity());
    switch (identity.kind) {
      case "invalid":
        return [];
      case "human":
        return identity.principals;
      case "service": {
        if (!assertion) return [identity.principal];
        const assertedPrincipal = await this.verifyServiceAssertion(
          assertion,
          access.aud,
        );
        return assertedPrincipal?.equals(identity.principal)
          ? [identity.principal]
          : [];
      }
      case "absent": {
        const principal = await this.verifyServiceAssertion(
          assertion,
          access.aud,
        );
        return principal === null ? [] : [principal];
      }
    }
  }

  private async verifyServiceAssertion(
    assertion: string | null | undefined,
    audience: string,
  ): Promise<PrincipalId | null> {
    if (!assertion || this.assertionVerifier === undefined) return null;
    const clientId = await this.assertionVerifier.verify(assertion, audience);
    return clientId === null ? null : PrincipalId.from("service", clientId);
  }
}

function resolveAccessIdentity(
  identity: CloudflareAccessIdentity | undefined,
): AccessIdentity {
  if (identity === undefined) return { kind: "absent" };

  if (
    identity.service_token_id !== undefined &&
    identity.service_token_id !== null
  ) {
    const serviceId = readNonEmptyString(identity.service_token_id);
    const principal =
      serviceId === null ? null : PrincipalId.from("service", serviceId);
    return principal === null
      ? { kind: "invalid" }
      : { kind: "service", principal };
  }

  const principals: Array<PrincipalId> = [];
  const userId = readNonEmptyString(identity.user_uuid);
  if (userId !== null) {
    const principal = PrincipalId.from("user", userId);
    if (principal !== null) principals.push(principal);
  }

  const email = readNonEmptyString(identity.email);
  if (email !== null) {
    const principal = PrincipalId.from("user", email);
    if (principal !== null) principals.push(principal);
  }

  if (principals.length > 0) return { kind: "human", principals };
  return identity.user_uuid != null || identity.email != null
    ? { kind: "invalid" }
    : { kind: "absent" };
}

function readNonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}
