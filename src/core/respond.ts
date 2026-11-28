// Approve / Deny / Next waiting. Every action re-reads herdr right before sending keys, and
// refuses when what the deck showed no longer matches (docs/design.md "응답 직전 재확인").
import { approveOption, parsePrompt, samePrompt, type Prompt } from "./prompt.js";
import type { Agent, AgentSource } from "./source.js";

/** "menu": read the dialog and press the number of its plain "Yes" (Claude Code). */
export type KeySeq = readonly string[] | "menu";

export interface ResponseKeys {
  readonly approve: KeySeq;
  readonly deny: readonly string[];
}

/** User overrides from config, keyed by a substring of the agent kind ("claude", "codex", ...). */
export type ResponseOverrides = Readonly<Record<string, Partial<{ approve: readonly string[]; deny: readonly string[] }>>>;

const DEFAULTS: Readonly<Record<string, ResponseKeys>> = {
  claude: { approve: "menu", deny: ["esc"] },
};
const FALLBACK: ResponseKeys = { approve: ["enter"], deny: ["esc"] };

export function responseKeys(kind: string | null, overrides: ResponseOverrides = {}): ResponseKeys {
  const k = (kind ?? "").toLowerCase();
  const match = (table: Readonly<Record<string, unknown>>) => Object.keys(table).find((key) => key && k.includes(key.toLowerCase()));
  const base = DEFAULTS[match(DEFAULTS) ?? ""] ?? FALLBACK;
  const over = overrides[match(overrides) ?? ""] ?? {};
  return { approve: over.approve ?? base.approve, deny: over.deny ?? base.deny };
}

/** What the deck last showed for the focused agent; presses act only if this still holds. */
export interface Shown {
  readonly id: string;
  /**
   * status_ms of the observation the deck displayed; 0 when the deck has no consistent
   * observation yet (then every response is refused as stale).
   */
  readonly stateChangeSeq: number;
  /** The dialog the LCD displayed, when it displayed one. */
  readonly prompt?: Prompt | null;
}

export type Outcome =
  | {
      readonly ok: true;
      readonly action: "approved" | "denied" | "focused";
      readonly agent: Agent;
      /** Keys actually sent, for the log. */
      readonly keys?: readonly string[];
    }
  | {
      readonly ok: false;
      readonly reason: "no-focus" | "not-blocked" | "stale" | "unreadable" | "no-yes" | "none-waiting";
      readonly agent?: Agent;
    };

export interface RespondDeps {
  readonly source: AgentSource;
  readonly overrides?: ResponseOverrides;
  /** Pause between pressing a menu number and checking whether it already submitted. */
  readonly settle?: () => Promise<void>;
}

const defaultSettle = () => new Promise<void>((r) => setTimeout(r, 400));

/** Focused agent, re-read, and still the blocked one the deck showed. */
async function blockedTarget(
  source: AgentSource,
  shown: Shown | null,
): Promise<{ ok: true; agent: Agent } | { ok: false; reason: "no-focus" | "not-blocked" | "stale"; agent?: Agent }> {
  const focused = (await source.list()).find((a) => a.focused);
  if (!focused) return { ok: false, reason: "no-focus" };
  // Never answer an agent the deck did not show, or showed without a consistent observation.
  if (!shown || shown.id !== focused.id || !shown.stateChangeSeq) return { ok: false, reason: "stale", agent: focused };
  const current = await source.get(focused.id);
  if (!current || current.status !== "blocked") return { ok: false, reason: "not-blocked", agent: current ?? focused };
  if (current.stateChangeSeq !== shown.stateChangeSeq) return { ok: false, reason: "stale", agent: current };
  return { ok: true, agent: current };
}

/** The agent is still blocked on the very status report that was validated. */
async function stillSame(source: AgentSource, agent: Agent): Promise<boolean> {
  const now = await source.get(agent.id);
  return now?.status === "blocked" && now.stateChangeSeq === agent.stateChangeSeq;
}

export async function approve(deps: RespondDeps, shown: Shown | null): Promise<Outcome> {
  const { source } = deps;
  const target = await blockedTarget(source, shown);
  if (!target.ok) return target;
  const agent = target.agent;
  const keys = responseKeys(agent.kind, deps.overrides).approve;
  if (keys !== "menu") {
    await source.sendKeys(agent.id, keys);
    return { ok: true, action: "approved", agent, keys };
  }

  const prompt = parsePrompt(await source.read(agent.id));
  if (!prompt) return { ok: false, reason: "unreadable", agent };
  // The dialog on screen must be the one the LCD showed, read while the status is unchanged.
  if (shown?.prompt && !samePrompt(shown.prompt, prompt)) return { ok: false, reason: "stale", agent };
  if (!(await stillSame(source, agent))) return { ok: false, reason: "stale", agent };
  const n = approveOption(prompt);
  if (n === null) return { ok: false, reason: "no-yes", agent };
  await source.sendKeys(agent.id, [String(n)]);
  const sent = [String(n)];

  // Some menus submit on the number, others only move the cursor. Press Enter only if the very
  // same dialog is still up with our option selected, and the status report is unchanged both
  // before and after that read, so a *new* dialog is never answered.
  // (hc cannot bind a keystroke to a dialog revision; these re-reads keep the window minimal.)
  await (deps.settle ?? defaultSettle)();
  if (await stillSame(source, agent)) {
    const again = parsePrompt(await source.read(agent.id));
    if (samePrompt(prompt, again) && again?.options.find((o) => o.n === n)?.selected && (await stillSame(source, agent))) {
      await source.sendKeys(agent.id, ["enter"]);
      sent.push("enter");
    }
  }
  return { ok: true, action: "approved", agent, keys: sent };
}

export async function deny(deps: RespondDeps, shown: Shown | null): Promise<Outcome> {
  const target = await blockedTarget(deps.source, shown);
  if (!target.ok) return target;
  const keys = responseKeys(target.agent.kind, deps.overrides).deny;
  await deps.source.sendKeys(target.agent.id, keys);
  return { ok: true, action: "denied", agent: target.agent, keys };
}

/** Focus the next blocked agent after the focused one, in deck order (wrapping around). */
export async function nextWaiting(deps: RespondDeps): Promise<Outcome> {
  const agents = await deps.source.list();
  const blocked = agents.filter((a) => a.status === "blocked");
  if (!blocked.length) return { ok: false, reason: "none-waiting" };
  const at = agents.findIndex((a) => a.focused);
  const target = agents.find((a, i) => i > at && a.status === "blocked") ?? (blocked[0] as Agent);
  await deps.source.focus(target.id);
  return { ok: true, action: "focused", agent: target };
}
