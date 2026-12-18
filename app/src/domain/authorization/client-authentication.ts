import type { GrantedScopes } from "./granted-scopes";
import type { PrincipalId } from "./principal-id";

export type ClientAuthentication = Readonly<{
  principalId: PrincipalId;
  scopes: GrantedScopes;
}>;
