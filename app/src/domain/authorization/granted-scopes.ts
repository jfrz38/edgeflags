import { isAccessScope, type AccessScope } from "./access-scope";

export class GrantedScopes {
  readonly #values: ReadonlySet<AccessScope>;

  constructor(scopes: Iterable<AccessScope>) {
    const values = new Set<AccessScope>();
    for (const scope of scopes) {
      if (!isAccessScope(scope) || values.has(scope)) {
        throw new Error("Invalid access scopes");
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
