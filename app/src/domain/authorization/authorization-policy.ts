import type { AccessScope } from "./access-scope";
import type { ClientAuthentication } from "./client-authentication";
import type { ClientIdentity } from "./client-identity";

export class AuthorizationPolicy {
  private readonly scopesByPrincipal: ReadonlyMap<
    string,
    ReadonlySet<AccessScope>
  >;

  constructor(entries: Iterable<readonly [string, ReadonlySet<AccessScope>]>) {
    this.scopesByPrincipal = new Map(
      Array.from(entries, ([principalId, scopes]) => [
        principalId,
        new Set(scopes),
      ]),
    );
  }

  resolve(
    identities: ReadonlyArray<ClientIdentity>,
  ): ClientAuthentication | null {
    for (const identity of identities) {
      const scopes = this.scopesByPrincipal.get(identity.principalId);
      if (scopes !== undefined) {
        return { ...identity, scopes: new Set(scopes) };
      }
    }
    return null;
  }
}
