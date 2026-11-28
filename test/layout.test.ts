import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  BACK,
  FOLDER,
  KEYS,
  LAYOUT,
  deckProblems,
  findDecks,
  keyLabel,
  keypad,
  loadProfiles,
  removeDecks,
  currentProfile,
  recordOriginal,
  sampleProfileNames,
  restoreDir,
  restoreFile,
  hasRestoreRecord,
  setupDeck,
} from "../scripts/layout-lib.mjs";

const ICON = path.join(import.meta.dirname, "..", "assets", "layout", "Herdr.png");
const NOW = new Date(2026, 10, 28, 12, 0, 0);

let tmp: string;
let studioDir: string;
let assetsDir: string;
let profilePath: string;

function writeJson(file: string, data: unknown) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data));
}

function readJson(file: string) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

const hotkey = { Action: "com.ulanzi.ulanzideck.system.hotkey", ActionID: "hk", Name: "快捷键", ViewParam: [{}] };

beforeEach(() => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), "herdrdeck-layout-"));
  studioDir = path.join(tmp, "UlanziDeck");
  assetsDir = path.join(tmp, "pages-assets");
  fs.mkdirSync(assetsDir, { recursive: true });
  fs.writeFileSync(path.join(assetsDir, "btn_backtoParent.png"), "back");
  fs.writeFileSync(path.join(assetsDir, "btn_folder.png"), "folder");
  profilePath = path.join(studioDir, "ProfilesV2", "p1.ulanziProfile");
  writeJson(path.join(profilePath, "manifest.json"), {
    Device: { Model: "D200" },
    Name: "Default Profile",
    Pages: { Current: "home", Pages: ["home", "second"] },
  });
  writeJson(path.join(profilePath, "Profiles", "home", "manifest.json"), {
    Controllers: [
      { Actions: {}, Type: "Encoder" },
      { Actions: { "0_0": hotkey }, Type: "Keypad" },
    ],
    Icon: "",
    Name: "",
  });
  writeJson(path.join(profilePath, "Profiles", "second", "manifest.json"), {
    Controllers: [{ Actions: {}, Type: "Keypad" }],
  });
});

afterEach(() => {
  fs.rmSync(tmp, { recursive: true, force: true });
});

function setup(key = "2_2") {
  const [profile] = loadProfiles(studioDir);
  return setupDeck({ studioDir, profile, key, iconPath: ICON, pluginVersion: "0.1.0", pagesAssetsDir: assetsDir, now: NOW });
}

