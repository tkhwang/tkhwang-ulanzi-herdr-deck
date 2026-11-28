// Reads and writes the Herdr Deck folder in Ulanzi Studio's profiles (Studio 3.4.16 format).
// A profile is ProfilesV2/<uuid>.ulanziProfile/manifest.json; its pages, including folder
// pages, are Profiles/<pageId>/manifest.json with keys in Controllers[Keypad].Actions["col_row"].
// A folder key (Studio's "Subpage" action) opens the page named in ActionParam.ProfileUUID.
// Writers never run while Studio is open; the CLI (layout.mjs) checks that first.
import crypto from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const PLUGIN_UUID = "app.tkbetter.herdrdeck.ulanzi";
export const PLUGIN_DIR_NAME = `${PLUGIN_UUID}.ulanziPlugin`;
const PREFIX = `${PLUGIN_UUID}.`;
export const FOLDER = "com.ulanzi.ulanzideck.page.folder";
export const BACK = "com.ulanzi.ulanzideck.page.back";
const PAGES_PLUGIN = { Name: "Pages", UUID: "com.ulanzi.deck.page", Version: "1.0" };
export const APP_DEF_PROFILES_DIR = "/Applications/Ulanzi Studio.app/Contents/Resources/Ulanzi/UlanziDeck/defProfile";
export const PAGES_ASSETS_DIR =
  "/Applications/Ulanzi Studio.app/Contents/Resources/Ulanzi/UlanziDeck/System/Plugins/com.ulanzi.deck.page/Images";
// The folder key's picture; IconEx keeps the original file name, as Studio does for a user image.
export const FOLDER_ICON_NAME = "Herdr.png";
export const FOLDER_TITLE = "Herdr";

// D200: 5 columns x 3 rows, 3_2 is the wide LCD. These 13 keys can hold a folder key.
export const KEYS = ["0_0", "1_0", "2_0", "3_0", "4_0", "0_1", "1_1", "2_1", "3_1", "4_1", "0_2", "1_2", "2_2"];
export const LCD = "3_2";

// Inside the folder: Studio's back key at 0_0, then our keys.
export const LAYOUT = {
  "1_0": "slot", "2_0": "slot", "3_0": "slot", "4_0": "slot",
  "0_1": "slot", "1_1": "slot", "2_1": "slot", "3_1": "slot", "4_1": "slot",
  "0_2": "approve", "1_2": "deny", "2_2": "nextblocked", "3_2": "lcd",
};
export const ACTION_NAMES = { slot: "Agent Slot", approve: "Approve", deny: "Deny", nextblocked: "Next Waiting", lcd: "Prompt Display" };

export function defaultStudioDir() {
  return process.env.ULANZI_DECK_DIR ?? path.join(os.homedir(), "Library", "Application Support", "Ulanzi", "UlanziDeck");
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    // Missing, being written by Studio, or broken: skip it rather than fail.
    return undefined;
  }
}

