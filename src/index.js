import axiosDebugLog from "axios-debug-log";
import axios from "axios";
import fs from "node:fs/promises";
import path from "node:path";
import * as cheerio from "cheerio";
import debug from "debug";
import Listr from "listr";

const log = debug("page-loader");

axiosDebugLog.addLogger(axios, debug("axios"));

const pageLoader = (url, outputDir = process.cwd()) => {
  log("Starting download: %s", url);

  const { host, hostname, pathname } = new URL(url);

  const filename = `${host}${pathname}`.replace(/[^a-zA-Z0-9]/g, "-").concat(".html");

  const filepath = path.resolve(outputDir, filename);
  const assetsDirName = filename.replace(/\.html$/, "_files");
  const assetsDirPath = path.resolve(outputDir, assetsDirName);

  return axios
    .get(url, { validateStatus: (status) => status === 200 })
    .then((response) => {
      log("Page loaded successfully: %s", url);

      const $ = cheerio.load(response.data);
      const resources = $("img[src], link[href], script[src]").toArray();

      log("Found %d resources", resources.length);

      if (resources.length === 0) {
        return fs.writeFile(filepath, response.data);
      }

      return fs
        .mkdir(assetsDirPath, { recursive: true })
        .then(() => {
          const downloads = resources
            .map((resource) => {
              const attribute = resource.name === "link" ? "href" : "src";
              const resourceUrl = new URL($(resource).attr(attribute), url);

              if (resourceUrl.hostname !== hostname) {
                return null;
              }

              const extension = path.extname(resourceUrl.pathname) || ".html";

              const resourceName =
                `${resourceUrl.host}${resourceUrl.pathname.slice(0, resourceUrl.pathname.length - path.extname(resourceUrl.pathname).length)}`
                  .replace(/[^a-zA-Z0-9]/g, "-")
                  .concat(extension);

              const resourcePath = path.join(assetsDirPath, resourceName);

              $(resource).attr(attribute, `${assetsDirName}/${resourceName}`);

              return {
                title: `Downloading ${resourceUrl.href}`,
                task: () => {
                  log("Downloading resource: %s", resourceUrl.href);

                  return axios
                    .get(resourceUrl.href, {
                      responseType: "arraybuffer",
                      validateStatus: (status) => status === 200,
                    })
                    .then((resourceResponse) =>
                      fs
                        .writeFile(resourcePath, resourceResponse.data)
                        .then(() => log("Resource saved: %s", resourcePath)),
                    );
                },
              };
            })
            .filter(Boolean);

          return new Listr(downloads, { concurrent: true }).run();
        })
        .then(() => fs.writeFile(filepath, $.html()));
    })
    .then(() => {
      log("Page saved successfully: %s", filepath);
      return filepath;
    })
    .catch((error) => {
      const isFileError = ["EACCES", "EPERM", "ENOENT", "ENOTDIR", "EISDIR"].includes(error.code);

      const resourceUrl = error.config?.url ?? error.path ?? url;

      const message = isFileError
        ? `Failed to save ${resourceUrl}: ${error.message}`
        : `Failed to load ${resourceUrl}: ${error.message}`;

      log("Page loading failed: %s", message);

      throw new Error(message, { cause: error });
    });
};

export default pageLoader;
