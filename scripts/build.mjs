// Bundle src/app.ts into the plugin folder so it can be copied into Ulanzi Studio as-is.
//
// Output (gitignored):
//   <plugin>/plugin/app.js   single ESM bundle, run by Studio's bundled Node
//   <plugin>/licenses/       third-party notices for code that is bundled in
import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const PLUGIN_DIR = path.join(ROOT, "app.tkbetter.herdrdeck.ulanzi.ulanziPlugin");

await build({
  entryPoints: [path.join(ROOT, "src/app.ts")],
  outfile: path.join(PLUGIN_DIR, "plugin/app.js"),
  bundle: true,
  platform: "node",
  format: "esm",
  // Ulanzi Studio 3.4.16 bundles Node v20.18.0 (Contents/MacOS/NodeJS/node).
  target: "node20.18",
  sourcemap: "linked",
  // ws probes these optional native addons inside try/catch; leave them unresolved.
  external: ["bufferutil", "utf-8-validate"],
  // ws is CommonJS: give the ESM bundle a real `require` for its internal requires.
  banner: {
    js: 'import { createRequire as __herdrdeckCreateRequire } from "node:module"; const require = __herdrdeckCreateRequire(import.meta.url);',
  },
  logLevel: "info",
});

const licenses = path.join(PLUGIN_DIR, "licenses");
fs.rmSync(licenses, { recursive: true, force: true });
const notices = [
  ["ulanzi-plugin-common-node", path.join(ROOT, "src/vendor/ulanzi"), ["LICENSE", "NOTICE"]],
  ["ws", path.join(ROOT, "node_modules/ws"), ["LICENSE"]],
];
for (const [name, dir, files] of notices) {
  fs.mkdirSync(path.join(licenses, name), { recursive: true });
  for (const f of files) fs.copyFileSync(path.join(dir, f), path.join(licenses, name, f));
}
