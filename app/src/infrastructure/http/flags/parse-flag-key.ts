import { FlagKey } from "../../../domain/flags/flag-key";
import { InvalidFlagKeyError } from "../../../domain/flags/errors/invalid-flag-key-error";

export function parseFlagKey(rawKey: string): FlagKey {
  let decodedKey: string;
  try {
    decodedKey = decodeURIComponent(rawKey);
  } catch (error) {
    if (error instanceof URIError) throw new InvalidFlagKeyError();
    throw error;
  }
  return FlagKey.create(decodedKey);
}
