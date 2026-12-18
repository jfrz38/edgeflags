import { describe, expect, it } from "vitest";
import { AuthorizationPolicy } from "../../../src/domain/authorization/authorization-policy";
import { GrantedScopes } from "../../../src/domain/authorization/granted-scopes";
import { PrincipalId } from "../../../src/domain/authorization/principal-id";

describe("AuthorizationPolicy", () => {
  it("chooses the first configured identity, not policy insertion order or a union of grants", () => {
    const policy = new AuthorizationPolicy([
      [
        PrincipalId.create("user:operator@example.com"),
        new GrantedScopes(["flags:write"]),
      ],
      [PrincipalId.create("user:person-id"), new GrantedScopes(["flags:read"])],
    ]);

    const result = policy.resolve([
      PrincipalId.create("user:person-id"),
      PrincipalId.create("user:operator@example.com"),
    ]);

    expect(result?.principalId.value).toBe("user:person-id");
    expect(result?.scopes.toArray()).toEqual(["flags:read"]);
    expect(result?.scopes.allows("flags:write")).toBe(false);
    expect(Object.isFrozen(result)).toBe(true);
  });

  it("allows an email fallback when the UUID is not configured", () => {
    const policy = new AuthorizationPolicy([
      [
        PrincipalId.create("user:operator@example.com"),
        new GrantedScopes(["flags:read"]),
      ],
    ]);

    expect(
      policy.resolve([
        PrincipalId.create("user:unknown-id"),
        PrincipalId.create("user:operator@example.com"),
      ])?.principalId.value,
    ).toBe("user:operator@example.com");
  });

  it("rejects unknown principals and empty identity lists", () => {
    const policy = new AuthorizationPolicy([
      [
        PrincipalId.create("service:known"),
        new GrantedScopes(["flags:evaluate"]),
      ],
    ]);

    expect(policy.resolve([PrincipalId.create("service:unknown")])).toBeNull();
    expect(policy.resolve([])).toBeNull();
  });

  it("rejects duplicate principal IDs instead of silently overriding grants", () => {
    expect(
      () =>
        new AuthorizationPolicy([
          [PrincipalId.create("user:test"), new GrantedScopes(["flags:read"])],
          [PrincipalId.create("user:test"), new GrantedScopes(["flags:write"])],
        ]),
    ).toThrow("Duplicate principal ID");
  });

  it("permits an empty policy and an explicit deny-all grant internally", () => {
    expect(
      new AuthorizationPolicy([]).resolve([PrincipalId.create("user:test")]),
    ).toBeNull();

    const policy = new AuthorizationPolicy([
      [PrincipalId.create("user:test"), new GrantedScopes([])],
    ]);
    expect(
      policy
        .resolve([PrincipalId.create("user:test")])
        ?.scopes.allows("flags:read"),
    ).toBe(false);
  });

  it("does not grant a scope added to an external copy after policy construction", () => {
    const configuredScopes = ["flags:read"] as Array<
      "flags:read" | "flags:write"
    >;
    const policy = new AuthorizationPolicy([
      [PrincipalId.create("user:test"), new GrantedScopes(configuredScopes)],
    ]);
    configuredScopes.push("flags:write");

    expect(
      policy
        .resolve([PrincipalId.create("user:test")])
        ?.scopes.allows("flags:write"),
    ).toBe(false);
  });
});