describe("layout", () => {
  it("finds no deck in a fresh profile", () => {
    const profiles = loadProfiles(studioDir);
    expect(profiles.map((p) => [p.name, p.model])).toEqual([["Default Profile", "D200"]]);
    expect(findDecks(profiles)).toEqual([]);
  });

  it("lays out the whole folder and a Herdr folder key on the chosen first-page key", () => {
    const result = setup("2_2");

    const home = readJson(path.join(profilePath, "Profiles", "home", "manifest.json"));
    const folderKey = keypad(home)["2_2"];
    expect(folderKey.Action).toBe(FOLDER);
    expect(folderKey.ActionParam).toEqual({ AutoReturnAfterAction: false, ProfileUUID: result.pageId });
    expect(folderKey.ViewParam[0].Text).toBe("Herdr");
    expect(folderKey.ViewParam[0].IconEx).toBe("Images/Herdr.png");
    const iconFile = path.join(profilePath, "Profiles", "home", folderKey.ViewParam[0].IconRel);
    expect(fs.readFileSync(iconFile).equals(fs.readFileSync(ICON))).toBe(true);
    expect(keypad(home)["0_0"]).toEqual(hotkey); // other keys untouched
    expect(result.replaced).toBeUndefined();

    const page = readJson(path.join(profilePath, "Profiles", result.pageId, "manifest.json"));
    const actions = keypad(page);
    expect(actions["0_0"].Action).toBe(BACK);
    expect(actions["0_0"].ViewParam[0].IconRel).toBe("Images/btn_backtoParent.png");
    for (const [pos, kind] of Object.entries(LAYOUT)) {
      expect(actions[pos].Action).toBe(`app.tkbetter.herdrdeck.ulanzi.${kind}`);
      expect(actions[pos].ViewParam[0].Icon).toBe(
        path.join(studioDir, "Plugins", "app.tkbetter.herdrdeck.ulanzi.ulanziPlugin", "resources", `${kind}.png`),
      );
    }
    expect(actions["3_2"].ActionParam).toEqual({ SmallViewMode: 2 });
    expect(Object.keys(actions)).toHaveLength(14);

    // The backup is the profile as it was before.
    expect(result.backup).toBe(path.join(tmp, "herdrdeck-backups", "20261128-120000", "p1.ulanziProfile"));
    expect(keypad(readJson(path.join(result.backup, "Profiles", "home", "manifest.json")))["2_2"]).toBeUndefined();
    expect(fs.existsSync(path.join(result.backup, "Profiles", result.pageId))).toBe(false);
  });

  it("reports the new deck as opened from page 1 with no problems", () => {
    const { pageId } = setup("2_2");
    const decks = findDecks(loadProfiles(studioDir));
    expect(decks).toHaveLength(1);
    const [deck] = decks;
    expect(deck?.page.id).toBe(pageId);
    expect(deck?.openers.map((o: { pos: string; topIndex?: number }) => [o.topIndex, o.pos])).toEqual([[1, "2_2"]]);
    expect(deckProblems(deck)).toEqual([]);
  });

  it("returns the action it replaced", () => {
    expect(setup("0_0").replaced).toEqual(hotkey);
  });

  it("refuses the LCD and unknown keys", () => {
    expect(() => setup("3_2")).toThrow(/cannot hold a folder/);
    expect(() => setup("9_9")).toThrow(/cannot hold a folder/);
    expect(KEYS).toHaveLength(13);
  });

  it("reports a missing opener, back key and LCD setting", () => {
    const { pageId } = setup("2_2");
    const homeFile = path.join(profilePath, "Profiles", "home", "manifest.json");
    const home = readJson(homeFile);
    delete keypad(home)["2_2"];
    writeJson(homeFile, home);
    const pageFile = path.join(profilePath, "Profiles", pageId, "manifest.json");
    const page = readJson(pageFile);
    delete keypad(page)["0_0"];
    keypad(page)["3_2"].ActionParam = {};
    keypad(page)["4_1"].Action = "app.tkbetter.herdrdeck.ulanzi.approve";
    writeJson(pageFile, page);

    const problems = deckProblems(findDecks(loadProfiles(studioDir))[0]);
    expect(problems).toHaveLength(4);
    expect(problems[0]).toMatch(/no key opens this folder/);
    expect(problems[1]).toMatch(/^0_0: expected Studio's Parent Page/);
    expect(problems[2]).toBe("4_1: Approve, expected Agent Slot");
    expect(problems[3]).toMatch(/^3_2: Prompt Display lacks "SmallViewMode": 2/);
  });

  it("removes the folder page, its key and our picture, and keeps the rest", () => {
    const { pageId } = setup("2_2");
    const homeDir = path.join(profilePath, "Profiles", "home");
    const iconRel = keypad(readJson(path.join(homeDir, "manifest.json")))["2_2"].ViewParam[0].IconRel;

    const result = removeDecks({ studioDir, profiles: loadProfiles(studioDir), now: NOW });
    expect(result.removed).toHaveLength(1);
    expect(result.backups).toHaveLength(1);
    expect(fs.existsSync(path.join(profilePath, "Profiles", pageId))).toBe(false);
    expect(fs.existsSync(path.join(homeDir, iconRel))).toBe(false);
    expect(keypad(readJson(path.join(homeDir, "manifest.json")))).toEqual({ "0_0": hotkey });
    expect(findDecks(loadProfiles(studioDir))).toEqual([]);
  });

  it("puts a replaced key back as it was, and drops the record", () => {
    setup("0_0");
    expect(fs.existsSync(restoreFile(studioDir))).toBe(true);

    const result = removeDecks({ studioDir, profiles: loadProfiles(studioDir), now: NOW });
    expect(result.keys.map((k: { pos: string; restored: unknown }) => [k.pos, k.restored])).toEqual([["0_0", hotkey]]);
    expect(keypad(readJson(path.join(profilePath, "Profiles", "home", "manifest.json")))).toEqual({ "0_0": hotkey });
    expect(fs.existsSync(restoreFile(studioDir))).toBe(false);
  });

  it("reconnects a replaced folder key to its own page", () => {
    const homeFile = path.join(profilePath, "Profiles", "home", "manifest.json");
    const oldFolder = { Action: FOLDER, ActionID: "f", ActionParam: { ProfileUUID: "old-page" }, ViewParam: [{ Text: "AI" }] };
    const home = readJson(homeFile);
    keypad(home)["1_0"] = oldFolder;
    writeJson(homeFile, home);
    writeJson(path.join(profilePath, "Profiles", "old-page", "manifest.json"), { Controllers: [{ Actions: {}, Type: "Keypad" }] });

    expect(setup("1_0").replaced).toEqual(oldFolder);
    removeDecks({ studioDir, profiles: loadProfiles(studioDir), now: NOW });
    expect(keypad(readJson(homeFile))["1_0"]).toEqual(oldFolder);
    expect(fs.existsSync(path.join(profilePath, "Profiles", "old-page", "manifest.json"))).toBe(true);
  });

  it("brings back the replaced folder's pages and picture if Studio dropped them", () => {
    const homeDir = path.join(profilePath, "Profiles", "home");
    const homeFile = path.join(homeDir, "manifest.json");
    fs.mkdirSync(path.join(homeDir, "Images"), { recursive: true });
    fs.writeFileSync(path.join(homeDir, "Images", "ai.png"), "ai-picture");
    const oldFolder = { Action: FOLDER, ActionID: "f", ActionParam: { ProfileUUID: "outer" }, ViewParam: [{ IconRel: "Images/ai.png" }] };
    const home = readJson(homeFile);
    keypad(home)["1_0"] = oldFolder;
    writeJson(homeFile, home);
    const inner = { Action: FOLDER, ActionParam: { ProfileUUID: "inner" } };
    writeJson(path.join(profilePath, "Profiles", "outer", "manifest.json"), { Controllers: [{ Actions: { "1_0": inner }, Type: "Keypad" }] });
    writeJson(path.join(profilePath, "Profiles", "inner", "manifest.json"), { Controllers: [{ Actions: { "1_0": hotkey }, Type: "Keypad" }] });

    const { pageId } = setup("1_0");
    const record = JSON.parse(fs.readFileSync(restoreFile(studioDir), "utf8"))[pageId];
    expect(record.pages.sort()).toEqual(["inner", "outer"]);
    expect(record.images).toEqual(["Images/ai.png"]);

    // Studio cleans up what nothing points to any more.
    fs.rmSync(path.join(profilePath, "Profiles", "outer"), { recursive: true });
    fs.rmSync(path.join(profilePath, "Profiles", "inner"), { recursive: true });
    fs.rmSync(path.join(homeDir, "Images", "ai.png"));

    removeDecks({ studioDir, profiles: loadProfiles(studioDir), now: NOW });
    expect(keypad(readJson(homeFile))["1_0"]).toEqual(oldFolder);
    expect(fs.readFileSync(path.join(homeDir, "Images", "ai.png"), "utf8")).toBe("ai-picture");
    expect(keypad(readJson(path.join(profilePath, "Profiles", "outer", "manifest.json")))["1_0"]).toEqual(inner);
    expect(keypad(readJson(path.join(profilePath, "Profiles", "inner", "manifest.json")))["1_0"]).toEqual(hotkey);
    expect(fs.existsSync(restoreDir(studioDir, pageId))).toBe(false);
  });

  it("restores a folder replaced by hand from an older backup, even when the deck reused its page", () => {
    // The older backup: 2_2 is a folder whose page "reused" holds a hotkey.
    const backupDir = path.join(tmp, "UlanziDeck_backup");
    fs.cpSync(studioDir, backupDir, { recursive: true });
    const bp = path.join(backupDir, "ProfilesV2", "p1.ulanziProfile", "Profiles");
    const aiFolder = { Action: FOLDER, ActionID: "ai", ActionParam: { ProfileUUID: "reused" }, ViewParam: [{ Text: "AI" }] };
    const bHome = readJson(path.join(bp, "home", "manifest.json"));
    keypad(bHome)["2_2"] = aiFolder;
    writeJson(path.join(bp, "home", "manifest.json"), bHome);
    writeJson(path.join(bp, "reused", "manifest.json"), { Controllers: [{ Actions: { "1_0": hotkey }, Type: "Keypad" }] });

    // Now: the same page id was emptied and filled with deck keys by hand.
    const deckKey = { Action: FOLDER, ActionID: "herdr", ActionParam: { ProfileUUID: "reused" }, ViewParam: [{ Text: "Herdr" }] };
    const homeFile = path.join(profilePath, "Profiles", "home", "manifest.json");
    const home = readJson(homeFile);
    keypad(home)["2_2"] = deckKey;
    writeJson(homeFile, home);
    writeJson(path.join(profilePath, "Profiles", "reused", "manifest.json"), {
      Controllers: [{ Actions: { "1_0": { Action: "app.tkbetter.herdrdeck.ulanzi.slot" } }, Type: "Keypad" }],
    });

    const [target] = loadProfiles(studioDir);
    const [source] = loadProfiles(backupDir);
    recordOriginal({ studioDir, deckPageId: "reused", target, source, homeId: "home", key: "2_2" });
    const deck = findDecks(loadProfiles(studioDir))[0];
    expect(hasRestoreRecord(studioDir, deck)).toBe(true);

    removeDecks({ studioDir, profiles: loadProfiles(studioDir), now: NOW });
    expect(keypad(readJson(homeFile))["2_2"]).toEqual(aiFolder);
    expect(keypad(readJson(path.join(profilePath, "Profiles", "reused", "manifest.json")))["1_0"]).toEqual(hotkey);
  });

  it("stops before changing anything when restore.json cannot be read", () => {
    const { pageId } = setup("0_0");
    fs.writeFileSync(restoreFile(studioDir), '{"truncated": ');
    const homeFile = path.join(profilePath, "Profiles", "home", "manifest.json");
    const before = fs.readFileSync(homeFile, "utf8");

    expect(() => removeDecks({ studioDir, profiles: loadProfiles(studioDir), now: NOW })).toThrow(/Cannot read .*restore\.json/);
    expect(fs.readFileSync(homeFile, "utf8")).toBe(before);
    expect(fs.existsSync(path.join(profilePath, "Profiles", pageId))).toBe(true);
    expect(fs.readFileSync(restoreFile(studioDir), "utf8")).toBe('{"truncated": ');

    const pagesBefore = fs.readdirSync(path.join(profilePath, "Profiles")).sort();
    expect(() => setup("1_0")).toThrow(/Cannot read .*restore\.json/);
    expect(fs.readdirSync(path.join(profilePath, "Profiles")).sort()).toEqual(pagesBefore);
  });

  it("removes a deck nested in another deck without writing to the deleted outer page", () => {
    const { pageId } = setup("2_2");
    // A second deck whose folder key sits on the first deck's page ("inner" sorts after any uuid).
    const outerFile = path.join(profilePath, "Profiles", pageId, "manifest.json");
    const outer = readJson(outerFile);
    keypad(outer)["1_0"] = { Action: FOLDER, ActionParam: { ProfileUUID: "inner" } };
    writeJson(outerFile, outer);
    writeJson(path.join(profilePath, "Profiles", "inner", "manifest.json"), {
      Controllers: [{ Actions: { "1_0": { Action: "app.tkbetter.herdrdeck.ulanzi.slot" } }, Type: "Keypad" }],
    });

    const result = removeDecks({ studioDir, profiles: loadProfiles(studioDir), now: NOW });
    expect(result.removed).toHaveLength(2);
    expect(fs.existsSync(path.join(profilePath, "Profiles", pageId))).toBe(false);
    expect(fs.existsSync(path.join(profilePath, "Profiles", "inner"))).toBe(false);
    expect(keypad(readJson(path.join(profilePath, "Profiles", "home", "manifest.json")))).toEqual({ "0_0": hotkey });
  });

  it("keeps the deck and its record when bringing back a saved page fails, and finishes on a later run", () => {
    const homeFile = path.join(profilePath, "Profiles", "home", "manifest.json");
    const oldFolder = { Action: FOLDER, ActionID: "f", ActionParam: { ProfileUUID: "outer" } };
    const home = readJson(homeFile);
    keypad(home)["1_0"] = oldFolder;
    writeJson(homeFile, home);
    writeJson(path.join(profilePath, "Profiles", "outer", "manifest.json"), { Controllers: [{ Actions: { "1_0": hotkey }, Type: "Keypad" }] });
    const { pageId } = setup("1_0");
    fs.rmSync(path.join(profilePath, "Profiles", "outer"), { recursive: true }); // dropped by Studio

    const savedFile = path.join(restoreDir(studioDir, pageId), "pages", "outer", "manifest.json");
    fs.chmodSync(savedFile, 0o000);
    try {
      expect(() => removeDecks({ studioDir, profiles: loadProfiles(studioDir), now: NOW })).toThrow();
      expect(fs.existsSync(path.join(profilePath, "Profiles", pageId))).toBe(true);
      expect(keypad(readJson(homeFile))["1_0"].ActionParam.ProfileUUID).toBe(pageId);
      expect(Object.keys(readJson(restoreFile(studioDir)))).toEqual([pageId]);
    } finally {
      fs.chmodSync(savedFile, 0o644);
    }

    removeDecks({ studioDir, profiles: loadProfiles(studioDir), now: NOW });
    expect(keypad(readJson(homeFile))["1_0"]).toEqual(oldFolder);
    expect(keypad(readJson(path.join(profilePath, "Profiles", "outer", "manifest.json")))["1_0"]).toEqual(hotkey);
    expect(fs.existsSync(restoreFile(studioDir))).toBe(false);
  });

  it("keeps backups made in the same second apart", () => {
    const first = setup("2_2").backup;
    const second = removeDecks({ studioDir, profiles: loadProfiles(studioDir), now: NOW }).backups[0];
    expect(second).toBe(path.join(tmp, "herdrdeck-backups", "20261128-120000-2", "p1.ulanziProfile"));
    expect(keypad(readJson(path.join(first, "Profiles", "home", "manifest.json")))["2_2"]).toBeUndefined();
    expect(keypad(readJson(path.join(second, "Profiles", "home", "manifest.json")))["2_2"].Action).toBe(FOLDER);
  });

  it("empties an opener key it has no record for", () => {
    const { pageId } = setup("2_2");
    fs.rmSync(restoreFile(studioDir));
    const result = removeDecks({ studioDir, profiles: loadProfiles(studioDir), now: NOW });
    expect(result.keys.map((k: { pos: string; restored: unknown }) => [k.pos, k.restored])).toEqual([["2_2", null]]);
    expect(fs.existsSync(path.join(profilePath, "Profiles", pageId))).toBe(false);
  });

  it("leaves deck keys on a top-level page alone when removing", () => {
    const secondFile = path.join(profilePath, "Profiles", "second", "manifest.json");
    writeJson(secondFile, { Controllers: [{ Actions: { "1_0": { Action: "app.tkbetter.herdrdeck.ulanzi.slot" } }, Type: "Keypad" }] });
    const decks = findDecks(loadProfiles(studioDir));
    expect(decks[0]?.topIndex).toBe(2);
    expect(deckProblems(decks[0])[0]).toMatch(/on page 2 of the profile itself/);

    const result = removeDecks({ studioDir, profiles: loadProfiles(studioDir), now: NOW });
    expect(result.removed).toEqual([]);
    expect(result.skipped).toHaveLength(1);
    expect(fs.existsSync(secondFile)).toBe(true);
  });

  it("picks the profile the D200 shows now from Studio's settings", () => {
    const second = path.join(studioDir, "ProfilesV2", "p2.ulanziProfile");
    writeJson(path.join(second, "manifest.json"), { Device: { Model: "D200", UUID: "dev1" }, Name: "Work", Pages: { Pages: [] } });
    const settings = path.join(studioDir, "Config", "setting_source.json");
    expect(currentProfile(studioDir, loadProfiles(studioDir))).toBeUndefined(); // no settings file

    writeJson(settings, { CurrentProfile: null, Devices: [{ CurrentDevice: "dev1", CurrentProfile: "Work", DeviceType: "D200" }] });
    expect(currentProfile(studioDir, loadProfiles(studioDir))?.dir).toBe("p2.ulanziProfile");

    writeJson(settings, { Devices: [{ CurrentDevice: "other", CurrentProfile: "Default Profile", DeviceType: "D200" }] });
    expect(currentProfile(studioDir, loadProfiles(studioDir))?.dir).toBe("p1.ulanziProfile"); // only one by that name

    writeJson(settings, { Devices: [{ CurrentDevice: "dev1", CurrentProfile: "Gone", DeviceType: "D200" }] });
    expect(currentProfile(studioDir, loadProfiles(studioDir))).toBeUndefined();
  });

  it("names Studio's sample profiles but not the main one", () => {
    const noApp = path.join(tmp, "no-app");
    expect(sampleProfileNames(studioDir, noApp)).toEqual(new Set());
    writeJson(path.join(studioDir, "defProfile", "D200", "Default_Profile", "manifest.json"), {
      Profiles: ["Default Profile.ulanziDeckProfile", "AI Solutions.ulanziDeckProfile"],
      Current: "Default Profile",
    });
    expect(sampleProfileNames(studioDir, noApp)).toEqual(new Set(["AI Solutions"]));
  });

  it("labels keys for the picker", () => {
    expect(keyLabel(undefined)).toBe("");
    expect(keyLabel(hotkey)).toBe("Hotkey");
    expect(keyLabel({ Action: FOLDER, ViewParam: [{ Text: "AI" }] })).toBe("AI");
    expect(keyLabel({ Action: FOLDER, ViewParam: [{ Text: "", IconEx: "Images/AI.png" }] })).toBe("AI");
    expect(keyLabel({ Action: FOLDER, ViewParam: [{ IconEx: "Images/user_1234-abcd.png" }] })).toBe("Subpage");
    expect(keyLabel({ Action: FOLDER, ViewParam: [{ IconEx: "C:/x/c4917b7c172abd9c8bfa1c35721f0ba3.jpg" }] })).toBe("Subpage");
    expect(keyLabel({ Action: "com.example.thing.run", Name: "运行" })).toBe("run");
    expect(keyLabel({ Action: "com.example.thing.run", Name: "Run it" })).toBe("Run it");
  });
});

describe("layout CLI", () => {
  const CLI = path.join(import.meta.dirname, "..", "scripts", "layout.mjs");
  const run = (args: string[], env: Record<string, string> = {}) =>
    spawnSync(process.execPath, [CLI, ...args], { encoding: "utf8", env: { ...process.env, NO_COLOR: "1", ...env } });

  it("rejects a value-taking option without a value instead of using the real Studio folder", () => {
    for (const args of [["check", "--studio-dir"], ["remove", "--yes", "--studio-dir"], ["setup", "--key", "--yes"]]) {
      const result = run(args);
      expect(result.status).toBe(1);
      expect(result.stderr).toMatch(/needs a value/);
    }
  });

  it("exits non-zero and changes nothing when Studio is running and cannot be closed", () => {
    // The node running this test stands in for a running Studio; this path never calls osascript.
    const homeFile = path.join(profilePath, "Profiles", "home", "manifest.json");
    const before = fs.readFileSync(homeFile, "utf8");
    const result = run(["setup", "--studio-dir", studioDir, "--profile", "Default Profile", "--key", "2_2"], {
      HERDRDECK_STUDIO_PROCESS: path.basename(process.execPath),
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toMatch(/Ulanzi Studio is running/);
    expect(fs.readFileSync(homeFile, "utf8")).toBe(before);
  });
});
