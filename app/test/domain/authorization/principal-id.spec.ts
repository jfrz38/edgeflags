import { describe, expect, it } from "vitest";
import { PrincipalId } from "../../../src/domain/authorization/principal-id";

describe("PrincipalId", () => {
  it.each([
    ["user:person-id", "user"],
    ["user:operator@example.com", "user"],
    ["service:token-id", "service"],
    ["service:client:secondary", "service"],
  ] as const)("derives %s as a %s identity", (value, kind) => {
    const principal = PrincipalId.create(value);

    expect(principal.value).toBe(value);
    expect(principal.kind).toBe(kind);
    expect(principal.equals(PrincipalId.create(value))).toBe(true);
    expect(
      principal.equals(
        PrincipalId.create(
          kind === "user" ? "service:token-id" : "user:person-id",
        ),
      ),
    ).toBe(false);
  });

  it.each([
    "",
    "user:",
    "service: ",
    "other:id",
    "prefixuser:id",
    "user:bad id",
    "service::id",
    "user:id\n",
  ])("rejects an invalid principal %s", (value) => {
    expect(() => PrincipalId.create(value)).toThrow("Invalid principal ID");
  });

  it("constructs provider identities only when their external identifier is valid", () => {
    expect(PrincipalId.from("user", "person-id")).toEqual(
      PrincipalId.create("user:person-id"),
    );
    expect(PrincipalId.from("service", "bad id")).toBeNull();
    expect(PrincipalId.from("user", "")).toBeNull();
  });

  it("distinguishes an invalid full identifier without exceptions", () => {
    expect(PrincipalId.tryCreate("user:person-id")).toEqual(
      PrincipalId.create("user:person-id"),
    );
    expect(PrincipalId.tryCreate("unknown:person-id")).toBeNull();
  });

  it("does not allow a caller to change the value or derived kind", () => {
    const principal = PrincipalId.create("user:person-id");

    expect(() =>
      Object.assign(principal, { value: "service:token-id", kind: "service" }),
    ).toThrow();
    expect(principal.value).toBe("user:person-id");
    expect(principal.kind).toBe("user");
  });
});
