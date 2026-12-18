import { describe, expect, it } from "vitest";
import { GrantedScopes } from "../../../src/domain/authorization/granted-scopes";

describe("GrantedScopes", () => {
  it("checks permissions and exposes copies instead of its internal set", () => {
    const input = ["flags:read"] as Array<"flags:read" | "flags:write">;
    const scopes = new GrantedScopes(input);
    input.push("flags:write");
    const output = scopes.toArray();
    output.push("flags:write");

    expect(scopes.allows("flags:read")).toBe(true);
    expect(scopes.allows("flags:write")).toBe(false);
    expect(scopes.toArray()).toEqual(["flags:read"]);
  });

  it("allows a deny-all grant to be represented", () => {
    expect(new GrantedScopes([]).allows("flags:read")).toBe(false);
  });

  it("rejects duplicated and unknown scopes in any input", () => {
    expect(() => new GrantedScopes(["flags:read", "flags:read"])).toThrow(
      "Invalid access scopes",
    );
    expect(() => new GrantedScopes(["unknown" as "flags:read"])).toThrow(
      "Invalid access scopes",
    );
  });

  it("rejects untyped external input", () => {
    expect(() => new GrantedScopes([null])).toThrow("Invalid access scopes");
  });
});
