import type { DeleteFlag } from "../../../application/flags/delete-flag";
import { parseFlagKey } from "./parse-flag-key";

export async function handleDeleteFlag(
  deleteFlag: DeleteFlag,
  rawKey: string,
): Promise<Response> {
  await deleteFlag.dispatch(parseFlagKey(rawKey));
  return new Response(null, { status: 204 });
}
