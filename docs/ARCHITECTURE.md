# EdgeFlags Architecture

This document describes the implemented core architecture, its planned
evolution, and the constraints that shape it. EdgeFlags currently provides the
boolean feature flag service backed by a local Cloudflare KV binding.

## Status language

The documentation uses the following terms:

- **Current:** present in the repository and verifiable now.
- **Target:** an agreed direction that has not necessarily been implemented.
- **TBD:** a choice that must be investigated before it is accepted.

Technology-specific decisions with meaningful alternatives and consequences are
recorded as [Architecture Decision Records](adr/README.md).

## Architectural drivers

EdgeFlags is designed around these constraints:

- Keep the feature flag domain small enough to expose platform concerns.
- Prefer services and configurations that fit within free tiers.
- Make local workflows and infrastructure reproducible from the repository.
- Treat eventual consistency and provider limits as behavior to measure, not
  implementation details to hide.
- Add complexity only when it supports a stated learning objective.
- Keep the service usable without requiring OpenFeature-specific clients.

## System context

```text
                         +-------------------+
                         |      Client       |
                         +---------+---------+
                                   |
                                   v
                         +-------------------+
                         | Cloudflare edge   |
                         | TLS and platform  |
                         | protections       |
                         +---------+---------+
                                   |
                                   v
                         +-------------------+
                         | TypeScript Worker |
                         | API and evaluation|
                         +---------+---------+
                                   |
                                   v
                         +-------------------+
                         | Cloudflare KV     |
                         | Feature flags     |
                         +-------------------+

                                   |
                                   | telemetry (TBD)
                                   v
                         +-------------------+
                         | Observability     |
                         | free-tier path    |
                         +-------------------+
```

The TypeScript Worker and Cloudflare KV binding are current. Terraform provisions
the development namespace and development delivery applies infrastructure and
deploys the Worker automatically. Cloudflare Access protects development
requests and internal scopes have been validated remotely for Service Auth
clients. An isolated, manually gated production path is implemented but remains
inactive until bootstrap and remote validation. The telemetry path remains
subject to a feasibility experiment.

## Component responsibilities

### Cloudflare edge

Cloudflare terminates requests before they reach the Worker. Platform-native
protections may be used when their behavior and pricing fit the project
constraints.

Rate limiting is a target capability, but its location and mechanism remain TBD
until the abuse-protection phase. Authentication and rate limiting are separate
concerns: an authenticated client can still exceed its allowed request rate.

### TypeScript Worker

The Worker is the application boundary. Its current responsibilities are:

- parse and validate HTTP requests,
- authenticate clients and authorize operations,
- coordinate feature flag persistence,
- evaluate flags,
- map application outcomes to HTTP responses, and
- keep technical failures out of public responses.

Telemetry remains a target capability rather than an implemented responsibility.

Business rules are testable independently from Cloudflare request and storage
APIs. The core is organized into `flags` and `authorization` modules inside
the existing architectural layers. These are cohesive functional modules, not
separately deployed services or independently defined bounded contexts.

The implemented core follows these organization conventions:

- each public class, interface, and independently reusable type has its own file,
- each application use case represents one action and exposes `dispatch`,
- HTTP handlers depend only on the use case needed by their operation, and
- private implementation details remain with the responsibility that owns them.

These conventions favor small, directly named units over service files that
group unrelated operations. The dependency direction remains infrastructure to
application to domain regardless of file size.

### Internal modules and dependency boundaries

```text
app/src/
  domain/
    flags/
      errors/
      ports/flag-repository.ts
      feature-flag.ts
      flag-key.ts
    authorization/
      errors/               # invalid effective scopes
      access-scope.ts
      authorization-policy.ts
      client-authentication.ts
      client-kind.ts
      granted-scopes.ts
      principal-id.ts
  application/
    flags/                  # GetFlag, PutFlag, DeleteFlag, EvaluateFlag
    authorization/          # ResolveClientAuthentication
  infrastructure/
    auth/
      cloudflare/           # identity verification and translation
      configuration/        # serialized authorization policy parsing
    persistence/flags/kv/   # storage format and KV implementation
    http/
      authorization/        # operation protection and HTTP denials
      flags/                # one handler per operation, request adaptation
      responses/            # technical HTTP error responses
      routing/              # global and flag-resource routing
      status/               # public service status
    composition/            # explicit dependency wiring and runtime environment
  index.ts                  # Worker entry point
```

