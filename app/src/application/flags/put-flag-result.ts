import type { FeatureFlag } from "../../domain/flags/feature-flag";

export interface PutFlagResult {
  readonly flag: FeatureFlag;
  readonly created: boolean;
}
