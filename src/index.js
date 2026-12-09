import axios from "axios";
import fs from "node:fs/promises";
import path from "node:path";
import * as cheerio from "cheerio";

const pageLoader = (url, outputDir = process.cwd()) => {
  const { host, hostname, pathname } = new URL(url);

  const filename = `${host}${pathname}`.replace(/[^a-zA-Z0-9]/g, "-").concat(".html");

  const filepath = path.resolve(outputDir, filename);
  const assetsDirName = filename.replace(/\.html$/, "_files");
  const assetsDirPath = path.resolve(outputDir, assetsDirName);

  return axios
    .get(url)
    .then((response) => {
      const $ = cheerio.load(response.data);
      const resources = $("img[src], link[href], script[src]").toArray();

      if (resources.length === 0) {
        return fs.writeFile(filepath, response.data);
      }

      return fs
        .mkdir(assetsDirPath, { recursive: true })
        .then(() => {
          const downloads = resources.map((resource) => {
            const attribute = resource.name === "link" ? "href" : "src";
            const resourceUrl = new URL($(resource).attr(attribute), url);

            if (resourceUrl.hostname !== hostname) {
              return Promise.resolve();
            }

            const extension = path.extname(resourceUrl.pathname) || ".html";

            const resourceName =
              `${resourceUrl.host}${resourceUrl.pathname.slice(0, resourceUrl.pathname.length - path.extname(resourceUrl.pathname).length)}`
                .replace(/[^a-zA-Z0-9]/g, "-")
                .concat(extension);

            const resourcePath = path.join(assetsDirPath, resourceName);

            $(resource).attr(attribute, `${assetsDirName}/${resourceName}`);

            return axios
              .get(resourceUrl.href, { responseType: "arraybuffer" })
              .then((resourceResponse) => fs.writeFile(resourcePath, resourceResponse.data));
          });

          return Promise.all(downloads);
        })
        .then(() => fs.writeFile(filepath, $.html()));
    })
    .then(() => filepath);
};

export default pageLoader;
