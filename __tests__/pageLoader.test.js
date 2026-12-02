import { test, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import nock from "nock";

import pageLoader from "../src/index.js";

let outputDir;

beforeEach(async () => {
  outputDir = await fs.mkdtemp(path.join(os.tmpdir(), "page-loader-"));
});

afterEach(async () => {
  await fs.rm(outputDir, { recursive: true, force: true });
});

test("downloads HTML page", async () => {
  const url = "https://ru.hexlet.io/courses";
  const html = "<html><body>Hello Hexlet!</body></html>";

  const scope = nock("https://ru.hexlet.io").get("/courses").reply(200, html);

  const filepath = await pageLoader(url, outputDir);

  const expectedPath = path.join(outputDir, "ru-hexlet-io-courses.html");

  expect(filepath).toBe(expectedPath);
  expect(await fs.readFile(filepath, "utf-8")).toBe(html);
  expect(scope.isDone()).toBe(true);
});

test("rejects when page is not found", async () => {
  const url = "https://ru.hexlet.io/not-found";

  const scope = nock("https://ru.hexlet.io").get("/not-found").reply(404);

  await expect(pageLoader(url, outputDir)).rejects.toThrow();

  expect(scope.isDone()).toBe(true);
});