**Domain** owns the flag key invariant, flag model, functional errors,
repository port and provider-independent authorization policy. An interface is
not automatically a port: `FeatureFlag` describes a domain model, whereas
`FlagRepository` describes the storage capability needed by application.
`PrincipalId` is the internal identity representation after provider
verification. It validates `user:` and `service:` identifiers and derives
the client kind from the identifier, so these cannot contradict one another.
`ClientAuthentication` associates that identity with `GrantedScopes`, whose
private permissions cannot be mutated by its consumers. Neither contains
provider claims.

**Application** coordinates use cases. Flag operations depend on the repository
port, not KV. Evaluation reads through that port directly rather than invoking
the public definition-reading use case. `PutFlagResult` remains an application
result because `created` describes the outcome of that operation, not a
property of the flag. `ResolveClientAuthentication.dispatch` resolves verified
candidate identities through the authorization policy.

**Infrastructure** implements the ports and translates external formats. The
Cloudflare authenticator distinguishes absent, invalid, human and service
identities before selecting the authentication path. It returns ordered, valid
internal candidate identifiers without granting permissions. Invalid Access
identities fail closed and cannot fall back to a valid Service Auth assertion;
only an absent Access identity permits assertion-only authentication. A
malformed user UUID can still fall back to a valid verified email. Configuration
parsing turns the serialized policy into a domain policy; JSON shape and
configuration failures stay outside the core. Domain
`PrincipalId` and `GrantedScopes` protect identifier and grant invariants even
when constructed outside configuration parsing. The domain policy rejects
duplicate principal assignments and chooses the first configured candidate
without merging grants from other identities. Grants are immutable to
consumers, including across requests.

The configuration parser retains its existing requirements: a policy must
contain at least one principal, and each assignment must list distinct, known
scopes. Scope validity and uniqueness are enforced by `GrantedScopes` rather
than duplicated in the JSON parser. The domain policy can represent a deny-all configuration (empty policy
or empty grants); whether to permit that configuration in an environment is a
separate operational decision, not a domain invariant.

HTTP authorization checks the required scope before invoking an operation.
The resource router selects an operation and its scope, then authorizes and
executes it once. It delegates to operation handlers; it does not construct use
cases or receive Cloudflare types. Each handler constructs its domain inputs
and maps its output explicitly. Expected flag errors are mapped once around
flag routing; unexpected errors reach the generic outer HTTP boundary.

`index.ts` delegates wiring to `infrastructure/composition`. Composition binds
each operation handler to its own use case and connects the provider adapter,
policy and HTTP authorization. Authentication and policy parsing stay lazy:
the public status route, unknown routes, unsupported methods and disabled
enforcement do not require valid authentication configuration.

### Enforced source boundaries

`make architecture` runs the existing Clean Architecture Highlighter check and
architecture tests against production files in `app/src`. Both the layer gate
and ArchUnitTS check that domain does not depend on application or
infrastructure and that application does not depend on infrastructure.
ArchUnitTS also checks that the `auth`, `http`, and `persistence` infrastructure
modules do not import one another and that production imports contain no
cycles. The use-case tests inspect the five current application use-case
classes and check that `dispatch` is each one's only public method. The Worker
entrypoint and `infrastructure/composition` may compose modules; they are not
subject to the adapter-isolation checks.

The architecture tests do not enforce naming conventions, imports of external
packages or ambient runtime types, or isolation between the cohesive `flags`
and `authorization` functional modules. Tests under `app/test` are excluded
from these source-boundary checks. The pull-request Application job runs
`make architecture` independently of the functional tests. Passing these
checks does not prove authorization correctness; behavior tests protect it.
`make lint` remains the established Biome check, without a second linter.
Tests remain under `app/test/`, reflecting the module and layer paths.

### Error ownership

