import type { AccessScope } from "../../../domain/authorization/access-scope";
import { errorResponse } from "../responses/error-response";
import type { AuthenticationOutcome } from "./authentication-outcome";

export function createOperationAuthorizer(
  authenticate: () => Promise<AuthenticationOutcome>,
  securityEnabled = true,
) {
  return async (requiredScope: AccessScope): Promise<Response | null> => {
    if (!securityEnabled) return null;

    const outcome = await authenticate();
    if (outcome.status === "missing") {
      return errorResponse(401, "UNAUTHENTICATED", "Authentication required");
    }
    if (
      outcome.status === "rejected" ||
      !outcome.client.scopes.allows(requiredScope)
    ) {
      return errorResponse(403, "FORBIDDEN", "Insufficient permission");
    }
    return null;
  };
}
