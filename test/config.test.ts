import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { loadConfig, parseConfig } from "../src/core/config.js";

describe("config", () => {
  it("uses defaults when the file is missing", () => {
    expect(loadConfig("/nonexistent/config.json")).toEqual({
      config: { hcPath: null, herdrAppPath: null, fontPath: null, language: null, responses: {} },
      error: null,
    });
  });

  it("reads known string fields and ignores the rest", () => {
    expect(parseConfig({ hcPath: "/bin/hc", fontPath: "", extra: 1, herdrAppPath: 3, language: "ko" })).toEqual({
      hcPath: "/bin/hc",
      herdrAppPath: null,
      fontPath: null,
      language: "ko",
      responses: {},
    });
    expect(parseConfig({ language: "ja" }).language).toBeNull();
  });

  it("reads per-kind response keys and drops malformed ones", () => {
    expect(
      parseConfig({
        responses: { codex: { approve: ["y", "enter"], deny: ["n"] }, grok: { approve: [] }, bad: "x", claude: { deny: ["esc", 3] } },
      }).responses,
    ).toEqual({ codex: { approve: ["y", "enter"], deny: ["n"] } });
  });

  it("reports a broken file but still returns defaults", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "herdrdeck-cfg-"));
    const file = path.join(dir, "config.json");
    fs.writeFileSync(file, "{ not json");
    const r = loadConfig(file);
    expect(r.config.hcPath).toBeNull();
    expect(r.error).toContain(file);
    fs.rmSync(dir, { recursive: true });
  });
});