| Error | Owner | Meaning and HTTP adaptation |
| --- | --- | --- |
| `InvalidFlagKeyError` | `domain/flags/errors` | Invalid flag identifier; mapped to `400 INVALID_FLAG_KEY`. |
| `FlagNotFoundError` | `domain/flags/errors` | Requested flag does not exist; mapped to `404 FLAG_NOT_FOUND`. |
| `InvalidPersistedFlagError` | `infrastructure/persistence/flags/kv` | Corrupt or unsupported stored record; hidden behind `500 INTERNAL_ERROR`. |
| Invalid authorization configuration or unexpected provider failure | Infrastructure | Technical/configuration failure; hidden behind `500 INTERNAL_ERROR`. |

Error placement follows meaning, not the location of the `throw`. A use case
can report a domain failure, and a storage adapter must not turn corrupt JSON
or an unsupported storage version into a client validation failure. There is
no universal domain-error superclass or global bucket for every exception.

### Cloudflare KV

KV is the implemented persistent store for feature flags. It is selected for its
edge-oriented, read-heavy model and as a deliberate opportunity to study
eventual consistency. Local development uses Wrangler-managed local state; the
development remote namespace is managed by Terraform.

KV must not be presented as strongly consistent. Updates can remain stale at
other locations, so experiments will measure propagation and document when this
storage model is unsuitable.

### Observability path

The desired signals are structured logs, traces, and application-level metrics.
The default export path is TBD because Cloudflare plan capabilities and external
service free tiers can change.

The observability phase must revalidate current provider limits before choosing
a path. Grafana Cloud may be used only if a free-tier-compatible integration can
provide the signals needed by the planned experiments.

Initial research recorded during project design found that Cloudflare Workers'
native OpenTelemetry integration exported logs and traces but not Worker or
custom metrics, and that direct export to external destinations was not
available on the Workers Free plan. These are time-sensitive provider
capabilities, not permanent architectural facts. Phase 12 must confirm them
against the current Cloudflare documentation and pricing.

## Feature flag model

The implemented model contains boolean flags:

```json
{
  "key": "new-checkout",
  "enabled": true
}
```

Evaluation is intentionally direct: an existing flag returns its boolean value,
while an absent flag produces a not-found result. Keys contain 1 to 64 lowercase
letters, numbers, or hyphens and start with a letter or number.

Later phases may extend the model with:

- deterministic percentage rollouts,
- evaluation context and targeting rules,
- multiple environments,
- typed values, and
- OpenFeature-compatible resolution details.

An illustrative rollout assignment is:

```text
hash(flag key + stable subject identifier) % 100 < rollout percentage
```

The hash algorithm and compatibility guarantees are TBD until rollout behavior
is designed and tested.

## HTTP API

The implemented surface is:

```http
GET /flags/:key
PUT /flags/:key
DELETE /flags/:key
GET /evaluate/:key
```

The management endpoints create, replace, read, and delete flag definitions.
The evaluation endpoint returns the effective value without exposing storage
details.

Request schemas, responses, status codes, and errors are specified in
[API.md](API.md) and covered by Worker integration tests.

## Storage model

The current implementation uses `KvFlagRepository` to implement the
`domain/flags/ports/FlagRepository` storage boundary consumed by application.
The Worker receives the `FLAGS_KV` binding from its runtime; domain and
application code do not import Cloudflare APIs.

The port exposes `find`, `save` and `delete` as a cohesive collection of flags.
The KV adapter owns all three operations and their common storage format.
There is no inheritance hierarchy or class per persistence operation. If
consumers eventually need independently substitutable capabilities, independent
ports and composition are an option; extending a full repository would not
remove its unwanted capabilities.

The current KV key format is:

```text
flags:{flagKey}
```

Values use a strict versioned representation:

```json
{
  "version": 1,
  "key": "new-checkout",
  "enabled": true
}
```

Malformed data, unsupported versions, unexpected fields, and mismatched embedded
keys are treated as internal storage failures. Environment-aware keys remain a
target for the advanced evaluation phase and will require an explicit
compatibility decision.

