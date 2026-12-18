import { resolve } from "node:path";
import { projectFiles } from "archunit";
import { expect, it } from "vitest";

it("production source has no import cycles", async () => {
  const rule = projectFiles(resolve("tsconfig.json"))
    .inFolder("src/**")
    .should()
    .haveNoCycles();

  await expect(rule.check()).resolves.toEqual([]);
});
