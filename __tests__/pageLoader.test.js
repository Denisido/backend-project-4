import { test, expect, beforeEach, afterEach, vi } from "vitest";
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
  const image = await fs.readFile(new URL("../__fixtures__/test.png", import.meta.url));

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

test("downloads local CSS and JS resources", async () => {
  const url = "https://ru.hexlet.io/courses";

  const html = `
    <!DOCTYPE html>
    <html lang="ru">
      <head>
        <link rel="stylesheet" href="https://cdn2.hexlet.io/assets/menu.css">
        <link rel="stylesheet" href="/assets/application.css">
        <link href="/courses" rel="canonical">
      </head>
      <body>
        <script src="https://js.stripe.com/v3/"></script>
        <script src="https://ru.hexlet.io/packs/js/runtime.js"></script>
      </body>
    </html>
  `;

  const css = "body { color: red; }";
  const js = "console.log('Hello Hexlet');";
  const coursesHtml = "<html>Courses</html>";

  const scope = nock("https://ru.hexlet.io")
    .get("/courses")
    .reply(200, html)
    .get("/assets/application.css")
    .reply(200, css)
    .get("/packs/js/runtime.js")
    .reply(200, js)
    .get("/courses")
    .reply(200, coursesHtml);

  const filepath = await pageLoader(url, outputDir);

  const assetsDir = path.join(outputDir, "ru-hexlet-io-courses_files");

  // Проверяем содержимое скачанных файлов
  expect(
    await fs.readFile(path.join(assetsDir, "ru-hexlet-io-assets-application.css"), "utf-8"),
  ).toBe(css);

  expect(await fs.readFile(path.join(assetsDir, "ru-hexlet-io-packs-js-runtime.js"), "utf-8")).toBe(
    js,
  );

  expect(await fs.readFile(path.join(assetsDir, "ru-hexlet-io-courses.html"), "utf-8")).toBe(
    coursesHtml,
  );

  // Проверяем ссылки в сохранённом HTML
  const savedHtml = await fs.readFile(filepath, "utf-8");
  const $ = cheerio.load(savedHtml);

  expect($('link[href="/assets/application.css"]').length).toBe(0);

  expect($('link[rel="stylesheet"]').eq(1).attr("href")).toBe(
    "ru-hexlet-io-courses_files/ru-hexlet-io-assets-application.css",
  );

  expect($('link[rel="canonical"]').attr("href")).toBe(
    "ru-hexlet-io-courses_files/ru-hexlet-io-courses.html",
  );

  expect($("script").eq(1).attr("src")).toBe(
    "ru-hexlet-io-courses_files/ru-hexlet-io-packs-js-runtime.js",
  );

  // Внешние ресурсы не должны изменяться
  expect($('link[rel="stylesheet"]').eq(0).attr("href")).toBe(
    "https://cdn2.hexlet.io/assets/menu.css",
  );

  expect($("script").eq(0).attr("src")).toBe("https://js.stripe.com/v3/");

  expect(scope.isDone()).toBe(true);
});

test("rejects when resource is not found", async () => {
  const url = "https://ru.hexlet.io/courses";

  const html = `
    <html>
      <body>
        <img src="/images/missing.png">
      </body>
    </html>
  `;

  const scope = nock("https://ru.hexlet.io")
    .get("/courses")
    .reply(200, html)
    .get("/images/missing.png")
    .reply(404);

  await expect(pageLoader(url, outputDir)).rejects.toThrow(
    "Failed to load https://ru.hexlet.io/images/missing.png",
  );

  expect(scope.isDone()).toBe(true);
});

test("rejects when output directory does not exist", async () => {
  const url = "https://ru.hexlet.io/courses";
  const html = "<html><body>Hello Hexlet!</body></html>";

  const missingDir = path.join(outputDir, "missing");

  const scope = nock("https://ru.hexlet.io").get("/courses").reply(200, html);

  await expect(pageLoader(url, missingDir)).rejects.toThrow("ENOENT");

  expect(scope.isDone()).toBe(true);
});

test("rejects when network connection fails", async () => {
  const url = "https://ru.hexlet.io/courses";

  const scope = nock("https://ru.hexlet.io")
    .get("/courses")
    .replyWithError("Network connection failed");

  await expect(pageLoader(url, outputDir)).rejects.toThrow("Network connection failed");

  expect(scope.isDone()).toBe(true);
});

test("rejects when output path is a file", async () => {
  const url = "https://ru.hexlet.io/courses";
  const html = "<html><body>Hello Hexlet!</body></html>";

  const invalidDir = path.join(outputDir, "output.txt");

  await fs.writeFile(invalidDir, "This is a file");

  const scope = nock("https://ru.hexlet.io").get("/courses").reply(200, html);

  await expect(pageLoader(url, invalidDir)).rejects.toThrow();

  expect(scope.isDone()).toBe(true);
});

test("rejects when file access is denied", async () => {
  const url = "https://ru.hexlet.io/courses";
  const html = "<html><body>Hello Hexlet!</body></html>";

  const scope = nock("https://ru.hexlet.io").get("/courses").reply(200, html);

  const error = new Error("Permission denied");
  error.code = "EACCES";

  const spy = vi.spyOn(fs, "writeFile").mockRejectedValueOnce(error);

  try {
    await expect(pageLoader(url, outputDir)).rejects.toThrow("Failed to save");

    expect(scope.isDone()).toBe(true);
  } finally {
    spy.mockRestore();
  }
});

test("rejects when server returns HTTP 204", async () => {
  const url = "https://ru.hexlet.io/courses";

  const scope = nock("https://ru.hexlet.io").get("/courses").reply(204);

  await expect(pageLoader(url, outputDir)).rejects.toThrow();

  expect(scope.isDone()).toBe(true);
});

test("rejects when resource returns HTTP 204", async () => {
  const url = "https://ru.hexlet.io/courses";
  const html = '<html><body><img src="/images/logo.png"></body></html>';

  const scope = nock("https://ru.hexlet.io")
    .get("/courses")
    .reply(200, html)
    .get("/images/logo.png")
    .reply(204);

  await expect(pageLoader(url, outputDir)).rejects.toThrow(
    "Failed to load https://ru.hexlet.io/images/logo.png",
  );

  expect(scope.isDone()).toBe(true);
});
