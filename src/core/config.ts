// User settings: ~/.config/herdrdeck/config.json. Every field is optional; a missing or
// unreadable file means defaults (docs/design.md, Q6).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import type { Lang } from "../deck/i18n.js";
import type { ResponseOverrides } from "./respond.js";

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
  /**
   * Keys Approve / Deny send, per agent kind substring, e.g.
   * `{ "codex": { "approve": ["y", "enter"], "deny": ["n", "enter"] } }`. Omitted: built-in defaults.
   */
  readonly responses: ResponseOverrides;
}

const keyList = (v: unknown): string[] | undefined =>
  Array.isArray(v) && v.length > 0 && v.every((k) => typeof k === "string" && k.trim()) ? (v as string[]) : undefined;

function parseResponses(v: unknown): ResponseOverrides {
  if (!v || typeof v !== "object" || Array.isArray(v)) return {};
  const out: Record<string, { approve?: string[]; deny?: string[] }> = {};
  for (const [kind, spec] of Object.entries(v as Record<string, unknown>)) {
    if (!kind.trim() || !spec || typeof spec !== "object") continue;
    const s = spec as Record<string, unknown>;
    const approve = keyList(s["approve"]);
    const deny = keyList(s["deny"]);
    if (approve || deny) out[kind] = { ...(approve ? { approve } : {}), ...(deny ? { deny } : {}) };
  }
  return out;
}

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);

export function parseConfig(raw: unknown): Config {
  const o = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const language = o["language"] === "ko" || o["language"] === "en" ? o["language"] : null;
  return {
    hcPath: str(o["hcPath"]),
    herdrAppPath: str(o["herdrAppPath"]),
    fontPath: str(o["fontPath"]),
    language,
    responses: parseResponses(o["responses"]),
  };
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

