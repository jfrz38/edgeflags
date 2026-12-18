import { FlagNotFoundError } from "../../domain/flags/errors/flag-not-found-error";
import type { FlagKey } from "../../domain/flags/flag-key";
import type { FlagRepository } from "../../domain/flags/ports/flag-repository";

export class EvaluateFlag {
  constructor(private readonly repository: FlagRepository) {}

  async dispatch(key: FlagKey): Promise<boolean> {
    const flag = await this.repository.find(key);
    if (flag === null) {
      throw new FlagNotFoundError(key.value);
    }

    return flag.enabled;
  }
}
