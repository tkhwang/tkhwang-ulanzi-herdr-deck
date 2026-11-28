// Herdr Deck folder in Ulanzi Studio.
//   node scripts/layout.mjs check                         read-only report
//   node scripts/layout.mjs setup [--profile NAME] [--key col_row|1-13] [--yes]
//   node scripts/layout.mjs remove [--yes]
// setup asks which first-page key opens the deck, then writes the folder page (every key laid
// out, LCD included) and a Subpage key with the Herdr picture. It writes only while Ulanzi
// Studio is closed and backs the profile up first.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { fileURLToPath } from "node:url";

import {
  KEYS,
  LCD,
  PLUGIN_DIR_NAME,
  deckProblems,
  defaultStudioDir,
  currentProfile,
  findDecks,
  firstPage,
  sampleProfileNames,
  hasRestoreRecord,
  keyLabel,
  keypad,
  loadProfiles,
  removeDecks,
  setupDeck,
} from "./layout-lib.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ICON = path.join(ROOT, "assets", "layout", "Herdr.png");

function parseArgs(argv) {
  const opts = { command: argv[0] ?? "check", yes: false };
  // A value-taking option without a value is an error: a missing --studio-dir must never fall
  // back to the real Studio folder.
  const value = (i, name) => {
    const v = argv[i];
    if (v === undefined || v === "" || v.startsWith("-")) throw new Error(`${name} needs a value`);
    return v;
  };
  for (let i = 1; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--yes" || arg === "-y") opts.yes = true;
    else if (arg === "--profile") opts.profile = value(++i, arg);
    else if (arg === "--key") opts.key = value(++i, arg);
    else if (arg === "--studio-dir") opts.studioDir = value(++i, arg);
    else throw new Error(`Unknown option: ${arg}`);
  }
  if (opts.studioDir === undefined) opts.studioDir = defaultStudioDir();
  return opts;
}

// ---------- terminal ----------

const interactive = process.stdin.isTTY && process.stdout.isTTY;

// Message prefixes: [*] information, [+] success, [-] failure or something to fix.
// Colored only when the stream is a terminal and NO_COLOR is unset.
const MARKS = { info: ["[*]", 34], ok: ["[+]", 32], bad: ["[-]", 31] };
function mark(kind, stream = process.stdout) {
  const [text, code] = MARKS[kind];
  return stream.isTTY && !process.env.NO_COLOR ? `\x1b[${code}m${text}\x1b[0m` : text;
}
const info = (message, indent = "") => console.log(`${indent}${mark("info")} ${message}`);
const ok = (message, indent = "") => console.log(`${indent}${mark("ok")} ${message}`);
const bad = (message, indent = "") => console.log(`${indent}${mark("bad")} ${message}`);

let rl;
async function ask(question) {
  rl ??= readline.createInterface({ input: process.stdin, output: process.stdout });
  return (await rl.question(`${mark("info")} ${question}`)).trim();
}
async function confirm(question, def) {
  const answer = (await ask(`${question} ${def ? "[Y/n]" : "[y/N]"} `)).toLowerCase();
  return answer === "" ? def : answer === "y" || answer === "yes";
}

// ---------- Ulanzi Studio process ----------

// HERDRDECK_STUDIO_PROCESS lets a dry run against a copied UlanziDeck folder ignore the real Studio.
const STUDIO_PROCESS = process.env.HERDRDECK_STUDIO_PROCESS || "UlanziDeck";

function studioRunning() {
  return spawnSync("pgrep", ["-x", STUDIO_PROCESS]).status === 0;
}

function sleep(ms) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
}

function quitStudio() {
  spawnSync("osascript", ["-e", 'quit app "Ulanzi Studio"']);
  for (let i = 0; i < 40 && studioRunning(); i++) sleep(500);
  return !studioRunning();
}

