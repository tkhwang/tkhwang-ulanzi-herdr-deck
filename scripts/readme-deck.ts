// Renders the README proof images with the plugin's own key renderer: a D200 Herdr Deck
// folder page filled with sample agents. Run with `pnpm readme:deck`; writes
// assets/readme/deck.en.png and assets/readme/deck.ko.png.
//
// The agents are sample data; the pixels are exactly what the plugin sends to the device.
import fs from "node:fs";
import path from "node:path";

import { parsePrompt } from "../src/core/prompt.js";
import { assignSlots, placeAgents } from "../src/core/slots.js";
import type { Agent } from "../src/core/source.js";
import { STRINGS, type Lang } from "../src/deck/i18n.js";
import { KEY_SIZE, LCD_HEIGHT, LCD_WIDTH, labelSvg, lcdSvg, slotSvg } from "../src/deck/keyart.js";
import { Rasterizer } from "../src/deck/raster.js";

const ROOT = process.argv[2] ?? process.cwd();
const OUT = path.join(ROOT, "assets", "readme");

const base = { cwd: null, workspaceId: "", tabId: "", stateChangeSeq: 0 };
const sample: Agent[] = [
  { ...base, id: "t1", terminalId: "t1", kind: "claude-code", status: "working", focused: false, label: "api-gateway" },
  {
    ...base,
    id: "t2",
    terminalId: "t2",
    kind: "claude-code",
    status: "blocked",
    focused: true,
    label: "billing-service",
    subLabel: "webhook-retry",
    title: "Retry payment webhooks",
  },
  // a second agent in the same space: same number, told apart by its tab name
  { ...base, id: "t3", terminalId: "t3", kind: "codex", status: "idle", focused: false, label: "billing-service", subLabel: "refund-api" },
  { ...base, id: "t4", terminalId: "t4", kind: "claude-code", status: "done", focused: false, label: "docs-site" },
  { ...base, id: "t5", terminalId: "t5", kind: "grok", status: "working", focused: false, label: "mobile-app" },
  { ...base, id: "t6", terminalId: "t6", kind: "codex", status: "blocked", focused: false, label: "infra-terraform" },
  { ...base, id: "t7", terminalId: "t7", kind: "claude-code", status: "error", focused: false, label: "data-pipeline" },
];
const dialog = parsePrompt(
  "Do you want to proceed?\n❯ 1. Yes\n  2. Yes, and don't ask again for pnpm test\n  3. No, and tell Claude what to do differently (esc)",
);

/** Studio's own back key, drawn plainly (the plugin does not render it). */
const backSvg = (label: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="144" height="144" viewBox="0 0 144 144">` +
  `<rect width="144" height="144" rx="18" fill="#27272a"/>` +
  `<path d="M84 46 L56 72 L84 98" fill="none" stroke="#a1a1aa" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/>` +
  `<text x="72" y="128" font-size="17" fill="#a1a1aa" text-anchor="middle">${label}</text></svg>`;



async function render(lang: Lang, raster: Rasterizer): Promise<Buffer> {
  const s = STRINGS[lang];
  const views = assignSlots(sample, 9).views;
  const keys: string[] = [backSvg(lang === "ko" ? "뒤로" : "Back"), ...views.map((v) => slotSvg(v, { lang }))];
  const shared = [labelSvg(s.approve, "#15803d"), labelSvg(s.deny, "#b91c1c"), labelSvg(s.nextWaiting, "#b45309")];
  const focused = placeAgents(sample).flat().find((p) => p.agent.focused);
  if (!focused) throw new Error("sample has no focused agent");
  const lcd = lcdSvg({
    focused,
    counts: { blocked: 2, working: 2, total: sample.length },
    elapsedMs: 3 * 60_000,
    lang,
    prompt: dialog,
  });

  // D200 folder page: 5 x 3, back key at 0_0, LCD spanning 3_2-4_2
  const gap = 26;
  const pad = 40;
  const cell = KEY_SIZE + gap;
  const W = pad * 2 + 5 * KEY_SIZE + 4 * gap;
  const H = pad * 2 + 3 * KEY_SIZE + 2 * gap;
  const tiles: string[] = [];
  const place = (svg: string, col: number, row: number, w = KEY_SIZE, h = KEY_SIZE) =>
    tiles.push(`<image x="${pad + col * cell}" y="${pad + row * cell + (KEY_SIZE - h) / 2}" width="${w}" height="${h}" href="${raster.toDataUri(svg)}"/>`);
  keys.slice(0, 5).forEach((k, i) => place(k, i, 0));
  keys.slice(5, 10).forEach((k, i) => place(k, i, 1));
  shared.forEach((k, i) => place(k, i, 2));
  const lcdW = 2 * KEY_SIZE + gap;
  place(lcd, 3, 2, lcdW, Math.round((lcdW * LCD_HEIGHT) / LCD_WIDTH));

  const board =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
    `<rect width="${W}" height="${H}" rx="36" fill="#0b0b0e"/>` +
    `<rect x="6" y="6" width="${W - 12}" height="${H - 12}" rx="31" fill="none" stroke="#27272a" stroke-width="2"/>` +
    tiles.join("") +
    `</svg>`;
  return Buffer.from(raster.toDataUri(board).split(",")[1] as string, "base64");
}

const raster = await Rasterizer.create(path.join(ROOT, "node_modules/@resvg/resvg-wasm/index_bg.wasm"));
fs.mkdirSync(OUT, { recursive: true });
for (const lang of ["en", "ko"] as const) {
  const file = path.join(OUT, `deck.${lang}.png`);
  fs.writeFileSync(file, await render(lang, raster));
  console.log(`wrote ${path.relative(ROOT, file)}`);
}
