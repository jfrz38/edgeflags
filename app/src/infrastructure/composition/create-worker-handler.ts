import { ResolveClientAuthentication } from "../../application/authorization/resolve-client-authentication";
import { DeleteFlag } from "../../application/flags/delete-flag";
import { EvaluateFlag } from "../../application/flags/evaluate-flag";
import { GetFlag } from "../../application/flags/get-flag";
import { PutFlag } from "../../application/flags/put-flag";
import { CloudflareAccessAssertionVerifier } from "../auth/cloudflare/cloudflare-access-assertion-verifier";
import { CloudflareAccessAuthenticator } from "../auth/cloudflare/cloudflare-access-authenticator";
import { parseAuthorizationPolicy } from "../auth/configuration/parse-authorization-policy";
import { createOperationAuthorizer } from "../http/authorization/create-operation-authorizer";
import { handleDeleteFlag } from "../http/flags/delete-flag-handler";
import { handleEvaluateFlag } from "../http/flags/evaluate-flag-handler";
import { handleGetFlag } from "../http/flags/get-flag-handler";
import { handlePutFlag } from "../http/flags/put-flag-handler";
import { createFlagsRouter } from "../http/routing/create-flags-router";
import { createHttpHandler } from "../http/routing/create-http-handler";
import { KvFlagRepository } from "../persistence/flags/kv/kv-flag-repository";
import type { RuntimeEnv } from "./runtime-env";

export function createWorkerHandler(
  env: RuntimeEnv,
  access: CloudflareAccessContext | undefined,
  assertion: string | null,
) {
  const repository = new KvFlagRepository(env.FLAGS_KV);
  const getFlag = new GetFlag(repository);
  const putFlag = new PutFlag(repository);
  const deleteFlag = new DeleteFlag(repository);
  const evaluateFlag = new EvaluateFlag(repository);

  const authorize = createOperationAuthorizer(async () => {
    if (access === undefined) return { status: "missing" };

    const policy = parseAuthorizationPolicy(env.AUTHORIZATION_POLICY ?? "");
    const authenticator = new CloudflareAccessAuthenticator(
      assertion === null
        ? undefined
        : new CloudflareAccessAssertionVerifier(env.ACCESS_ISSUER ?? ""),
    );
    const identities = await authenticator.authenticate(access, assertion);
    const client = new ResolveClientAuthentication(policy).dispatch(identities);
    return client === null
      ? { status: "rejected" }
      : { status: "authenticated", client };
  }, env.ACCESS_ENFORCEMENT_ENABLED === "true");

  return createHttpHandler(
    createFlagsRouter(
      {
        get: (key) => handleGetFlag(getFlag, key),
        put: (request, key) => handlePutFlag(request, putFlag, key),
        delete: (key) => handleDeleteFlag(deleteFlag, key),
        evaluate: (key) => handleEvaluateFlag(evaluateFlag, key),
      },
      authorize,
    ),
  );
}
