// Plugin entry, run by Ulanzi Studio's bundled Node as
// `node plugin/app.js <address> <port> <language> <studio version>`.
//
// Agent keys show live status (colour, space number, kind badge, space name; blocked blinks; the focused
// agent gets a white border) and focus their agent when pressed. The wide LCD shows the focused
// agent's details and its pending question (LCD touches go to Studio, not to the plugin).
// Approve / Deny answer the focused agent; Next waiting moves focus to the next blocked agent.
import path from "node:path";
import { fileURLToPath } from "node:url";

import UlanziApi, { type UlanziEvent } from "./vendor/ulanzi/libs/ulanziApi.js";
import { loadConfig } from "./core/config.js";
import { log, LOG_PATH } from "./core/log.js";
import { parsePrompt, type Prompt } from "./core/prompt.js";
import { approve, deny, nextWaiting, type Outcome, type Shown } from "./core/respond.js";
import { assignSlots, orderKeys, placeAgents, type SlotView } from "./core/slots.js";
import type { Agent } from "./core/source.js";
import { resolveLang, STRINGS } from "./deck/i18n.js";
import { labelSvg, lcdSvg, slotSvg } from "./deck/keyart.js";
import { bundledWasmPath, DEFAULT_FONT, Rasterizer } from "./deck/raster.js";
import { HcSource } from "./sources/hc/source.js";

export const PLUGIN_UUID = "app.tkbetter.herdrdeck.ulanzi";
const BUNDLE_DIR = path.dirname(fileURLToPath(import.meta.url));
const BLINK_MS = 600;
const PRESS_DEBOUNCE_MS = 200;
const NOTICE_MS = 2500;

const { config, error: configError } = loadConfig();
// Studio passes `<address> <port> <language> <version>`. The SDK consumes process.argv on its
// first connect(), so keep a copy for reconnects.
const [argAddress = "127.0.0.1", argPort = "3906", argLanguage] = process.argv.slice(2);
const lang = resolveLang(config.language, argLanguage);
const studio = new UlanziApi();
const source = new HcSource({ hcPath: config.hcPath, herdrAppPath: config.herdrAppPath });
let raster: Rasterizer | null = null;

// ---------------- key registry ----------------
interface KeyInfo {
  /** Action suffix after the plugin UUID: slot, approve, deny, nextblocked, lcd. */
  readonly action: string;
  /** Physical key, "col_row". */
  readonly key: string;
}
const keys = new Map<string, KeyInfo>(); // context -> key
const lastArt = new Map<string, string>(); // context -> last SVG sent
const lastPress = new Map<string, number>();

const actionOf = (uuid: string) => (uuid.startsWith(PLUGIN_UUID + ".") ? uuid.slice(PLUGIN_UUID.length + 1) : "");

function register(e: UlanziEvent): void {
  const action = actionOf(e.uuid);
  if (!action) return;
  keys.set(e.context, { action, key: e.key });
  lastArt.delete(e.context); // (re)appearing key: always resend its image
}

// ---------------- state ----------------
let agents: Agent[] = [];
let offline: string | null = null;
let page = 0;
let blinkAlt = false;
let shownSlots: { context: string; view: SlotView }[] = [];
/** get() details of the focused agent (title, activity, status_ms) for the LCD. */
let focusedDetail: Agent | null = null;
/** The focused agent's pending dialog, read from its screen while it is blocked. */
let focusedPrompt: Prompt | null = null;
/** What the LCD last showed: Approve / Deny act only if this still holds. */
let shown: Shown | null = null;
let notice: { text: string; ok: boolean; until: number } | null = null;

function slotContexts(): string[] {
  const byKey = new Map<string, string>();
  for (const [context, k] of keys) if (k.action === "slot") byKey.set(k.key, context);
  return orderKeys(byKey.keys()).map((k) => byKey.get(k) as string);
}

function staticArt(action: string): string | null {
  const strings = STRINGS[lang];
  if (action === "approve") return labelSvg(strings.approve, "#15803d");
  if (action === "deny") return labelSvg(strings.deny, "#b91c1c");
  if (action === "nextblocked") return labelSvg(strings.nextWaiting, "#b45309");
  return null;
}

