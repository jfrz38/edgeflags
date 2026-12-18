import { describe, expect, it } from "vitest";
import { ResolveClientAuthentication } from "../../../src/application/authorization/resolve-client-authentication";
import { AuthorizationPolicy } from "../../../src/domain/authorization/authorization-policy";
import { GrantedScopes } from "../../../src/domain/authorization/granted-scopes";
import { PrincipalId } from "../../../src/domain/authorization/principal-id";

describe("ResolveClientAuthentication", () => {
  it("returns an internal snapshot for an authorized service", () => {
    const resolve = new ResolveClientAuthentication(
      new AuthorizationPolicy([
        [
          PrincipalId.create("service:token-id"),
          new GrantedScopes(["flags:evaluate"]),
        ],
      ]),
    );

    expect(
      resolve
        .dispatch([PrincipalId.create("service:token-id")])
        ?.scopes.allows("flags:evaluate"),
    ).toBe(true);
  });

  it("does not grant access to an unconfigured identity", () => {
    const resolve = new ResolveClientAuthentication(
      new AuthorizationPolicy([]),
    );

    expect(resolve.dispatch([PrincipalId.create("user:unmapped")])).toBeNull();
  });
});
