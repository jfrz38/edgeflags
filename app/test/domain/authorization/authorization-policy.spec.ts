import { describe, expect, it } from "vitest";
import type { AccessScope } from "../../../src/domain/authorization/access-scope";
import { AuthorizationPolicy } from "../../../src/domain/authorization/authorization-policy";

describe("AuthorizationPolicy", () => {
  it("chooses the first configured identity, not policy insertion order or a union of grants", () => {
    const policy = new AuthorizationPolicy([
      ["user:operator@example.com", new Set(["flags:write"])],
      ["user:person-id", new Set(["flags:read"])],
    ]);

    expect(
      policy.resolve([
        { principalId: "user:person-id", kind: "user" },
        { principalId: "user:operator@example.com", kind: "user" },
      ]),
    ).toEqual({
      principalId: "user:person-id",
      kind: "user",
      scopes: new Set(["flags:read"]),
    });
  });

  it("allows an email fallback when the UUID is not configured", () => {
    const policy = new AuthorizationPolicy([
      ["user:operator@example.com", new Set(["flags:read"])],
    ]);

    expect(
      policy.resolve([
        { principalId: "user:unknown-id", kind: "user" },
        { principalId: "user:operator@example.com", kind: "user" },
      ])?.principalId,
    ).toBe("user:operator@example.com");
  });

  it("rejects unknown principals and empty identity lists", () => {
    const policy = new AuthorizationPolicy([
      ["service:known", new Set(["flags:evaluate"])],
    ]);

    expect(
      policy.resolve([{ principalId: "service:unknown", kind: "service" }]),
    ).toBeNull();
    expect(policy.resolve([])).toBeNull();
  });

  it("isolates grants from later changes to configuration and returned snapshots", () => {
    const scopes = new Set<AccessScope>(["flags:read"]);
    const entries = new Map([["user:person-id", scopes]]);
    const policy = new AuthorizationPolicy(entries);
    const identities = [
      { principalId: "user:person-id", kind: "user" },
    ] as const;
    scopes.add("flags:write");
    entries.clear();
    const first = policy.resolve(identities);
    if (first === null) throw new Error("Expected a configured identity");
    // Even an untyped consumer mutating its snapshot cannot change future grants.
    (first.scopes as Set<AccessScope>).add("flags:evaluate");

    expect(policy.resolve(identities)?.scopes).toEqual(new Set(["flags:read"]));
  });
});
