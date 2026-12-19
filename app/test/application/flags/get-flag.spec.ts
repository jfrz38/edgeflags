import { describe, expect, it } from "vitest";
import { FlagNotFoundError } from "../../../src/domain/flags/errors/flag-not-found-error";
import { GetFlag } from "../../../src/application/flags/get-flag";
import { FlagKey } from "../../../src/domain/flags/flag-key";
import { FakeFlagRepository } from "./support/fake-flag-repository";

describe("GetFlag", () => {
  it("returns an existing flag", async () => {
    const repository = new FakeFlagRepository();
    const key = FlagKey.create("new-checkout");
    await repository.save({ key, enabled: true });

    await expect(new GetFlag(repository).dispatch(key)).resolves.toEqual({
      key,
      enabled: true,
    });
  });

  it("rejects an absent flag", async () => {
    const getFlag = new GetFlag(new FakeFlagRepository());

    await expect(getFlag.dispatch(FlagKey.create("absent"))).rejects.toEqual(
      new FlagNotFoundError("absent"),
    );
  });

  it("identifies the missing flag in the error message", async () => {
    const getFlag = new GetFlag(new FakeFlagRepository());

    await expect(getFlag.dispatch(FlagKey.create("absent"))).rejects.toThrow(
      "Flag 'absent' was not found",
    );
  });
});
