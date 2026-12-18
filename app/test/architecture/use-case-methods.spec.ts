import { resolve } from "node:path";
import {
  isClassDeclaration,
  isMethodDeclaration,
  SyntaxKind,
} from "typescript/unstable/ast";
import { API, type Project, type Snapshot } from "typescript/unstable/sync";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

let api: API;
let snapshot: Snapshot;
let project: Project;

beforeAll(() => {
  api = new API();
  snapshot = api.updateSnapshot({ openProjects: [resolve("tsconfig.json")] });
  const configuredProject = snapshot.getProject(resolve("tsconfig.json"));
  if (!configuredProject) throw new Error("Application project not found");
  project = configuredProject;
});

afterAll(() => {
  snapshot?.dispose();
  api?.close();
});

function expectOnlyDispatch(file: string, className: string): void {
  const source = project.program.getSourceFile(resolve(file));
  if (!source) throw new Error(`Production source not found: ${file}`);
  const classes = source.statements.filter(isClassDeclaration);
  expect(classes.map((declaration) => declaration.name?.text)).toEqual([
    className,
  ]);

  const publicMethods = classes[0].members
    .filter(isMethodDeclaration)
    .filter((method) => {
      return (
        !method.modifiers?.some(
          (modifier) =>
            modifier.kind === SyntaxKind.PrivateKeyword ||
            modifier.kind === SyntaxKind.ProtectedKeyword ||
            modifier.kind === SyntaxKind.StaticKeyword,
        ) && method.name.kind !== SyntaxKind.PrivateIdentifier
      );
    })
    .map((method) => method.name.getText(source));

  expect(publicMethods).toEqual(["dispatch"]);
}

describe("production application use cases", () => {
  it("GetFlag exposes only dispatch", () => {
    expectOnlyDispatch("src/application/flags/get-flag.ts", "GetFlag");
  });

  it("PutFlag exposes only dispatch", () => {
    expectOnlyDispatch("src/application/flags/put-flag.ts", "PutFlag");
  });

  it("DeleteFlag exposes only dispatch", () => {
    expectOnlyDispatch("src/application/flags/delete-flag.ts", "DeleteFlag");
  });

  it("EvaluateFlag exposes only dispatch", () => {
    expectOnlyDispatch(
      "src/application/flags/evaluate-flag.ts",
      "EvaluateFlag",
    );
  });

  it("ResolveClientAuthentication exposes only dispatch", () => {
    expectOnlyDispatch(
      "src/application/authorization/resolve-client-authentication.ts",
      "ResolveClientAuthentication",
    );
  });
});
