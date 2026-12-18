import type { FeatureFlag } from "../../domain/flags/feature-flag";
import type { FlagKey } from "../../domain/flags/flag-key";
import type { FlagRepository } from "../../domain/flags/ports/flag-repository";
import type { PutFlagResult } from "./put-flag-result";

export class PutFlag {
  constructor(private readonly repository: FlagRepository) {}

  async dispatch(key: FlagKey, enabled: boolean): Promise<PutFlagResult> {
    const created = (await this.repository.find(key)) === null;
    const flag: FeatureFlag = { key, enabled };

    await this.repository.save(flag);

    return { flag, created };
  }
}
