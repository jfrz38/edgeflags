import { resolve } from "node:path";
import { projectFiles } from "archunit";
import { describe, expect, it } from "vitest";

const tsconfig = resolve("tsconfig.json");
const modules = ["auth", "http", "persistence"] as const;

describe("production infrastructure modules", () => {
  for (const source of modules) {
    for (const target of modules) {
      if (source === target) continue;

      it(`${source} does not depend on ${target}`, async () => {
        const rule = projectFiles(tsconfig)
          .inFolder(`src/infrastructure/${source}/**`)
          .shouldNot()
          .dependOnFiles()
          .inFolder(`src/infrastructure/${target}/**`);

        await expect(rule.check()).resolves.toEqual([]);
      });
    }
  }
});
