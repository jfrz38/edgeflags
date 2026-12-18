import type { AuthorizationPolicy } from "../../domain/authorization/authorization-policy";
import type { ClientAuthentication } from "../../domain/authorization/client-authentication";
import type { PrincipalId } from "../../domain/authorization/principal-id";

export class ResolveClientAuthentication {
  constructor(private readonly policy: AuthorizationPolicy) {}

  dispatch(
    identities: ReadonlyArray<PrincipalId>,
  ): ClientAuthentication | null {
    return this.policy.resolve(identities);
  }
}
