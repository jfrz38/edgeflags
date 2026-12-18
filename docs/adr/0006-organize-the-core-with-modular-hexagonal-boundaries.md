# ADR 0006: Organize the core with modular hexagonal boundaries

- **Status:** Accepted
- **Date:** 2026-12-18

## Context

EdgeFlags is a learning project whose internal structure should make
responsibilities explicit. The original code already pointed dependencies
inward, but application mixed use cases, the repository contract, functional
errors and identity types. HTTP files were flat, the router accepted a
Cloudflare context, and the Cloudflare authenticator both verified identity and
selected locally configured permissions.

This made it harder to distinguish a domain concept from a use-case result,
a port from its adapter, and provider verification from authorization policy.
The objective is to teach those distinctions without changing the API,
security decisions, storage format or consistency guarantees.

## Decision

Keep the top-level domain, application and infrastructure layers. Group core
code into `flags` and `authorization` modules within those layers. Do not
introduce independent bounded contexts or services.

Put `FlagRepository` in `domain/flags/ports` and its KV implementation in
`infrastructure/persistence/flags/kv`. Keep `find`, `save` and `delete` on one
cohesive port and one adapter. Preserve shared mapping and storage details
inside that adapter rather than creating a hierarchy of per-operation classes.

Group functional flag errors in `domain/flags/errors`.
`InvalidPersistedFlagError` stays with KV because corrupt or unsupported
storage is a technical failure, not a business rejection. `PutFlagResult`
stays in application because it describes an operation result.

Keep each use case focused on one action, exposing `dispatch`. Evaluation
depends on the repository port rather than the definition-reading use case.
Do not introduce a domain service merely to share a short absence check.

Separate the security flow:

1. Cloudflare infrastructure verifies and translates identity into ordered
   internal candidates, preserving existing precedence and consistency checks.
2. Configuration infrastructure parses the serialized policy.
3. `ResolveClientAuthentication` invokes the domain policy to select the first
   authorized identity and return effective scopes.
4. HTTP checks the operation scope before invoking a flag handler.

Keep provider types outside application, domain and HTTP routing. Keep
authentication lazy so public and unmatched routes do not need security
configuration. Preserve all existing 401/403 decisions.

Group HTTP by responsibility, with global/resource routing, authorization,
flag handlers, shared technical responses and public status. Centralize
functional error translation around flag routing and technical fallback at
the outer HTTP boundary.

Keep `index.ts` thin and wire dependencies explicitly in infrastructure
composition. No dependency-injection container, service locator, new framework,
DAO, event system or CQRS is introduced.

Keep the established Biome linter and separate architecture CLI gate in CI.
This intentionally retains the project's tooling rather than introducing
ESLint solely to satisfy the default preference in the hexagonal skill.

## Alternatives considered

### Functional modules above layers

`flags/{domain,application,infrastructure}` gives each module a complete
vertical slice. This is valid, but retaining layers above modules follows the
chosen organization and keeps the existing dependency vocabulary visible.

### Move every interface and error into domain

Rejected: declaration syntax does not determine architectural ownership.
Application results belong to application, and private provider contracts and
technical failures belong to infrastructure.

### Repository superclass with operation subclasses

Rejected: extending a full repository inherits its capabilities rather than
segregating them. It also ties operation implementations to a common base.
If independent capabilities become useful, independent interfaces implemented
through composition are a better alternative.

### Separate read, save and delete ports now

This would expose narrower contracts to consumers, but there is currently one
cohesive flag collection and adapter. The decision is to keep that contract
together; it does not preclude future segregation for a concrete consumer need.

### Leave permission selection in the Cloudflare authenticator

Rejected: permission policy belongs to EdgeFlags and must remain independently
testable and reusable with another trusted identity provider.

## Consequences

### Positive

- Domain, application results, ports and adapters have visible ownership.
- Provider verification and local authorization can be tested independently.
- HTTP routing does not depend on Cloudflare types or construct use cases.
- Adding another entry point does not require reusing HTTP objects in the core.
- Public errors remain distinct from storage and configuration failures.
- Existing HTTP, storage and configuration contracts require no migration.

### Negative

- The security flow has more named units and explicit wiring.
- Layer-first modules spread a functional change across several directories.
- Some short absence checks are intentionally repeated between use cases.
- A unified repository exposes more methods than individual read/delete
  consumers use.
- Layer checks do not prove functional-module isolation or runtime correctness.

## Validation

Cover domain policy selection and snapshot isolation, application outcomes,
provider identity translation, policy parsing, HTTP denials before actions,
public routes without authentication and the complete Worker lifecycle.
Retain KV integration tests and generated infrastructure-binding checks.

Run the existing `make architecture`, `make format-check`, `make lint`,
`make typecheck`, `make test` and `make worker-infra-test` gates.

This decision refines the internal implementation of
[ADR 0005](0005-delegate-authentication-to-cloudflare-access.md); it does not
replace its provider, security policy or credential-management decisions.
