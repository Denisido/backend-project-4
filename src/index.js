import axios from "axios";
import fs from "node:fs/promises";
import path from "node:path";
import * as cheerio from "cheerio";

const pageLoader = (url, outputDir = process.cwd()) => {
  const { host, pathname } = new URL(url);

  const filename = `${host}${pathname}`.replace(/[^a-zA-Z0-9]/g, "-").concat(".html");

  const filepath = path.resolve(outputDir, filename);
  const assetsDirName = filename.replace(/\.html$/, "_files");
  const assetsDirPath = path.resolve(outputDir, assetsDirName);

  return axios
    .get(url)
    .then((response) => {
      const $ = cheerio.load(response.data);
      const images = $("img[src]").toArray();

      if (images.length === 0) {
        return fs.writeFile(filepath, response.data);
      }

      return fs
        .mkdir(assetsDirPath, { recursive: true })
        .then(() => {
          const downloads = images.map((image) => {
            const src = $(image).attr("src");
            const imageUrl = new URL(src, url);

            const extension = path.extname(imageUrl.pathname);
            const imageName = `${imageUrl.host}${imageUrl.pathname.slice(0, -extension.length)}`
              .replace(/[^a-zA-Z0-9]/g, "-")
              .concat(extension);

            const imagePath = path.join(assetsDirPath, imageName);

            $(image).attr("src", `${assetsDirName}/${imageName}`);

            return axios
              .get(imageUrl.href, { responseType: "arraybuffer" })
              .then((imageResponse) => fs.writeFile(imagePath, imageResponse.data));
          });

          return Promise.all(downloads);
        })
        .then(() => fs.writeFile(filepath, $.html()));
    })
    .then(() => filepath);
};

export default pageLoader;
