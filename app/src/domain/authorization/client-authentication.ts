import type { AccessScope } from "./access-scope";
import type { ClientIdentity } from "./client-identity";

export type ClientAuthentication = ClientIdentity &
  Readonly<{
    scopes: ReadonlySet<AccessScope>;
  }>;