// Studio writes compact JSON; write a temp file and rename so a crash never leaves half a file.
function writeJson(file, data) {
  const tmp = `${file}.herdrdeck-tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data));
  fs.renameSync(tmp, file);
}

export function keypad(data) {
  return (data.Controllers ?? []).find((c) => c.Type === "Keypad")?.Actions ?? {};
}

export function loadProfiles(studioDir) {
  const root = path.join(studioDir, "ProfilesV2");
  if (!fs.existsSync(root)) return [];
  const profiles = [];
  for (const dir of fs.readdirSync(root).sort()) {
    const profilePath = path.join(root, dir);
    const manifest = readJson(path.join(profilePath, "manifest.json"));
    if (!manifest) continue;
    const pagesDir = path.join(profilePath, "Profiles");
    const pages = [];
    if (fs.existsSync(pagesDir)) {
      for (const id of fs.readdirSync(pagesDir).sort()) {
        const file = path.join(pagesDir, id, "manifest.json");
        const data = readJson(file);
        if (data) pages.push({ id, dir: path.join(pagesDir, id), file, data });
      }
    }
    profiles.push({
      dir,
      path: profilePath,
      name: manifest.Name || dir,
      model: manifest.Device?.Model ?? "",
      device: manifest.Device?.UUID ?? "",
      topPages: manifest.Pages?.Pages ?? [],
      pages,
    });
  }
  return profiles;
}

// The profile a D200 shows now: Config/setting_source.json keeps it per device as
// Devices[].CurrentProfile (a name) next to CurrentDevice (the device UUID in the profile).
export function currentProfile(studioDir, profiles) {
  const settings = readJson(path.join(studioDir, "Config", "setting_source.json"));
  for (const device of settings?.Devices ?? []) {
    if (device?.DeviceType !== "D200" || typeof device.CurrentProfile !== "string") continue;
    const named = profiles.filter((p) => p.model === "D200" && p.name === device.CurrentProfile);
    const match = named.find((p) => p.device === device.CurrentDevice) ?? (named.length === 1 ? named[0] : undefined);
    if (match) return match;
  }
  return undefined;
}

// Names of the sample profiles Studio adds for a D200 on first run, such as "AI Solutions":
// defProfile/D200/Default_Profile/manifest.json lists them in Profiles, with the main one in Current.
export function sampleProfileNames(studioDir, appDefDir = APP_DEF_PROFILES_DIR) {
  const rel = path.join("D200", "Default_Profile", "manifest.json");
  const list = readJson(path.join(studioDir, "defProfile", rel)) ?? readJson(path.join(appDefDir, rel));
  const names = new Set();
  for (const file of list?.Profiles ?? []) {
    const name = String(file).replace(/\.ulanziDeckProfile$/, "");
    if (name !== list.Current) names.add(name);
  }
  return names;
}

export function firstPage(profile) {
  const id = profile.topPages[0];
  return profile.pages.find((p) => p.id === id);
}

function ourKeys(actions) {
  const keys = {};
  for (const [pos, action] of Object.entries(actions)) {
    if (typeof action?.Action === "string" && action.Action.startsWith(PREFIX)) {
      keys[pos] = { kind: action.Action.slice(PREFIX.length), param: action.ActionParam ?? {} };
    }
  }
  return keys;
}

// Every page holding Herdr Deck keys, with the folder keys that open it.
export function findDecks(profiles) {
  const decks = [];
  for (const profile of profiles) {
    for (const page of profile.pages) {
      const keys = ourKeys(keypad(page.data));
      if (Object.keys(keys).length === 0) continue;
      const openers = [];
      for (const other of profile.pages) {
        for (const [pos, action] of Object.entries(keypad(other.data))) {
          if (action?.Action === FOLDER && action.ActionParam?.ProfileUUID === page.id) {
            const top = profile.topPages.indexOf(other.id);
            openers.push({ page: other, pos, topIndex: top >= 0 ? top + 1 : undefined });
          }
        }
      }
      const top = profile.topPages.indexOf(page.id);
      decks.push({ profile, page, keys, openers, topIndex: top >= 0 ? top + 1 : undefined });
    }
  }
  return decks;
}

export function deckProblems(deck) {
  const { keys, page, openers, topIndex } = deck;
  const problems = [];
  if (topIndex) {
    problems.push(
      `the keys are on page ${topIndex} of the profile itself, not in a folder. ` +
        `Remove them and run "node scripts/layout.mjs setup", or put a "Subpage" key on the first page and lay them out inside it.`,
    );
  } else if (openers.length === 0) {
    problems.push(
      "no key opens this folder (its Subpage key was probably removed). " +
        'Run "node scripts/layout.mjs remove" and then "node scripts/layout.mjs setup" to make it again.',
    );
  }
  if (!topIndex && keypad(page.data)["0_0"]?.Action !== BACK) {
    problems.push("0_0: expected Studio's Parent Page (back) key, so you can leave the folder");
  }
  for (const [pos, kind] of Object.entries(LAYOUT)) {
    const key = keys[pos];
    if (!key) problems.push(`${pos}: empty, expected ${ACTION_NAMES[kind]}`);
    else if (key.kind !== kind) problems.push(`${pos}: ${ACTION_NAMES[key.kind] ?? key.kind}, expected ${ACTION_NAMES[kind]}`);
  }
  for (const [pos, key] of Object.entries(keys)) {
    if (!(pos in LAYOUT)) problems.push(`${pos}: ${ACTION_NAMES[key.kind] ?? key.kind} is outside the layout`);
  }
  const lcd = Object.entries(keys).find(([, key]) => key.kind === "lcd");
  if (lcd && lcd[1].param.SmallViewMode !== 2) {
    problems.push(
      `${lcd[0]}: Prompt Display lacks "SmallViewMode": 2, so Studio draws its clock over the LCD. ` +
        'Quit Studio and set that action\'s "ActionParam" to {"SmallViewMode": 2} in the file above.',
    );
  }
  return problems;
}

const KNOWN = {
  [FOLDER]: "Subpage",
  [BACK]: "Back",
  "com.ulanzi.ulanzideck.system.hotkey": "Hotkey",
  "com.ulanzi.ulanzideck.system.multimedia": "Media",
  "com.ulanzi.ulanzideck.smallwindow.window": "Clock",
};

// A short label for a key, for the key picker. Studio stores many names in Chinese, so known
// actions get English labels and the key's own title wins when it has one.
export function keyLabel(action) {
  if (!action || !action.Action) return "";
  if (action.Action.startsWith(PREFIX)) return ACTION_NAMES[action.Action.slice(PREFIX.length)] ?? "Herdr";
  const text = action.ViewParam?.[0]?.Text;
  if (typeof text === "string" && text.trim()) return text.trim();
  // The picture's original file name ("Images/AI.png" -> "AI"), unless Studio generated it.
  const picture = path.basename(String(action.ViewParam?.[0]?.IconEx ?? "")).replace(/\.[a-z0-9]+$/i, "");
  if (/^[\x20-\x7e]+$/.test(picture) && !/^(user_|btn_)|^[0-9a-f]{32}$/i.test(picture)) return picture;
  if (KNOWN[action.Action]) return KNOWN[action.Action];
  const name = action.Name ?? "";
  // Printable ASCII only; otherwise fall back to the last part of the action id.
  return /^[\x20-\x7e]+$/.test(name) ? name : action.Action.split(".").pop();
}

function stamp(now) {
  const p = (n) => String(n).padStart(2, "0");
  return `${now.getFullYear()}${p(now.getMonth() + 1)}${p(now.getDate())}-${p(now.getHours())}${p(now.getMinutes())}${p(now.getSeconds())}`;
}

// What setup replaced, so remove can put each first-page key back:
//   restore.json  { [deckPageId]: { profile, page, key, replaced, pages, images } }
//   restore/<deckPageId>/pages/<pageId>/  copies of the pages the replaced key led to
//   restore/<deckPageId>/images/<rel>     copies of the replaced key's pictures
// Studio may drop pages and pictures nothing points to once the key changes, so copies live
// next to the backups, outside Studio's folder, where Studio never rewrites or drops them.
export function restoreFile(studioDir) {
  return path.join(path.dirname(studioDir), "herdrdeck-backups", "restore.json");
}

export function restoreDir(studioDir, deckPageId) {
  return path.join(path.dirname(studioDir), "herdrdeck-backups", "restore", deckPageId);
}

// A missing registry is empty (decks laid out by hand have none). One that exists but cannot be
// read stops the caller before it changes anything: treating it as empty would drop every key's
// original and the saved copies with it.
function readRestore(studioDir) {
  const file = restoreFile(studioDir);
  if (!fs.existsSync(file)) return {};
  const records = readJson(file);
  if (!records || typeof records !== "object" || Array.isArray(records)) {
    throw new Error(`Cannot read ${file}; fix or move it aside first. Nothing was changed.`);
  }
  return records;
}

// Whether setup recorded what the key opening this deck held, so remove can put it back.
export function hasRestoreRecord(studioDir, deck) {
  const record = readRestore(studioDir)[deck.page.id];
  return Boolean(record && record.profile === deck.profile.dir);
}

function writeRestore(studioDir, records) {
  const file = restoreFile(studioDir);
  if (Object.keys(records).length === 0) {
    fs.rmSync(file, { force: true });
    return;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  writeJson(file, records);
}

// A folder key's page and every folder page below it.
function reachablePages(profile, action, seen = new Set()) {
  const id = action?.Action === FOLDER ? action.ActionParam?.ProfileUUID : undefined;
  if (typeof id !== "string" || seen.has(id)) return seen;
  const page = profile.pages.find((p) => p.id === id);
  if (!page) return seen;
  seen.add(id);
  for (const child of Object.values(keypad(page.data))) reachablePages(profile, child, seen);
  return seen;
}

// The key's own picture files, relative to its page (Images/...). Paths that leave the page are skipped.
function imageRels(action) {
  const rels = new Set();
  for (const view of action?.ViewParam ?? []) {
    const rel = view?.IconRel;
    if (typeof rel === "string" && rel.startsWith("Images/") && !rel.split("/").includes("..")) rels.add(rel);
  }
  return [...rels];
}

/**
 * Record what `key` on page `homeId` of `source` holds, with copies of the pages it leads to and
 * its pictures, as the state remove puts back for the deck `deckPageId` in `target`. `source` is
 * normally `target` itself; it can be the same profile in an older backup to record a key that
 * was replaced by hand. Returns the record.
 */
export function recordOriginal({ studioDir, deckPageId, target, source = target, homeId, key }) {
  const home = source.pages.find((p) => p.id === homeId);
  if (!home) throw new Error(`Page ${homeId} not found in ${source.path}`);
  const replaced = keypad(home.data)[key] ?? null;
  const dir = restoreDir(studioDir, deckPageId);
  fs.rmSync(dir, { recursive: true, force: true });
  const pages = [...reachablePages(source, replaced)];
  for (const id of pages) {
    fs.cpSync(path.join(source.path, "Profiles", id), path.join(dir, "pages", id), { recursive: true });
  }
  const images = imageRels(replaced).filter((rel) => fs.existsSync(path.join(home.dir, rel)));
  for (const rel of images) {
    fs.mkdirSync(path.dirname(path.join(dir, "images", rel)), { recursive: true });
    fs.copyFileSync(path.join(home.dir, rel), path.join(dir, "images", rel));
  }
  const record = { profile: target.dir, page: homeId, key, replaced, pages, images };
  const records = readRestore(studioDir);
  records[deckPageId] = record;
  writeRestore(studioDir, records);
  return record;
}

export function backupProfile(profile, studioDir, now = new Date()) {
  const root = path.join(path.dirname(studioDir), "herdrdeck-backups");
  // Never merge into an earlier backup: two runs in the same second get -2, -3, ...
  let dest = path.join(root, stamp(now), profile.dir);
  for (let n = 2; fs.existsSync(dest); n++) dest = path.join(root, `${stamp(now)}-${n}`, profile.dir);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.cpSync(profile.path, dest, { recursive: true });
  return dest;
}

function copyIfPresent(src, dest) {
  if (fs.existsSync(dest)) return true;
  if (!fs.existsSync(src)) return false;
  fs.copyFileSync(src, dest);
  return true;
}

function pluginAction(kind, studioDir, pluginVersion) {
  return {
    Action: PREFIX + kind,
    ActionID: crypto.randomUUID(),
    ActionParam: kind === "lcd" ? { SmallViewMode: 2 } : {},
    LinkedTitle: false,
    Name: ACTION_NAMES[kind],
    Plugin: { Name: "Herdr Deck", UUID: PLUGIN_UUID, Version: pluginVersion },
    State: 0,
    ViewParam: [{ Icon: path.join(studioDir, "Plugins", PLUGIN_DIR_NAME, "resources", `${kind}.png`), IconRel: "" }],
  };
}

function viewImage(pageDir, rel, extra = {}) {
  return { Icon: path.join(pageDir, rel), IconEx: rel, IconRel: rel, ...extra };
}

/**
 * Create the Herdr Deck folder page and put its Subpage key on `key` of the profile's first page.
 * Backs the profile up first. Returns { pageId, backup, replaced } where replaced is the action
 * that was on the key before, if any.
 */
export function setupDeck({ studioDir, profile, key, iconPath, pluginVersion, pagesAssetsDir = PAGES_ASSETS_DIR, now = new Date() }) {
  if (!KEYS.includes(key)) throw new Error(`Key ${key} cannot hold a folder; use one of ${KEYS.join(", ")}`);
  const home = firstPage(profile);
  if (!home) throw new Error(`Profile "${profile.name}" has no first page`);
  if (!fs.existsSync(iconPath)) throw new Error(`Folder icon not found: ${iconPath}`);
  readRestore(studioDir); // an unreadable registry stops setup before anything is written

  const backup = backupProfile(profile, studioDir, now);

  // 1. The folder page. Written first: if anything after fails, it is only an unused page.
  const pageId = crypto.randomUUID();
  const pageDir = path.join(profile.path, "Profiles", pageId);
  fs.mkdirSync(path.join(pageDir, "Images"), { recursive: true });
  fs.mkdirSync(path.join(pageDir, "Files"), { recursive: true });
  const back = { Action: BACK, ActionID: crypto.randomUUID(), ActionParam: {}, LinkedTitle: true, Name: "Parent Page", Plugin: PAGES_PLUGIN };
  if (copyIfPresent(path.join(pagesAssetsDir, "btn_backtoParent.png"), path.join(pageDir, "Images", "btn_backtoParent.png"))) {
    back.ViewParam = [viewImage(pageDir, "Images/btn_backtoParent.png")];
  }
  const actions = { "0_0": back };
  for (const [pos, kind] of Object.entries(LAYOUT)) actions[pos] = pluginAction(kind, studioDir, pluginVersion);
  writeJson(path.join(pageDir, "manifest.json"), {
    Controllers: [
      { Actions: {}, Type: "Encoder" },
      { Actions: actions, Type: "Keypad" },
    ],
    Icon: "",
    Name: "",
  });

  // 2. The Subpage key on the first page, with the Herdr picture and title.
  const homeImages = path.join(home.dir, "Images");
  fs.mkdirSync(homeImages, { recursive: true });
  const iconRel = `Images/user_${crypto.randomUUID()}.png`;
  fs.copyFileSync(iconPath, path.join(home.dir, iconRel));
  const extra = { IconEx: `Images/${FOLDER_ICON_NAME}`, Text: FOLDER_TITLE };
  if (copyIfPresent(path.join(pagesAssetsDir, "btn_folder.png"), path.join(homeImages, "btn_folder.png"))) {
    extra.IconDef = path.join(home.dir, "Images", "btn_folder.png");
  }
  // Recorded before the key changes, so a failure never leaves a key we cannot put back.
  recordOriginal({ studioDir, deckPageId: pageId, target: profile, homeId: home.id, key });
  const homeKeys = keypadForWrite(home.data);
  const replaced = homeKeys[key];
  homeKeys[key] = {
    Action: FOLDER,
    ActionID: crypto.randomUUID(),
    ActionParam: { AutoReturnAfterAction: false, ProfileUUID: pageId },
    LinkedTitle: true,
    Name: "Subpage",
    Plugin: PAGES_PLUGIN,
    ViewParam: [viewImage(home.dir, iconRel, extra)],
  };
  writeJson(home.file, home.data);
  return { pageId, backup, replaced };
}

function keypadForWrite(data) {
  data.Controllers ??= [];
  let pad = data.Controllers.find((c) => c.Type === "Keypad");
  if (!pad) {
    pad = { Actions: {}, Type: "Keypad" };
    data.Controllers.push(pad);
  }
  pad.Actions ??= {};
  return pad.Actions;
}

/**
 * Remove every Herdr Deck folder page and put back the first-page keys that opened it: the
 * action setup replaced, or an empty key when setup found it empty or did not make the folder.
 * Pages that are part of the profile's own page list are left alone and reported. Backs each
 * changed profile up first. Returns { removed, skipped, keys, backups } where keys lists
 * { deck, pos, restored } with restored the action put back, or null for an emptied key.
 */
export function removeDecks({ studioDir, profiles, now = new Date() }) {
  const decks = findDecks(profiles);
  const records = readRestore(studioDir); // throws before any change if the registry is unreadable
  const removed = [];
  const skipped = [];
  const keys = [];
  const backups = new Map();
  // Pages this run deleted: a deck nested in another deck has its opener on the outer page.
  const deleted = new Set();
  for (const deck of decks) {
    if (deck.topIndex) {
      skipped.push(deck);
      continue;
    }
    if (!backups.has(deck.profile.dir)) backups.set(deck.profile.dir, backupProfile(deck.profile, studioDir, now));
    const record = records[deck.page.id];
    const saved = restoreDir(studioDir, deck.page.id);
    const openers = deck.openers.filter((o) => !deleted.has(o.page.dir));
    const isOriginalKey = (o) => record?.profile === deck.profile.dir && record.page === o.page.id && record.key === o.pos;
    const putBack = Boolean(record) && openers.some(isOriginalKey);

    // 1. Bring back the pages the original key led to before anything is removed, so a failed copy
    //    leaves the deck in place for a later run to finish. Each page is copied beside the pages
    //    and renamed into place, so a failed copy never leaves half a page that looks restored. A
    //    page that reuses the deck's own id (a folder emptied and refilled by hand) waits for step 3.
    let staged;
    if (putBack) {
      for (const id of record.pages ?? []) {
        const src = path.join(saved, "pages", id);
        const dest = path.join(deck.profile.path, "Profiles", id);
        if (!fs.existsSync(src) || (id !== deck.page.id && fs.existsSync(dest))) continue;
        const tmp = path.join(deck.profile.path, `.herdrdeck-restore-${id}`);
        fs.rmSync(tmp, { recursive: true, force: true });
        fs.cpSync(src, tmp, { recursive: true });
        if (id === deck.page.id) staged = tmp;
        else fs.renameSync(tmp, dest);
      }
    }

    // 2. The keys that opened the deck: the original action and its pictures, or an empty key.
    for (const opener of openers) {
      const { page, pos } = opener;
      const actions = keypadForWrite(page.data);
      const view = actions[pos]?.ViewParam?.[0];
      // Our picture only: a user image Studio stored under the name we gave it.
      if (view?.IconEx === `Images/${FOLDER_ICON_NAME}` && /^Images\/user_[0-9a-f-]+\.png$/.test(view.IconRel ?? "")) {
        fs.rmSync(path.join(page.dir, view.IconRel), { force: true });
      }
      const original = putBack && isOriginalKey(opener) ? record.replaced : null;
      if (original) {
        actions[pos] = original;
        for (const rel of record.images ?? []) copyIfPresent(path.join(saved, "images", rel), path.join(page.dir, rel));
      } else delete actions[pos];
      writeJson(page.file, page.data);
      keys.push({ deck, pos, restored: original });
    }

    // 3. The deck page itself, then the staged original in its place.
    fs.rmSync(deck.page.dir, { recursive: true, force: true });
    deleted.add(deck.page.dir);
    if (staged) fs.renameSync(staged, deck.page.dir);

    // 4. Only now is the record done with; saved after each deck so a later failure keeps the rest.
    fs.rmSync(saved, { recursive: true, force: true });
    delete records[deck.page.id];
    writeRestore(studioDir, records);
    removed.push(deck);
  }
  return { removed, skipped, keys, backups: [...backups.values()] };
}
