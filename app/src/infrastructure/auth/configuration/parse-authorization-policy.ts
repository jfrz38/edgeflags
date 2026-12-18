import { isAccessScope } from "../../../domain/authorization/access-scope";
import { AuthorizationPolicy } from "../../../domain/authorization/authorization-policy";
import { GrantedScopes } from "../../../domain/authorization/granted-scopes";
import { PrincipalId } from "../../../domain/authorization/principal-id";

export function parseAuthorizationPolicy(
  serializedPolicy: string,
): AuthorizationPolicy {
  let value: unknown;
  try {
    value = JSON.parse(serializedPolicy);
  } catch {
    throw new Error("Authorization policy must be valid JSON");
  }

  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value) ||
    Object.keys(value).length === 0
  ) {
    throw new Error("Authorization policy must define at least one principal");
  }

  const entries = Object.entries(value).map(([principalId, scopes]) => {
    let principal: PrincipalId;
    try {
      principal = PrincipalId.create(principalId);
    } catch {
      throw new Error("Authorization policy contains an invalid principal");
    }
    if (
      !Array.isArray(scopes) ||
      scopes.length === 0 ||
      !scopes.every(isAccessScope) ||
      new Set(scopes).size !== scopes.length
    ) {
      throw new Error("Authorization policy contains invalid scopes");
    }

    return [principal, new GrantedScopes(scopes)] as const;
  });

  return new AuthorizationPolicy(entries);
}