KV reads and existence checks are not strongly consistent. The API preserves
the `PUT` distinction between `201 Created` and `200 OK`, but that result depends
on the value visible to the read before the write and is not an atomic global
creation guarantee. A read after a write or delete can also observe stale data
from another location.

Expected consistency experiments include:

- measure propagation after creating or updating a flag,
- observe stale reads from different locations,
- determine whether stale evaluations are acceptable, and
- identify use cases that require a stronger consistency model.

## Security boundaries

Cloudflare Access authenticates human operators and automated clients before
protected requests reach the Worker. Direct Worker invocations expose the
authenticated Access context through `ctx.access`; infrastructure translates
human identity from `getIdentity()` and non-identity Service Auth from the
cryptographically verified `Cf-Access-Jwt-Assertion` into a stable internal
client identity. Verification pins the Access issuer, application audience, and
RS256 algorithm before accepting the assertion's Service Token Client ID.
Cloudflare details do not enter application or domain code.

EdgeFlags owns method-level authorization through `flags:read`, `flags:write`,
and `flags:evaluate`. The environment authorization policy is a Worker secret.
Its representation is parsed by infrastructure and its principal-to-scope
selection belongs to the provider-independent authorization policy.
Missing identity, malformed policy, unknown principals, and insufficient scopes
fail closed. Access Service Tokens provide automation credentials and are
created outside Terraform so their one-time Client Secrets do not enter remote
state. Each automated consumer uses a distinct token and is authorized through
the stable Service Token Client ID exposed by Access; an application audience is
never treated as a client identity.

```text
Client -> Cloudflare Access -> verified internal candidate identities
       -> ResolveClientAuthentication -> AuthorizationPolicy
       -> HTTP scope check -> flag handler -> use case -> repository port -> KV
```

For compatibility, an absent Access context maps to `401 UNAUTHENTICATED`;
an existing context with an unrecognized/unconfigured identity or insufficient
grants maps to `403 FORBIDDEN`. The refactor does not reclassify invalid
assertions or change the public denial contract. Technical verification and
configuration failures remain generic internal errors.

Authentication does not imply ownership. All authorized clients in an
environment operate on its shared flags. Multi-tenancy and per-user KV
namespaces remain non-goals. Rate limits by client or IP and security audit
events belong to later phases.

The protected API is initially server-to-server. Service Token secrets must not
be embedded in browser, mobile, or other publicly distributed clients; those
clients must call through a trusted backend unless a separate public evaluation
contract is designed later.

Secrets must not be committed to the repository. They must also be kept out of
Terraform state where practical.

## OpenFeature interoperability

OpenFeature is an interoperability goal, not a prerequisite for the initial
application. EdgeFlags will first establish its own small evaluation model and
then assess:

- evaluation context,
- typed values,
- resolution details,
- provider responsibilities,
- hooks and events, and
- remote evaluation through OFREP.

The project may implement an OpenFeature provider, OFREP, another compatible
boundary, or document why an option does not fit. Clients should not be forced to
adopt OpenFeature merely to use the base HTTP API.

## Operational signals

Candidate signal names include:

```text
http_requests_total
http_request_duration_seconds
feature_flag_evaluations_total
feature_flag_evaluation_duration_seconds
kv_requests_total
kv_errors_total
authentication_failures_total
authorization_denied_total
rate_limited_requests_total
```

These are signal requirements, not promises about metric names or export
technology. Concrete names and collection mechanisms will be defined after the
free-tier observability path is validated.

## Reliability model

The SRE phase will derive measurable indicators from the signals that are
actually available. Initial candidates are:

```text
availability = successful evaluations / total evaluations

latency compliance = evaluations completed under threshold / total evaluations
```

An availability objective of 99.9% and an objective of 99% of evaluations under
50 ms are illustrative starting points only. They must not become accepted SLOs
until traffic, measurement boundaries, and the free-tier telemetry path make
them meaningful and measurable.

## Non-goals

The architecture is not designed to provide:

- production-grade multi-tenancy,
- high-availability guarantees,
- a general identity platform,
- a management user interface,
- strong consistency over KV, or
- infrastructure without a concrete experiment or learning objective.
