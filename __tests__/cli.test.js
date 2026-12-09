import { test, expect } from "vitest";
import { spawnSync } from "node:child_process";

test("CLI writes errors to stderr and exits with code 1", () => {
  const result = spawnSync(process.execPath, ["./bin/page-loader.js", "invalid-url"], {
    encoding: "utf-8",
  });

  expect(result.status).toBe(1);
  expect(result.stdout).toBe("");
  expect(result.stderr).toContain("Invalid URL");
});

test("CLI exits with code 0 when showing help", () => {
  const result = spawnSync(process.execPath, ["./bin/page-loader.js", "--help"], {
    encoding: "utf-8",
  });

  expect(result.status).toBe(0);
  expect(result.stdout).toContain("Usage: page-loader");
  expect(result.stderr).toBe("");
});
