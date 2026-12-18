import type { AuthorizationPolicy } from "../../domain/authorization/authorization-policy";
import type { ClientAuthentication } from "../../domain/authorization/client-authentication";
import type { ClientIdentity } from "../../domain/authorization/client-identity";

export class ResolveClientAuthentication {
  constructor(private readonly policy: AuthorizationPolicy) {}

  dispatch(
    identities: ReadonlyArray<ClientIdentity>,
  ): ClientAuthentication | null {
    return this.policy.resolve(identities);
  }
}