function lcdArt(): string {
  const focused = agents.find((a) => a.focused) ?? null;
  const detail = focused && focusedDetail?.id === focused.id ? { ...focused, ...pickDetail(focusedDetail) } : focused;
  // space number and name from all agents, so they show even when its key is on another page
  const placed = focused ? placeAgents(agents).flat().find((p) => p.agent.id === focused.id) : undefined;
  return lcdSvg({
    focused: detail ? { agent: detail, number: placed?.number ?? null, sub: placed?.sub ?? null } : null,
    counts: {
      blocked: agents.filter((a) => a.status === "blocked").length,
      working: agents.filter((a) => a.status === "working").length,
      total: agents.length,
    },
    elapsedMs: detail && focusedDetail?.id === detail.id && focusedDetail.stateChangeSeq ? Date.now() - focusedDetail.stateChangeSeq : null,
    lang,
    blinkAlt,
    prompt: detail?.status === "blocked" ? focusedPrompt : null,
    notice: notice && notice.until > Date.now() ? notice : null,
  });
}

/**
 * Fields taken from the get() observation. Status travels with stateChangeSeq, so the LCD shows
 * the status of the very observation Approve / Deny are later checked against. Focus and order
 * stay from list().
 */
const pickDetail = (d: Agent) => ({
  status: d.status,
  title: d.title ?? null,
  activity: d.activity ?? null,
  stateChangeSeq: d.stateChangeSeq,
});

function send(context: string, svg: string): void {
  if (!raster || lastArt.get(context) === svg) return;
  lastArt.set(context, svg);
  studio.setBaseDataIcon(context, raster.toDataUri(svg));
}

function render(): void {
  const contexts = slotContexts();
  const assigned = assignSlots(agents, contexts.length, page);
  page = assigned.page;
  shownSlots = contexts.map((context, i) => ({ context, view: assigned.views[i] as SlotView }));
  // what the deck now shows as the Approve / Deny target (also when the LCD is not placed)
  // Approve / Deny act only on this. When list() and get() disagree about the focused agent's
  // status, the deck has no consistent observation: seq 0 makes every response refuse as stale
  // until the next refresh agrees.
  const focused = agents.find((a) => a.focused);
  const detail = focused && focusedDetail?.id === focused.id && focusedDetail.status === focused.status ? focusedDetail : null;
  shown = focused
    ? { id: focused.id, stateChangeSeq: detail?.stateChangeSeq ?? 0, prompt: detail?.status === "blocked" ? focusedPrompt : null }
    : null;
  shownSlots.forEach(({ context, view }, i) => {
    if (offline && i === 0) send(context, labelSvg(STRINGS[lang].offline, "#3f3f46"));
    else send(context, slotSvg(view, { blinkAlt, lang }));
  });
  for (const [context, k] of keys) {
    const art = k.action === "lcd" ? lcdArt() : staticArt(k.action);
    if (art) send(context, art);
  }
}

// ---------------- refresh from herdr ----------------
let refreshing = false;
let refreshAgain = false;
async function refresh(): Promise<void> {
  if (refreshing) {
    refreshAgain = true; // coalesce bursts of events into one extra read
    return;
  }
  refreshing = true;
  try {
    do {
      refreshAgain = false;
      try {
        // Read everything first, then publish it in one step: the blink timer may render while
        // these reads are pending, and must never pair one agent with another's prompt.
        const next = await source.list();
        const focused = next.find((a) => a.focused);
        const detail = focused ? await source.get(focused.id).catch(() => null) : null;
        const prompt = detail?.status === "blocked" ? parsePrompt(await source.read(detail.id).catch(() => "")) : null;
        const summary = (list: Agent[]) => list.map((a) => `${a.id}:${a.status}${a.focused ? "*" : ""}`).join(" ");
        if (offline || summary(next) !== summary(agents)) log(`agents: ${summary(next) || "(none)"}`);
        agents = next;
        offline = null;
        focusedDetail = detail;
        focusedPrompt = prompt;
      } catch (e) {
        if (!offline) log(`herdr unavailable: ${(e as Error).message}`);
        agents = [];
        focusedDetail = null;
        focusedPrompt = null;
        offline = (e as Error).message;
      }
      render();
    } while (refreshAgain);
  } finally {
    refreshing = false;
  }
}

// ---------------- shared keys ----------------
function showNotice(text: string, ok: boolean): void {
  notice = { text, ok, until: Date.now() + NOTICE_MS };
  render();
  setTimeout(render, NOTICE_MS + 50); // drop the banner
}

