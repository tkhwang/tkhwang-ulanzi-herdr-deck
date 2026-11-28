// Read-only check of the Herdr Deck folder in Ulanzi Studio's profiles.
// With no Herdr Deck keys yet it prints the first-time layout guide; otherwise it reports
// what is missing or misplaced. It never writes profile files.
// Usage: node scripts/check-layout.mjs [UlanziDeck folder]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const studioDir =
  process.argv[2] ?? process.env.ULANZI_DECK_DIR ?? path.join(os.homedir(), "Library", "Application Support", "Ulanzi", "UlanziDeck");
const profilesDir = path.join(studioDir, "ProfilesV2");
const PREFIX = "app.tkbetter.herdrdeck.ulanzi.";
// Studio's built-in "Pages" plugin: a folder key opens the page named in ActionParam.ProfileUUID.
const FOLDER = "com.ulanzi.ulanzideck.page.folder";
const BACK = "com.ulanzi.ulanzideck.page.back";

// Expected spot for each key in the folder page (col_row, 5 columns x 3 rows).
const EXPECTED = {
  "1_0": "slot", "2_0": "slot", "3_0": "slot", "4_0": "slot",
  "0_1": "slot", "1_1": "slot", "2_1": "slot", "3_1": "slot", "4_1": "slot",
  "0_2": "approve", "1_2": "deny", "2_2": "nextblocked", "3_2": "lcd",
};
const LABEL = { slot: "Agent Slot", approve: "Approve", deny: "Deny", nextblocked: "Next Waiting", lcd: "Prompt Display" };

const GUIDE = `
First-time layout: the Herdr Deck lives in a folder, so your first page stays as it is.

  First page (yours)            Inside the Herdr Deck folder
  [ ][ ][ ][ ][ ]               [Back ][Slot ][Slot ][Slot ][Slot ]
  [ ][ ][ ][ ][ ]               [Slot ][Slot ][Slot ][Slot ][Slot ]
  [ ][ ][F][  LCD   ]           [Appr ][Deny ][Next ][ Prompt Display ]
         F = a Folder key

  1. Open Ulanzi Studio (after a full quit and restart, so it loads the plugin).
  2. Make the key that opens the deck (F above). On the first page, pick any free key
     and drag Studio's folder action onto it (the "Pages" group of the action list).
     Or reuse a folder you do not need: Studio's default D200 profile has an
     "AI Solutions" folder on 2_2 whose website shortcuts you can clear.
     Give the key a title such as "Herdr" so you can tell it apart.
  3. Open the folder (double-click it in Studio). Studio puts its Back key at the
     top left (0_0); leave it there, it takes you back to the first page.
  4. Inside the folder, from the "Herdr Deck" category, drag:
       Agent Slot     -> the other 4 keys of the top row and all 5 keys of the middle row
       Approve, Deny, Next Waiting -> bottom row, left to right
       Prompt Display -> the wide LCD at the bottom right
  5. Fully quit Studio, then run this check again:
       node scripts/check-layout.mjs
     It finds the folder and tells you the one profile edit the LCD needs.
`;

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    // Missing, being written by Studio, or broken: skip it rather than fail the install.
    return undefined;
  }
}

function pages() {
  if (!fs.existsSync(profilesDir)) return [];
  const out = [];
  for (const profileDir of fs.readdirSync(profilesDir)) {
    const sub = path.join(profilesDir, profileDir, "Profiles");
    if (!fs.existsSync(sub)) continue;
    const profile = readJson(path.join(profilesDir, profileDir, "manifest.json")) ?? {};
    const topPages = profile.Pages?.Pages ?? [];
    for (const id of fs.readdirSync(sub)) {
      const file = path.join(sub, id, "manifest.json");
      const data = fs.existsSync(file) ? readJson(file) : undefined;
      if (!data) continue;
      const top = topPages.indexOf(id);
      out.push({ file, id, profileDir, profileName: profile.Name || profileDir, page: top >= 0 ? top + 1 : undefined, actions: keypad(data) });
    }
  }
  return out;
}

function keypad(data) {
  const actions = {};
  for (const controller of data.Controllers ?? []) {
    if (controller.Type === "Keypad") Object.assign(actions, controller.Actions ?? {});
  }
  return actions;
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

// Folder keys anywhere in the same profile that open this page.
function openers(all, target) {
  const out = [];
  for (const p of all) {
    if (p.profileDir !== target.profileDir) continue;
    for (const [pos, action] of Object.entries(p.actions)) {
      if (action?.Action === FOLDER && action.ActionParam?.ProfileUUID === target.id) {
        out.push(p.page ? `page ${p.page}, key ${pos}` : `another folder (${p.id}), key ${pos}`);
      }
    }
  }
  return out;
}

const all = pages();
const found = all
  .map((p) => ({ ...p, keys: ourKeys(p.actions) }))
  .filter((p) => Object.keys(p.keys).length > 0);

if (found.length === 0) {
  console.log(GUIDE);
  process.exit(0);
}

for (const target of found) {
  const { file, keys, actions } = target;
  const problems = [];
  const opened = openers(all, target);
  if (target.page) {
    problems.push(
      `the keys are on page ${target.page} of the profile itself, not in a folder. Put a folder key on the first page ` +
        "(the \"Pages\" group of Studio's action list) and lay out the Herdr Deck keys inside that folder.",
    );
  } else if (opened.length === 0) {
    problems.push("no key opens this folder (its folder key was probably removed). Put a new folder key on the first page " +
        "and lay out the Herdr Deck keys inside it.");
  }
  if (!target.page && actions["0_0"]?.Action !== BACK) problems.push("0_0: expected Studio's Back key, so you can leave the folder");
  for (const [pos, kind] of Object.entries(EXPECTED)) {
    const key = keys[pos];
    if (!key) problems.push(`${pos}: empty, expected ${LABEL[kind]}`);
    else if (key.kind !== kind) problems.push(`${pos}: ${LABEL[key.kind] ?? key.kind}, expected ${LABEL[kind]}`);
  }
  for (const [pos, key] of Object.entries(keys)) {
    if (!(pos in EXPECTED)) problems.push(`${pos}: ${LABEL[key.kind] ?? key.kind} is outside the layout`);
  }
  const lcd = Object.entries(keys).find(([, key]) => key.kind === "lcd");
  const lcdNeedsParam = lcd && lcd[1].param.SmallViewMode !== 2;

  console.log(`\nHerdr Deck folder in profile "${target.profileName}": ${file}`);
  for (const where of opened) console.log(`  Opened from ${where}.`);
  if (problems.length === 0 && !lcdNeedsParam) {
    console.log("  Layout OK.");
    continue;
  }
  for (const p of problems) console.log(`  - ${p}`);
  if (lcdNeedsParam) {
    console.log(`  - ${lcd[0]}: Prompt Display lacks "SmallViewMode": 2, so Studio draws its clock over the LCD.`);
    console.log("    Fully quit Studio, back up the UlanziDeck folder, then in the file above set that action's");
    console.log('    "ActionParam" to {"SmallViewMode": 2} and open Studio again.');
  }
}
console.log("");
