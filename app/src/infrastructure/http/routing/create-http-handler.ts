import { errorResponse } from "../responses/error-response";
import { methodNotAllowed } from "../responses/method-not-allowed";
import { handleGetServiceStatus } from "../status/get-service-status-handler";

export function createHttpHandler(
  routeFlags: (request: Request, pathname: string) => Promise<Response | null>,
) {
  return async (request: Request): Promise<Response> => {
    try {
      const { pathname } = new URL(request.url);
      if (pathname === "/") {
        return request.method === "GET"
          ? handleGetServiceStatus()
          : methodNotAllowed("GET");
      }

      return (
        (await routeFlags(request, pathname)) ??
        errorResponse(404, "ROUTE_NOT_FOUND", "Route not found")
      );
    } catch {
      return errorResponse(500, "INTERNAL_ERROR", "An internal error occurred");
    }
  };
}
