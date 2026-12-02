import axios from "axios";
import fs from "node:fs/promises";
import path from "node:path";

const pageLoader = (url, outputDir = process.cwd()) => {
  const { host, pathname } = new URL(url);

  const filename = `${host}${pathname}`.replace(/[^a-zA-Z0-9]/g, "-").concat(".html");

  const filepath = path.resolve(outputDir, filename);

  return axios
    .get(url)
    .then((response) => fs.writeFile(filepath, response.data))
    .then(() => filepath);
};

export default pageLoader;
