import type { ClientAuthentication } from "../../../domain/authorization/client-authentication";

export type AuthenticationOutcome =
  | Readonly<{ status: "missing" }>
  | Readonly<{ status: "rejected" }>
  | Readonly<{ status: "authenticated"; client: ClientAuthentication }>;