// Studio rewrites profiles from memory, so nothing is written while it runs. Returns whether
// Studio is closed and whether we closed it; closed is false only when the user said no. When
// Studio cannot be closed it throws, so the CLI exits non-zero and callers such as uninstall.sh stop.
async function ensureStudioClosed(opts) {
  if (!studioRunning()) return { closed: true, quitByUs: false };
  if (!interactive && !opts.yes) {
    throw new Error("Ulanzi Studio is running; quit it and run this again (or pass --yes to let this quit it). Nothing was changed.");
  }
  if (interactive && !opts.yes && !(await confirm("Ulanzi Studio must be closed to change its profile. Quit it now?", true))) {
    return { closed: false, quitByUs: false };
  }
  if (!quitStudio()) {
    throw new Error("Ulanzi Studio did not quit. Quit it from its menu bar icon and run this again. Nothing was changed.");
  }
  return { closed: true, quitByUs: true };
}

async function reopenStudio(quitByUs, opts) {
  if (!quitByUs) {
    info("Fully quit Ulanzi Studio (closing the window keeps it running) and open it again to load the deck.");
    return;
  }
  if (opts.yes || !interactive || (await confirm("Open Ulanzi Studio again?", true))) {
    spawnSync("open", ["-a", "Ulanzi Studio"]);
    ok("Opened Ulanzi Studio.");
  } else {
    info("Open Ulanzi Studio when you are ready; it loads the deck on start.");
  }
}

// ---------- reports ----------

function printGuide() {
  console.log("");
  info("To lay out the Herdr Deck later, run in a terminal:");
  console.log(`      node scripts/layout.mjs setup
    It asks which key on your first page opens the deck and lays out the whole folder.
`);
  info('By hand instead: on the first page drag Studio\'s "Subpage" action (Pages group) onto a free key,');
  console.log(`    open it, leave the Parent Page (back) key at the top left, and fill the folder:
      [Back ][Slot ][Slot ][Slot ][Slot ]
      [Slot ][Slot ][Slot ][Slot ][Slot ]
      [Appr ][Deny ][Next ][ Prompt Display ]
    Then quit Studio and run "node scripts/layout.mjs check" for the one profile edit the LCD needs.
`);
}

function where(deck) {
  return deck.openers.map((o) => (o.topIndex ? `page ${o.topIndex}, key ${o.pos}` : `another folder, key ${o.pos}`));
}

function printCheck(decks) {
  for (const deck of decks) {
    console.log("");
    info(`Herdr Deck folder in profile "${deck.profile.name}": ${deck.page.file}`);
    for (const w of where(deck)) info(`Opened from ${w}.`, "    ");
    const problems = deckProblems(deck);
    if (problems.length === 0) ok("Layout OK.", "    ");
    for (const p of problems) bad(p, "    ");
  }
  console.log("");
}

function printGrid(page) {
  const actions = keypad(page.data);
  const cell = (pos) => {
    const n = KEYS.indexOf(pos) + 1;
    const label = keyLabel(actions[pos]) || "-";
    return `${String(n).padStart(2)} ${label.slice(0, 11).padEnd(11)}`;
  };
  const lcd = keyLabel(actions[LCD]) || "-";
  console.log("");
  console.log(`[${["0_0", "1_0", "2_0", "3_0", "4_0"].map(cell).join("][")}]`);
  console.log(`[${["0_1", "1_1", "2_1", "3_1", "4_1"].map(cell).join("][")}]`);
  console.log(`[${["0_2", "1_2", "2_2"].map(cell).join("][")}][ LCD: ${lcd.slice(0, 23).padEnd(23)} ]`);
  console.log("");
}

// ---------- commands ----------

function resolveKey(input) {
  if (KEYS.includes(input)) return input;
  const n = Number(input);
  return Number.isInteger(n) && n >= 1 && n <= KEYS.length ? KEYS[n - 1] : undefined;
}

