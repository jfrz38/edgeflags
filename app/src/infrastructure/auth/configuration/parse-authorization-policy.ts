import { AuthorizationPolicy } from "../../../domain/authorization/authorization-policy";
import { InvalidGrantedScopesError } from "../../../domain/authorization/errors/invalid-granted-scopes-error";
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
    const principal = PrincipalId.tryCreate(principalId);
    if (principal === null) {
      throw new Error("Authorization policy contains an invalid principal");
    }
    if (!Array.isArray(scopes) || scopes.length === 0) {
      throw new Error("Authorization policy contains invalid scopes");
    }

    try {
      return [principal, new GrantedScopes(scopes)] as const;
    } catch (error) {
      if (error instanceof InvalidGrantedScopesError) {
        throw new Error("Authorization policy contains invalid scopes");
      }
      throw error;
    }
  });

  return new AuthorizationPolicy(entries);
}
