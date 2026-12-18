export class InvalidGrantedScopesError extends Error {
  constructor() {
    super("Invalid access scopes");
    this.name = "InvalidGrantedScopesError";
  }
}
