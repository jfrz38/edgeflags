import type { GetFlag } from "../../../application/flags/get-flag";
import { parseFlagKey } from "./parse-flag-key";

export async function handleGetFlag(
  getFlag: GetFlag,
  rawKey: string,
): Promise<Response> {
  const flag = await getFlag.dispatch(parseFlagKey(rawKey));
  return Response.json({ key: flag.key.value, enabled: flag.enabled });
}
