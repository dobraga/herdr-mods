import { expect, test } from "bun:test";
import { HEADLESS } from "../src/agents.ts";

test("a prompt starting with a dash does not become an option", () => {
  for (const a of ["claude", "agy"]) {
    const argv = HEADLESS[a].argv("- item\n---", {} as any);
    expect(argv[2].startsWith("-")).toBe(false);
    expect(argv[2]).toContain("- item");
  }
});
