import { isAccessScope, type AccessScope } from "./access-scope";
import { InvalidGrantedScopesError } from "./errors/invalid-granted-scopes-error";

export class GrantedScopes {
  readonly #values: ReadonlySet<AccessScope>;

  constructor(scopes: Iterable<unknown>) {
    const values = new Set<AccessScope>();
    for (const scope of scopes) {
      if (!isAccessScope(scope) || values.has(scope)) {
        throw new InvalidGrantedScopesError();
      }
      values.add(scope);
    }
    this.#values = values;
  }

  allows(scope: AccessScope): boolean {
    return this.#values.has(scope);
  }

  toArray(): AccessScope[] {
    return [...this.#values];
  }
}
