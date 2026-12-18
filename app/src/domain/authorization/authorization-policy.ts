import type { ClientAuthentication } from "./client-authentication";
import type { GrantedScopes } from "./granted-scopes";
import type { PrincipalId } from "./principal-id";

export class AuthorizationPolicy {
  private readonly scopesByPrincipal: ReadonlyMap<string, GrantedScopes>;

  constructor(entries: Iterable<readonly [PrincipalId, GrantedScopes]>) {
    const scopesByPrincipal = new Map<string, GrantedScopes>();
    for (const [principalId, scopes] of entries) {
      if (scopesByPrincipal.has(principalId.value)) {
        throw new Error("Duplicate principal ID");
      }
      scopesByPrincipal.set(principalId.value, scopes);
    }
    this.scopesByPrincipal = scopesByPrincipal;
  }

  resolve(identities: ReadonlyArray<PrincipalId>): ClientAuthentication | null {
    for (const principalId of identities) {
      const scopes = this.scopesByPrincipal.get(principalId.value);
      if (scopes !== undefined) {
        return Object.freeze({ principalId, scopes });
      }
    }
    return null;
  }
}
