import type { FlagKey } from "../../domain/flags/flag-key";
import type { FlagRepository } from "../../domain/flags/ports/flag-repository";

export class DeleteFlag {
  constructor(private readonly repository: FlagRepository) {}

  async dispatch(key: FlagKey): Promise<void> {
    await this.repository.delete(key);
  }
}
