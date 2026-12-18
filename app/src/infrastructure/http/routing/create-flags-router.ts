import type { AccessScope } from "../../../domain/authorization/access-scope";
import { mapExpectedError } from "../flags/map-expected-error";
import { methodNotAllowed } from "../responses/method-not-allowed";
import { matchKeyRoute } from "./match-key-route";

type FlagActions = Readonly<{
  get(key: string): Promise<Response>;
  put(request: Request, key: string): Promise<Response>;
  delete(key: string): Promise<Response>;
  evaluate(key: string): Promise<Response>;
}>;

export function createFlagsRouter(
  actions: FlagActions,
  authorize: (scope: AccessScope) => Promise<Response | null>,
) {
  return async (
    request: Request,
    pathname: string,
  ): Promise<Response | null> => {
    try {
      const flagKey = matchKeyRoute(pathname, "/flags/");
      if (flagKey !== null) {
        switch (request.method) {
          case "GET":
            return (
              (await authorize("flags:read")) ?? (await actions.get(flagKey))
            );
          case "PUT":
            return (
              (await authorize("flags:write")) ??
              (await actions.put(request, flagKey))
            );
          case "DELETE":
            return (
              (await authorize("flags:write")) ??
              (await actions.delete(flagKey))
            );
          default:
            return methodNotAllowed("GET, PUT, DELETE");
        }
      }

      const evaluationKey = matchKeyRoute(pathname, "/evaluate/");
      if (evaluationKey !== null) {
        if (request.method !== "GET") return methodNotAllowed("GET");
        return (
          (await authorize("flags:evaluate")) ??
          (await actions.evaluate(evaluationKey))
        );
      }
      return null;
    } catch (error) {
      return mapExpectedError(error);
    }
  };
}
