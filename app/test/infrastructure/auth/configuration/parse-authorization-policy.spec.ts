import { describe, expect, it } from "vitest";
import { parseAuthorizationPolicy } from "../../../../src/infrastructure/auth/configuration/parse-authorization-policy";
import { PrincipalId } from "../../../../src/domain/authorization/principal-id";

describe("parseAuthorizationPolicy", () => {
  it("translates configured principals and grants into a provider-independent policy", () => {
    const policy = parseAuthorizationPolicy(
      JSON.stringify({ "service:token-id": ["flags:read", "flags:evaluate"] }),
    );

    expect(
      policy
        .resolve([PrincipalId.create("service:token-id")])
        ?.scopes.toArray(),
    ).toEqual(["flags:read", "flags:evaluate"]);
  });

  it.each([
    ["not-json", "valid JSON"],
    ["{}", "at least one principal"],
    ["null", "at least one principal"],
    ["[]", "at least one principal"],
    [JSON.stringify({ invalid: ["flags:read"] }), "invalid principal"],
    [JSON.stringify({ "audience:test": ["flags:read"] }), "invalid principal"],
    [JSON.stringify({ "user:bad id": ["flags:read"] }), "invalid principal"],
    [JSON.stringify({ "user:test": [] }), "invalid scopes"],
    [JSON.stringify({ "user:test": ["unknown"] }), "invalid scopes"],
    [
      JSON.stringify({ "user:test": ["flags:read", "flags:read"] }),
      "invalid scopes",
    ],
  ])("rejects malformed configuration %s", (policy, message) => {
    expect(() => parseAuthorizationPolicy(policy)).toThrow(message);
  });
});