async function chooseProfile(profiles, opts) {
  const d200 = profiles.filter((p) => p.model === "D200" && firstPage(p));
  if (opts.profile) {
    const match = d200.find((p) => p.name === opts.profile || p.dir === opts.profile);
    if (!match) throw new Error(`No D200 profile named "${opts.profile}". Found: ${d200.map((p) => p.name).join(", ") || "none"}`);
    return match;
  }
  if (d200.length === 0) return undefined;
  const current = currentProfile(opts.studioDir, d200);
  if (d200.length === 1) {
    info(`Profile: "${d200[0].name}"`);
    return d200[0];
  }
  // Without a terminal, only the profile the D200 shows is safe to pick.
  if (!interactive) return current;

  // The default is what the D200 shows now, else Studio's "Default Profile": Enter keeps it.
  const def = current ?? d200.find((p) => p.name === "Default Profile") ?? d200[0];
  const defNo = d200.indexOf(def) + 1;
  console.log("");
  info("Which profile (set of D200 pages in Ulanzi Studio) gets the Herdr Deck?");
  const samples = sampleProfileNames(opts.studioDir);
  d200.forEach((p, i) => {
    const notes = [p === current && "on the D200 now", samples.has(p.name) && "Studio sample"].filter(Boolean);
    console.log(`    ${i + 1}. ${p.name}${notes.length ? `  (${notes.join(", ")})` : ""}`);
  });
  let chosen;
  for (;;) {
    const answer = await ask(`Profile [1-${d200.length}, Enter = ${defNo}]: `);
    const n = answer === "" ? defNo : Number(answer);
    if (Number.isInteger(n) && n >= 1 && n <= d200.length) {
      chosen = d200[n - 1];
      break;
    }
    bad(`Type a number from 1 to ${d200.length}, or press Enter for ${defNo}.`);
  }
  if (current && chosen !== current) {
    info(`The D200 shows "${current.name}" now; switch to "${chosen.name}" in Studio's profile list to see the deck.`);
  }
  return chosen;
}

async function chooseKey(profile, opts) {
  const page = firstPage(profile);
  const actions = keypad(page.data);
  if (opts.key) {
    const key = resolveKey(opts.key);
    if (!key) throw new Error(`--key ${opts.key}: use 1-13 or one of ${KEYS.join(", ")}`);
    return key;
  }
  if (!interactive) return undefined;
  console.log("");
  info(`First page of "${profile.name}". Pick the key that opens the Herdr Deck:`);
  printGrid(page);
  const free = KEYS.find((k) => !actions[k]);
  for (;;) {
    const answer = await ask(`Key [1-13 or col_row${free ? `, Enter = ${KEYS.indexOf(free) + 1}` : ""}]: `);
    const key = answer === "" ? free : resolveKey(answer);
    if (key) return key;
    bad("Type the number shown on a key (1-13), or its col_row such as 2_2.");
  }
}

