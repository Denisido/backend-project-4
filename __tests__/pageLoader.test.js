import { test, expect, beforeEach, afterEach } from "vitest";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import nock from "nock";
import * as cheerio from "cheerio";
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

test("downloads images and updates HTML", async () => {
  const url = "https://ru.hexlet.io/courses";

  const beforeHtml = await fs.readFile(
    new URL("../__fixtures__/before.html", import.meta.url),
    "utf-8",
  );

  const afterHtml = await fs.readFile(
    new URL("../__fixtures__/after.html", import.meta.url),
    "utf-8",
  );

  // Небольшое тестовое PNG-изображение
  const image = Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL/nwAAAABJRU5ErkJggg==",
    "base64",
  );

  const scope = nock("https://ru.hexlet.io")
    .get("/courses")
    .reply(200, beforeHtml)
    .get("/assets/professions/nodejs.png")
    .reply(200, image, { "Content-Type": "image/png" });

  const filepath = await pageLoader(url, outputDir);

  // Проверяем изменённый HTML
  const actualHtml = await fs.readFile(filepath, "utf-8");

  const actual = cheerio.load(actualHtml);
  const expected = cheerio.load(afterHtml);

  expect(actual.html()).toBe(expected.html());

  // Проверяем скачанное изображение
  const imagePath = path.join(
    outputDir,
    "ru-hexlet-io-courses_files",
    "ru-hexlet-io-assets-professions-nodejs.png",
  );

  const downloadedImage = await fs.readFile(imagePath);

  expect(downloadedImage).toEqual(image);
  expect(scope.isDone()).toBe(true);
});

test("downloads multiple images", async () => {
  const url = "https://ru.hexlet.io/courses";

  const html = `
    <html>
      <body>
        <img src="/images/first.png">
        <img src="/images/second.jpg">
      </body>
    </html>
  `;

  const firstImage = Buffer.from("first image");
  const secondImage = Buffer.from("second image");

  const scope = nock("https://ru.hexlet.io")
    .get("/courses")
    .reply(200, html)
    .get("/images/first.png")
    .reply(200, firstImage)
    .get("/images/second.jpg")
    .reply(200, secondImage);

  const filepath = await pageLoader(url, outputDir);

  const assetsDir = path.join(outputDir, "ru-hexlet-io-courses_files");

  const firstPath = path.join(assetsDir, "ru-hexlet-io-images-first.png");
  const secondPath = path.join(assetsDir, "ru-hexlet-io-images-second.jpg");

  expect(await fs.readFile(firstPath)).toEqual(firstImage);
  expect(await fs.readFile(secondPath)).toEqual(secondImage);

  const savedHtml = await fs.readFile(filepath, "utf-8");
  const $ = cheerio.load(savedHtml);

  expect($("img").eq(0).attr("src")).toBe(
    "ru-hexlet-io-courses_files/ru-hexlet-io-images-first.png",
  );

  expect($("img").eq(1).attr("src")).toBe(
    "ru-hexlet-io-courses_files/ru-hexlet-io-images-second.jpg",
  );

  expect(scope.isDone()).toBe(true);
});
