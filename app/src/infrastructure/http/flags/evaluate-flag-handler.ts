import type { EvaluateFlag } from "../../../application/flags/evaluate-flag";
import { parseFlagKey } from "./parse-flag-key";

export async function handleEvaluateFlag(
  evaluateFlag: EvaluateFlag,
  rawKey: string,
): Promise<Response> {
  const key = parseFlagKey(rawKey);
  const value = await evaluateFlag.dispatch(key);
  return Response.json({ key: key.value, value });
}
