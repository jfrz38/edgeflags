import type { ClientKind } from "./client-kind";

const PRINCIPAL_ID_PATTERN = /^(user|service):[^\s:][^\s]*$/;

export class PrincipalId {
  private constructor(readonly value: string) {
    Object.freeze(this);
  }

  get kind(): ClientKind {
    return this.value.startsWith("user:") ? "user" : "service";
  }

  static create(value: string): PrincipalId {
    const principal = PrincipalId.tryCreate(value);
    if (principal === null) {
      throw new Error("Invalid principal ID");
    }
    return principal;
  }

  static from(kind: ClientKind, identifier: string): PrincipalId | null {
    return PrincipalId.tryCreate(`${kind}:${identifier}`);
  }

  private static tryCreate(value: string): PrincipalId | null {
    const match = PRINCIPAL_ID_PATTERN.exec(value);
    if (match === null || match[0] !== value) return null;
    return new PrincipalId(value);
  }

  equals(other: PrincipalId): boolean {
    return this.value === other.value;
  }
}
