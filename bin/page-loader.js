#!/usr/bin/env node

import { Command } from "commander";
import pageLoader from "../src/index.js";

const program = new Command();

program
  .name("page-loader")
  .description("Download a web page")
  .version("1.0.0")
  .argument("<url>", "URL of the page")
  .option("-o, --output <dir>", "output directory", process.cwd())
  .action((url, options) => {
    Promise.resolve()
      .then(() => pageLoader(url, options.output))
      .then((filepath) => console.log(filepath))
      .catch((error) => {
        console.error(error.message);
        process.exitCode = 1;
      });
  });

program.parse();