async function setup(opts) {
  if (!fs.existsSync(path.join(opts.studioDir, "ProfilesV2"))) {
    bad(`No Ulanzi Studio profiles in ${opts.studioDir}. Open Studio once with the D200 connected, then run:`);
    console.log("      node scripts/layout.mjs setup");
    return;
  }
  const decks = findDecks(loadProfiles(opts.studioDir));
  if (decks.length > 0) {
    printCheck(decks);
    return;
  }
  if (!interactive && !(opts.profile && opts.key)) {
    printGuide();
    return;
  }

  const profile = await chooseProfile(loadProfiles(opts.studioDir), opts);
  if (!profile) {
    bad("No D200 profile with a first page was found (or several, and no terminal to ask).");
    printGuide();
    return;
  }
  const key = await chooseKey(profile, opts);
  if (!key) {
    printGuide();
    return;
  }

  const current = keypad(firstPage(profile).data)[key];
  if (current) {
    console.log("");
    info(`Key ${key} holds "${keyLabel(current)}". It will be replaced by the Herdr Deck folder key.`);
    console.log('    "./scripts/uninstall.sh" puts it back (a folder keeps its pages in the meantime).');
    if (!opts.yes && !(interactive && (await confirm("Replace it?", false)))) {
      info("Nothing changed.");
      return;
    }
  }

  const studio = await ensureStudioClosed(opts);
  if (!studio.closed) {
    info('Nothing changed. Run "node scripts/layout.mjs setup" when you are ready.');
    return;
  }

  // Studio may have saved on quit: read the profile again and recheck before writing.
  const fresh = loadProfiles(opts.studioDir).find((p) => p.dir === profile.dir);
  if (!fresh || !firstPage(fresh)) throw new Error(`Profile "${profile.name}" changed while Studio was closing; run setup again.`);
  if (findDecks([fresh]).length > 0) {
    bad("A Herdr Deck folder appeared while Studio was closing; nothing written.");
    printCheck(findDecks([fresh]));
    return;
  }
  const before = keypad(firstPage(fresh).data)[key];
  if ((before?.ActionID ?? null) !== (current?.ActionID ?? null)) {
    throw new Error(`Key ${key} changed while Studio was closing; nothing written. Run setup again.`);
  }

  const pluginManifest = JSON.parse(fs.readFileSync(path.join(ROOT, PLUGIN_DIR_NAME, "manifest.json"), "utf8"));
  const result = setupDeck({ studioDir: opts.studioDir, profile: fresh, key, iconPath: ICON, pluginVersion: pluginManifest.Version });
  console.log("");
  ok(`Herdr Deck laid out: key ${key} on the first page of "${fresh.name}" opens it.`);
  info(`Backup of the profile: ${result.backup}`);
  info(`To undo: quit Studio, then  rm -rf "${fresh.path}" && cp -R "${result.backup}" "${fresh.path}"`);
  printCheck(findDecks(loadProfiles(opts.studioDir)));
  await reopenStudio(studio.quitByUs, opts);
}

async function remove(opts) {
  const decks = findDecks(loadProfiles(opts.studioDir));
  if (decks.length === 0) {
    info("No Herdr Deck keys in Ulanzi Studio's profiles.");
    return;
  }
  for (const deck of decks) {
    const w = where(deck);
    info(`Herdr Deck folder in "${deck.profile.name}"${w.length ? ` (opened from ${w.join("; ")})` : ""}`);
    if (!deck.topIndex && w.length && !hasRestoreRecord(opts.studioDir, deck)) {
      bad("install.sh did not make this folder, so there is nothing to put back: the key is left empty.", "    ");
      console.log("    The folder page is deleted too; the backup taken before removing keeps both.");
    }
  }
  if (!opts.yes && !(interactive && (await confirm("Remove the folder and put the key that opens it back as it was?", true)))) {
    info("Nothing changed.");
    return;
  }
  const studio = await ensureStudioClosed(opts);
  if (!studio.closed) {
    info("Nothing changed.");
    return;
  }
  const result = removeDecks({ studioDir: opts.studioDir, profiles: loadProfiles(opts.studioDir) });
  for (const deck of result.removed) ok(`Removed the Herdr Deck folder from "${deck.profile.name}".`);
  for (const { pos, restored } of result.keys) {
    ok(restored ? `Key ${pos} is back to "${keyLabel(restored)}".` : `Key ${pos} is empty again.`, "    ");
  }
  for (const deck of result.skipped) {
    bad(`Left alone: Herdr Deck keys on page ${deck.topIndex} of "${deck.profile.name}" (not a folder); clear them in Studio.`);
  }
  for (const b of result.backups) info(`Backup: ${b}`);
  if (studio.quitByUs) await reopenStudio(true, opts);
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  try {
    if (opts.command === "check") {
      const decks = findDecks(loadProfiles(opts.studioDir));
      if (decks.length === 0) printGuide();
      else printCheck(decks);
    } else if (opts.command === "setup") await setup(opts);
    else if (opts.command === "remove") await remove(opts);
    else throw new Error(`Unknown command: ${opts.command} (check, setup, remove)`);
  } finally {
    rl?.close();
  }
}

main().catch((err) => {
  console.error(`${mark("bad", process.stderr)} ${err instanceof Error ? err.message : err}`);
  process.exit(1);
});
