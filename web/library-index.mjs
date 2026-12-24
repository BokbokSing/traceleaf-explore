// Collect public names at build time only. No question or model text is evaluated here.
import { readFileSync, writeFileSync } from "node:fs";
import * as d3 from "d3";
import * as Plot from "@observablehq/plot";

const inventory = {};
for (const [runtime, pkg, api] of [
  ["d3", "d3", d3],
  ["Plot", "@observablehq/plot", Plot],
]) {
  const path = new URL(
    "./node_modules/" + pkg + "/package.json",
    import.meta.url,
  );
  const { version } = JSON.parse(readFileSync(path, "utf8"));
  inventory[runtime] = { version, exports: Object.keys(api).sort() };
}
writeFileSync(
  new URL("./dist/library-index.json", import.meta.url),
  JSON.stringify(inventory),
);
