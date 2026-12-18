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

type Operation = Readonly<{
  scope: AccessScope;
  handle(request: Request, key: string): Promise<Response>;
}>;

export function createFlagsRouter(
  actions: FlagActions,
  authorize: (scope: AccessScope) => Promise<Response | null>,
) {
  const flagOperations = new Map<string, Operation>([
    [
      "GET",
      { scope: "flags:read", handle: (_request, key) => actions.get(key) },
    ],
    [
      "PUT",
      {
        scope: "flags:write",
        handle: (request, key) => actions.put(request, key),
      },
    ],
    [
      "DELETE",
      { scope: "flags:write", handle: (_request, key) => actions.delete(key) },
    ],
  ]);
  const evaluationOperations = new Map<string, Operation>([
    [
      "GET",
      {
        scope: "flags:evaluate",
        handle: (_request, key) => actions.evaluate(key),
      },
    ],
  ]);

  return async (
    request: Request,
    pathname: string,
  ): Promise<Response | null> => {
    try {
      const flagKey = matchKeyRoute(pathname, "/flags/");
      if (flagKey !== null) {
        return await executeOperation(
          flagOperations,
          "GET, PUT, DELETE",
          request,
          flagKey,
          authorize,
        );
      }

      const evaluationKey = matchKeyRoute(pathname, "/evaluate/");
      if (evaluationKey !== null) {
        return await executeOperation(
          evaluationOperations,
          "GET",
          request,
          evaluationKey,
          authorize,
        );
      }
      return null;
    } catch (error) {
      return mapExpectedError(error);
    }
  };
}

async function executeOperation(
  operations: ReadonlyMap<string, Operation>,
  allowedMethods: string,
  request: Request,
  key: string,
  authorize: (scope: AccessScope) => Promise<Response | null>,
): Promise<Response> {
  const operation = operations.get(request.method);
  if (operation === undefined) return methodNotAllowed(allowedMethods);

  const denial = await authorize(operation.scope);
  return denial ?? (await operation.handle(request, key));
}
