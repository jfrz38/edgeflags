import type { ClientKind } from "./client-kind";

export type ClientIdentity = Readonly<{
  principalId: string;
  kind: ClientKind;
}>;