let responding = false; // one shared-key action at a time: never queue a second keystroke
async function shared(action: string): Promise<void> {
  if (responding) return;
  responding = true;
  try {
    const deps = { source, overrides: config.responses };
    let outcome: Outcome;
    if (action === "approve") outcome = await approve(deps, shown);
    else if (action === "deny") outcome = await deny(deps, shown);
    else if (action === "nextblocked") outcome = await nextWaiting(deps);
    else return;
    const key = outcome.ok ? outcome.action : outcome.reason;
    const sentKeys = outcome.ok && outcome.keys ? ` keys=${outcome.keys.join("+")}` : "";
    log(`${action}: ${key}${outcome.agent ? ` ${outcome.agent.id}` : ""}${sentKeys}`);
    showNotice(STRINGS[lang].notice[key], outcome.ok);
  } catch (err) {
    log(`${action} failed: ${(err as Error).message}`);
    showNotice(STRINGS[lang].notice.failed, false);
  } finally {
    responding = false;
  }
  void refresh();
}

// ---------------- presses ----------------
async function press(e: UlanziEvent): Promise<void> {
  if (!keys.has(e.context)) register(e); // a press can arrive before add after a restart
  const k = keys.get(e.context);
  if (!k) return;
  const now = Date.now();
  if (now - (lastPress.get(e.context) ?? 0) < PRESS_DEBOUNCE_MS) return;
  lastPress.set(e.context, now);

  if (k.action !== "slot") {
    await shared(k.action);
    return;
  }
  const view = shownSlots.find((s) => s.context === e.context)?.view;
  if (!view || view.kind === "empty") return;
  if (view.kind === "more") {
    page += 1;
    render();
    return;
  }
  // The key may show a stale agent (slots shift when one closes): confirm it still exists.
  try {
    const current = await source.get(view.agent.id);
    if (!current) {
      log(`press slot ${view.number}: ${view.agent.id} is gone, not focusing`);
      void refresh();
      return;
    }
    await source.focus(view.agent.id);
    log(`focused ${view.agent.id} from slot ${view.number}`);
  } catch (err) {
    log(`focus ${view.agent.id} failed: ${(err as Error).message}`);
  }
  void refresh();
}

// ---------------- Studio wiring ----------------
const MAX_CONNECT_ATTEMPTS = 30;
let connected = false;
let connectAttempts = 0;

function connectStudio(): void {
  connectAttempts++;
  studio.connect(PLUGIN_UUID, Number(argPort), argAddress);
}

studio.onConnected(() => {
  connected = true;
  log("connected to Ulanzi Studio");
});
// Without a listener the SDK's "error" event would throw and kill the plugin.
studio.onError((error) => log(`Studio socket error: ${error}`));
studio.onAdd((e) => {
  register(e);
  render();
});
// Comes twice per key on every folder entry; never with active=false (verified on D200).
studio.onSetActive((e) => {
  register(e);
  render();
});
studio.onClear((e) => {
  for (const p of e.param ?? []) {
    keys.delete(p.context);
    lastArt.delete(p.context);
  }
  render();
});
// Presses come as keydown + run together; keyup also arrives alone on the folder-entry key,
// so only `run` counts (docs/design.md "키 이벤트").
studio.onRun((e) => void press(e));
studio.onClose(() => {
  if (connected) {
    log("Studio connection closed, exiting");
    process.exit(0); // Studio is gone: exit instead of lingering
  }
  // Never connected: Studio may still be starting its socket server. Retry for a while.
  if (connectAttempts >= MAX_CONNECT_ATTEMPTS) {
    log(`could not connect to Studio after ${connectAttempts} attempts, exiting`);
    process.exit(1);
  }
  setTimeout(connectStudio, 1000);
});

// blocked agents blink: alternate the frame only while one is on screen (keys or LCD)
setInterval(() => {
  const blockedShown =
    shownSlots.some(({ view }) => view.kind === "agent" && view.agent.status === "blocked") ||
    agents.some((a) => a.focused && a.status === "blocked");
  if (!blockedShown) return;
  blinkAlt = !blinkAlt;
  render();
}, BLINK_MS);

log(`start pid=${process.pid} argv=${process.argv.slice(2).join(" ")} lang=${lang} log=${LOG_PATH}`);
if (configError) log(`config ignored: ${configError}`);
try {
  raster = await Rasterizer.create(bundledWasmPath(BUNDLE_DIR), config.fontPath ?? DEFAULT_FONT);
} catch (e) {
  log(`key rendering disabled: ${(e as Error).message}`);
}
connectStudio();
source.watch(() => void refresh());
