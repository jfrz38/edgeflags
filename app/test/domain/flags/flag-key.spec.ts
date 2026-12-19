import { describe, expect, it } from "vitest";
import { FlagKey } from "../../../src/domain/flags/flag-key";
import { InvalidFlagKeyError } from "../../../src/domain/flags/errors/invalid-flag-key-error";

describe("FlagKey", () => {
  it.each(["a", "new-checkout", "flag-123", "a".repeat(64)])(
    "accepts the valid key %s",
    (value) => {
      expect(FlagKey.create(value).value).toBe(value);
    },
  );

  it.each(["", "New-checkout", "new_checkout", "-flag", "a".repeat(65)])(
    "rejects the invalid key %s",
    (value) => {
      expect(() => FlagKey.create(value)).toThrow(InvalidFlagKeyError);
    },
  );

  it("explains the accepted key format when rejecting a flag key", () => {
    expect(() => FlagKey.create("invalid_key")).toThrow(
      "Flag key must be 1 to 64 lowercase letters, numbers, or hyphens and start with a letter or number",
    );
  });
});
