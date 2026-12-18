import { createWorkerHandler } from "./infrastructure/composition/create-worker-handler";
import type { RuntimeEnv } from "./infrastructure/composition/runtime-env";

export default {
  fetch(request, env, ctx): Promise<Response> {
    const handleRequest = createWorkerHandler(
      env,
      ctx.access,
      request.headers.get("Cf-Access-Jwt-Assertion"),
    );

    return handleRequest(request);
  },
} satisfies ExportedHandler<RuntimeEnv>;
