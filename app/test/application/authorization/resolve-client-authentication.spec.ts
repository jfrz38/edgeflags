import { describe, expect, it } from "vitest";
import { ResolveClientAuthentication } from "../../../src/application/authorization/resolve-client-authentication";
import { AuthorizationPolicy } from "../../../src/domain/authorization/authorization-policy";

describe("ResolveClientAuthentication", () => {
  it("returns an internal snapshot for an authorized service", () => {
    const resolve = new ResolveClientAuthentication(
      new AuthorizationPolicy([
        ["service:token-id", new Set(["flags:evaluate"])],
      ]),
    );

    expect(
      resolve.dispatch([{ principalId: "service:token-id", kind: "service" }]),
    ).toEqual({
      principalId: "service:token-id",
      kind: "service",
      scopes: new Set(["flags:evaluate"]),
    });
  });

  it("does not grant access to an unconfigured identity", () => {
    const resolve = new ResolveClientAuthentication(
      new AuthorizationPolicy([]),
    );

    expect(
      resolve.dispatch([{ principalId: "user:unmapped", kind: "user" }]),
    ).toBeNull();
  });
});
