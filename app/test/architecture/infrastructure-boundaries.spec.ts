import { resolve } from "node:path";
import { projectFiles } from "archunit";
import { describe, expect, it } from "vitest";

const tsconfig = resolve("tsconfig.json");

describe("production infrastructure modules", () => {
  it("auth does not depend on http", async () => {
    const rule = projectFiles(tsconfig)
      .inFolder("src/infrastructure/auth/**")
      .shouldNot()
      .dependOnFiles()
      .inFolder("src/infrastructure/http/**");

    await expect(rule.check()).resolves.toEqual([]);
  });

  it("auth does not depend on persistence", async () => {
    const rule = projectFiles(tsconfig)
      .inFolder("src/infrastructure/auth/**")
      .shouldNot()
      .dependOnFiles()
      .inFolder("src/infrastructure/persistence/**");

    await expect(rule.check()).resolves.toEqual([]);
  });

  it("http does not depend on auth", async () => {
    const rule = projectFiles(tsconfig)
      .inFolder("src/infrastructure/http/**")
      .shouldNot()
      .dependOnFiles()
      .inFolder("src/infrastructure/auth/**");

    await expect(rule.check()).resolves.toEqual([]);
  });

  it("http does not depend on persistence", async () => {
    const rule = projectFiles(tsconfig)
      .inFolder("src/infrastructure/http/**")
      .shouldNot()
      .dependOnFiles()
      .inFolder("src/infrastructure/persistence/**");

    await expect(rule.check()).resolves.toEqual([]);
  });

  it("persistence does not depend on auth", async () => {
    const rule = projectFiles(tsconfig)
      .inFolder("src/infrastructure/persistence/**")
      .shouldNot()
      .dependOnFiles()
      .inFolder("src/infrastructure/auth/**");

    await expect(rule.check()).resolves.toEqual([]);
  });

  it("persistence does not depend on http", async () => {
    const rule = projectFiles(tsconfig)
      .inFolder("src/infrastructure/persistence/**")
      .shouldNot()
      .dependOnFiles()
      .inFolder("src/infrastructure/http/**");

    await expect(rule.check()).resolves.toEqual([]);
  });
});
