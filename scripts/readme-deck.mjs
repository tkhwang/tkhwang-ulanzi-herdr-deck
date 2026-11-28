// Bundles scripts/readme-deck.ts (it imports the plugin's TypeScript sources) and runs it.
import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const out = path.join(ROOT, "node_modules/.cache/herdrdeck/readme-deck.mjs");

await build({
  entryPoints: [path.join(ROOT, "scripts/readme-deck.ts")],
  outfile: out,
  bundle: true,
  platform: "node",
  format: "esm",
  external: ["bufferutil", "utf-8-validate"],
  banner: { js: 'import { createRequire as __cr } from "node:module"; const require = __cr(import.meta.url);' },
  logLevel: "warning",
});
execFileSync(process.execPath, [out, ROOT], { stdio: "inherit" });
