// SVG -> PNG with resvg (wasm, no native code). Fonts come from macOS at runtime and are
// never bundled: AppleGothic has Hangul and keeps memory lower than AppleSDGothicNeo.
import fs from "node:fs";
import path from "node:path";

import { initWasm, Resvg } from "@resvg/resvg-wasm";

export const DEFAULT_FONT = "/System/Library/Fonts/Supplemental/AppleGothic.ttf";

export class Rasterizer {
  private readonly cache = new Map<string, string>();

  private constructor(
    private readonly font: Uint8Array | null,
    private readonly cacheSize: number,
  ) {}

  /** `wasmPath`: resvg's index_bg.wasm, shipped next to the bundle. */
  static async create(wasmPath: string, fontPath: string = DEFAULT_FONT, cacheSize = 128): Promise<Rasterizer> {
    await initWasm(fs.readFileSync(wasmPath));
    let font: Uint8Array | null = null;
    try {
      font = fs.readFileSync(fontPath);
    } catch {
      font = null; // text will be missing, shapes still render
    }
    return new Rasterizer(font, cacheSize);
  }

  /** `data:image/png;base64,...` for Studio's setBaseDataIcon (format verified by ulanzi-orca-skill on D200). */
  toDataUri(svg: string): string {
    const hit = this.cache.get(svg);
    if (hit) {
      this.cache.delete(svg); // refresh LRU position
      this.cache.set(svg, hit);
      return hit;
    }
    const resvg = new Resvg(svg, { font: { fontBuffers: this.font ? [this.font] : [], loadSystemFonts: false } });
    const image = resvg.render();
    const uri = "data:image/png;base64," + Buffer.from(image.asPng()).toString("base64");
    image.free();
    resvg.free();
    this.cache.set(svg, uri);
    if (this.cache.size > this.cacheSize) this.cache.delete(this.cache.keys().next().value as string);
    return uri;
  }
}

/** resvg's wasm next to the running bundle (copied there by scripts/build.mjs). */
export const bundledWasmPath = (bundleDir: string) => path.join(bundleDir, "resvg.wasm");
