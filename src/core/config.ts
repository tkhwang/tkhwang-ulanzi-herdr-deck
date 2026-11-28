// User settings: ~/.config/herdrdeck/config.json. Every field is optional; a missing or
// unreadable file means defaults (docs/design.md, Q6).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import type { Lang } from "../deck/i18n.js";

export const CONFIG_PATH = process.env["HERDRDECK_CONFIG"] ?? path.join(os.homedir(), ".config", "herdrdeck", "config.json");

export interface Config {
  /** Override for the `hc` binary (default: ~/.local/bin, /opt/homebrew/bin, /usr/local/bin, PATH). */
  readonly hcPath: string | null;
  /** Override for the `herdr-app` binary. */
  readonly herdrAppPath: string | null;
  /** Font file used to draw key text (default: AppleGothic). */
  readonly fontPath: string | null;
  /** Key text language, "ko" or "en". null: follow Ulanzi Studio's language. */
  readonly language: Lang | null;
}

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);

export function parseConfig(raw: unknown): Config {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const language = o["language"] === "ko" || o["language"] === "en" ? o["language"] : null;
  return { hcPath: str(o["hcPath"]), herdrAppPath: str(o["herdrAppPath"]), fontPath: str(o["fontPath"]), language };
}

export function loadConfig(file: string = CONFIG_PATH): { config: Config; error: string | null } {
  let text: string;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch {
    return { config: parseConfig({}), error: null }; // no file: defaults
  }
  try {
    return { config: parseConfig(JSON.parse(text)), error: null };
  } catch (e) {
    return { config: parseConfig({}), error: `${file}: ${(e as Error).message}` };
  }
}

