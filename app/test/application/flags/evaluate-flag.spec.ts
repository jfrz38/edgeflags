import { describe, expect, it } from "vitest";
import { EvaluateFlag } from "../../../src/application/flags/evaluate-flag";
import { FlagNotFoundError } from "../../../src/domain/flags/errors/flag-not-found-error";
import { FlagKey } from "../../../src/domain/flags/flag-key";
import { FakeFlagRepository } from "./support/fake-flag-repository";

describe("EvaluateFlag", () => {
  it.each([true, false])("returns the stored %s value", async (enabled) => {
    const repository = new FakeFlagRepository();
    const key = FlagKey.create("new-checkout");
    await repository.save({ key, enabled });
    const evaluateFlag = new EvaluateFlag(repository);

    await expect(evaluateFlag.dispatch(key)).resolves.toBe(enabled);
  });

  it("rejects an absent flag rather than treating it as disabled", async () => {
    const evaluateFlag = new EvaluateFlag(new FakeFlagRepository());

    await expect(
      evaluateFlag.dispatch(FlagKey.create("absent")),
    ).rejects.toEqual(new FlagNotFoundError("absent"));
  });
});
