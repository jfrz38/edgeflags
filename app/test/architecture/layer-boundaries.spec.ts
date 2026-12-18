import { resolve } from "node:path";
import { projectFiles } from "archunit";
import { describe, expect, it } from "vitest";

const tsconfig = resolve("tsconfig.json");

describe("production layer dependencies", () => {
  it("domain does not depend on application", async () => {
    const rule = projectFiles(tsconfig)
      .inFolder("src/domain/**")
      .shouldNot()
      .dependOnFiles()
      .inFolder("src/application/**");

    await expect(rule.check()).resolves.toEqual([]);
  });

  it("domain does not depend on infrastructure", async () => {
    const rule = projectFiles(tsconfig)
      .inFolder("src/domain/**")
      .shouldNot()
      .dependOnFiles()
      .inFolder("src/infrastructure/**");

    await expect(rule.check()).resolves.toEqual([]);
  });

  it("application does not depend on infrastructure", async () => {
    const rule = projectFiles(tsconfig)
      .inFolder("src/application/**")
      .shouldNot()
      .dependOnFiles()
      .inFolder("src/infrastructure/**");

    await expect(rule.check()).resolves.toEqual([]);
  });
});
