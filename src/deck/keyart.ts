// Key artwork as SVG (pure, testable). The rasterizer turns it into a 144x144 PNG.
//
// Meaning is split on purpose (docs/design.md "agent 키"):
//   background colour = status,   thick white border + inverted number badge = focused agent.
import type { Agent, AgentStatus } from "../core/source.js";
import type { SlotView } from "../core/slots.js";
import type { Prompt } from "../core/prompt.js";
import { STRINGS, type Lang } from "./i18n.js";

export const KEY_SIZE = 144;
export const LCD_WIDTH = 458;
export const LCD_HEIGHT = 196;

interface StatusStyle {
  readonly bg: string;
  /** Second blink frame; only blocked blinks. */
  readonly bgAlt?: string;
}

export const STATUS_STYLE: Record<AgentStatus, StatusStyle> = {
  idle: { bg: "#4b5563" },
  working: { bg: "#2563eb" },
  blocked: { bg: "#d97706", bgAlt: "#7c2d12" },
  done: { bg: "#15803d" },
  error: { bg: "#b91c1c" },
  unknown: { bg: "#374151" },
};

const EMPTY_BG = "#18181b";
const KIND_SHORT: Record<string, string> = {
  "claude-code": "Claude",
  claude: "Claude",
  codex: "Codex",
  opencode: "OpenCode",
  gemini: "Gemini",
  pi: "Pi",
};

export const kindLabel = (kind: string | null): string => (kind ? (KIND_SHORT[kind] ?? kind) : "");

export interface KindBadge {
  readonly letter: string;
  readonly color: string;
}

/**
 * Corner badge per agent kind. herdr reports kinds like "claude-code"; codex / grok are matched
 * by substring since their exact ids are not confirmed yet. Unknown kinds get a neutral badge.
 */
export function kindBadge(kind: string | null): KindBadge | null {
  if (!kind) return null;
  const k = kind.toLowerCase();
  if (k.includes("claude")) return { letter: "C", color: "#c15f3c" };
  if (k.includes("codex")) return { letter: "X", color: "#0a0a0a" };
  if (k.includes("grok")) return { letter: "G", color: "#7c3aed" };
  return { letter: (kind[0] ?? "?").toUpperCase(), color: "#52525b" };
}

/** Approximate advance per character in em, measured with AppleGothic in resvg. */
function charEm(ch: string): number {
  if (/[\u1100-\u11ff\u3000-\u9fff\uac00-\ud7af\uff00-\uffef]/.test(ch)) return 1; // Hangul, CJK
  if (/[ijl.,:;!|'1]/.test(ch)) return 0.22;
  if (/[MW]/.test(ch)) return 1;
  if (/[mw]/.test(ch)) return 0.75;
  if (/[A-Z]/.test(ch)) return 0.7;
  if (/[0-9]/.test(ch)) return 0.67;
  if (/[a-z]/.test(ch)) return 0.5;
  return 0.55;
}

function textWidth(s: string, size: number): number {
  let em = 0;
  for (const ch of s) em += charEm(ch);
  return em * size;
}

/** Cut `s` to fit `max` px at `size`, adding an ellipsis when cut. */
export function fitText(s: string, size: number, max: number): string {
  if (textWidth(s, size) <= max) return s;
  const chars = [...s];
  while (chars.length && textWidth(chars.join("") + "…", size) > max) chars.pop();
  return chars.join("") + "…";
}

/**
 * Like fitText, but a trailing place suffix (" #2") that tells same-named agents apart stays
 * visible: the name before it is cut instead.
 */
export function fitLabel(s: string, size: number, max: number): string {
  if (textWidth(s, size) <= max) return s;
  const m = /^(.+?)((?: #\d+)+)$/.exec(s);
  if (!m) return fitText(s, size, max);
  const [, name, suffix] = m as unknown as [string, string, string];
  return fitText(name, size, max - textWidth(suffix, size)) + suffix;
}

/**
 * Wrap into at most `lines` lines of `max` px, breaking after "-", "_", "/", " " or "." when
 * possible; the last line gets an ellipsis if text remains.
 */
export function wrapText(s: string, size: number, max: number, lines = 2): string[] {
  const out: string[] = [];
  let rest = [...s];
  while (rest.length && out.length < lines) {
    if (out.length === lines - 1 || textWidth(rest.join(""), size) <= max) {
      out.push(fitText(rest.join(""), size, max));
      break;
    }
    let cut = 0;
    while (cut < rest.length && textWidth(rest.slice(0, cut + 1).join(""), size) <= max) cut++;
    const head = rest.slice(0, cut);
    const brk = Math.max(...["-", "_", "/", " ", "."].map((c) => head.lastIndexOf(c)));
    if (brk >= cut / 3) cut = brk + 1; // break at a separator unless it leaves a tiny first line
    out.push(rest.slice(0, cut).join("").trimEnd());
    rest = rest.slice(cut);
    while (rest[0] === " ") rest.shift();
  }
  return out;
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const svg = (body: string, w = KEY_SIZE, h = KEY_SIZE) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;

// AppleGothic has no bold face: a same-colour stroke thickens important text.
const text = (x: number, y: number, size: number, fill: string, content: string, opts: { anchor?: string; bold?: boolean } = {}) =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" text-anchor="${opts.anchor ?? "start"}"${
    opts.bold ? ` stroke="${fill}" stroke-width="${(size / 22).toFixed(1)}" stroke-linejoin="round"` : ""
  }>${esc(content)}</text>`;

export interface ArtOptions {
  /** Blink frame for blocked agents (false = normal colour, true = alternate). */
  readonly blinkAlt?: boolean;
  /** Folder-name line under the status; defaults to the agent's label. */
  readonly folder?: string | null;
  /** Language of the status / navigation text (default English). */
  readonly lang?: Lang;
}

export function slotSvg(view: SlotView, opts: ArtOptions = {}): string {
  const strings = STRINGS[opts.lang ?? "en"];
  if (view.kind === "empty") {
    // no number: a key-position number would read as a space number
    return svg(`<rect width="144" height="144" rx="18" fill="${EMPTY_BG}"/>`);
  }
  if (view.kind === "more") {
    return svg(
      `<rect width="144" height="144" rx="18" fill="#27272a"/>` +
        text(72, 74, 40, "#fafafa", `+${view.hidden}`, { anchor: "middle", bold: true }) +
        text(72, 108, 18, "#a1a1aa", strings.more(view.page + 1, view.pages), { anchor: "middle" }),
    );
  }

  const { agent, number, sub } = view;
  const style = STATUS_STYLE[agent.status];
  const bg = opts.blinkAlt && style.bgAlt ? style.bgAlt : style.bg;
  const folder = opts.folder ?? agent.label ?? "";
  const parts: string[] = [`<rect width="144" height="144" rx="18" fill="${bg}"/>`];

  // number badge, top-left; inverted when focused
  const badgeFill = agent.focused ? "#ffffff" : "rgba(0,0,0,0.28)";
  const badgeText = agent.focused ? bg : "#ffffff";
  const numStr = String(number);
  parts.push(`<circle cx="36" cy="36" r="24" fill="${badgeFill}"/>`);
  parts.push(text(36, 47, numStr.length > 1 ? 26 : 32, badgeText, numStr, { anchor: "middle", bold: true }));

  // agent kind badge, top-right: brand colour + initial, white ring so it reads on any status colour
  parts.push(badgeSvg(agent.kind, 112, 34, 19));

  parts.push(text(14, 88, 21, "#ffffff", fitText(strings.status[agent.status], 21, 116), { bold: true }));
  if (sub) {
    // space name, then what tells this agent apart from the others in the space
    parts.push(text(14, 110, 15, "rgba(255,255,255,0.72)", fitText(folder, 15, 118)));
    parts.push(text(14, 128, 15, "#ffffff", fitLabel(sub, 15, 118), { bold: true }));
  } else {
    wrapText(folder, 15, 118).forEach((line, i) => parts.push(text(14, 110 + i * 18, 15, "rgba(255,255,255,0.88)", line)));
  }

  if (agent.focused) {
    parts.push(`<rect x="4" y="4" width="136" height="136" rx="15" fill="none" stroke="#ffffff" stroke-width="8"/>`);
  }
  return svg(parts.join(""));
}

/** Static art for the shared keys until their behaviour lands (stage 3). */
export function labelSvg(title: string, bg: string): string {
  const lines = wrapText(title, 24, 124);
  const top = lines.length > 1 ? 66 : 82;
  return svg(
    `<rect width="144" height="144" rx="18" fill="${bg}"/>` +
      lines.map((line, i) => text(72, top + i * 30, 24, "#ffffff", line, { anchor: "middle", bold: true })).join(""),
  );
}

/** Kind badge (coloured circle + initial, white ring) centred at (cx, cy); "" when the kind is unknown. */
function badgeSvg(kind: string | null, cx: number, cy: number, r: number): string {
  const badge = kindBadge(kind);
  if (!badge) return "";
  const size = Math.round(r * 1.26);
  return (
    `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${badge.color}" stroke="#ffffff" stroke-width="3"/>` +
    text(cx, cy + Math.round(size * 0.37), size, "#ffffff", badge.letter, { anchor: "middle", bold: true })
  );
}

export interface LcdModel {
  /**
   * The focused agent with get() details, its space number (null when unknown) and the name that
   * tells it apart inside its space (null when it is alone there).
   */
  readonly focused: { readonly agent: Agent; readonly number: number | null; readonly sub?: string | null } | null;
  readonly counts: { readonly blocked: number; readonly working: number; readonly total: number };
  /** ms since the focused agent entered its status (from status_ms); null when unknown. */
  readonly elapsedMs: number | null;
  readonly lang: Lang;
  readonly blinkAlt?: boolean;
  /** Dialog read from the focused agent's screen while it is blocked. */
  readonly prompt?: Prompt | null;
  /** Short banner after a shared-key press, shown instead of the summary line. */
  readonly notice?: { readonly text: string; readonly ok: boolean } | null;
}

/**
 * Wide LCD (3_2, 458x196): details of the focused agent, i.e. the one Approve / Deny act on.
 *   left  : status colour panel with its key number and status
 *   right : session title, current activity, then kind · folder · time in status
 *   bottom: summary of all agents
 */
export function lcdSvg(m: LcdModel): string {
  const strings = STRINGS[m.lang];
  const W = LCD_WIDTH;
  const H = LCD_HEIGHT;
  const parts: string[] = [`<rect width="${W}" height="${H}" rx="14" fill="#0f0f12"/>`];
  const countsText = strings.counts(m.counts.blocked, m.counts.working, m.counts.total);

  if (!m.focused) {
    parts.push(text(W / 2, 92, 24, "#a1a1aa", strings.noFocus, { anchor: "middle", bold: true }));
    parts.push(footerSvg(m.notice ?? null, countsText, 0, W));
    return svg(parts.join(""), W, H);
  }

  const { agent, number, sub } = m.focused;
  const style = STATUS_STYLE[agent.status];
  const bg = m.blinkAlt && style.bgAlt ? style.bgAlt : style.bg;

  // The LCD's full height is about one physical key tall, so the status tile is drawn in key
  // coordinates (144) and scaled to the LCD height (196): it looks the same size as the keys.
  const tile = H;
  const k = tile / KEY_SIZE;
  const numStr = number === null ? "·" : String(number);
  const tileBody = [
    `<rect width="${KEY_SIZE}" height="${KEY_SIZE}" rx="18" fill="${bg}"/>`,
    // inverted like the focused key's badge: the LCD always shows the focused agent
    `<circle cx="36" cy="36" r="24" fill="#ffffff"/>`,
    text(36, 47, numStr.length > 1 ? 26 : 32, bg, numStr, { anchor: "middle", bold: true }),
    badgeSvg(agent.kind, 112, 34, 19),
    ...wrapText(strings.status[agent.status], 21, 120).map((line, i) => text(14, 96 + i * 25, 21, "#ffffff", line, { bold: true })),
  ].join("");
  parts.push(`<g transform="scale(${k.toFixed(4)})">${tileBody}</g>`);

  const x = tile + 14;
  const maxW = W - x - 10;
  const title = agent.title || agent.label || agent.id;
  const titleLines = wrapText(title, 20, maxW);
  titleLines.forEach((line, i) => parts.push(text(x, 30 + i * 25, 20, "#fafafa", line, { bold: true })));
  const activityTop = 30 + titleLines.length * 25 + 2;
  if (m.prompt && agent.status === "blocked") {
    // the pending dialog: its question, then the options on one line ("1 Yes · 2 … · 3 No…")
    const lines: string[] = [];
    if (m.prompt.question) lines.push(fitText(m.prompt.question, 15, maxW));
    lines.push(fitText(m.prompt.options.map((o) => `${o.n} ${o.text}`).join(" · "), 15, maxW));
    lines.slice(0, titleLines.length > 1 ? 1 : 2).forEach((line, i) =>
      parts.push(text(x, activityTop + i * 19, 15, i === lines.length - 1 ? "#fde68a" : "#d4d4d8", line)),
    );
  } else if (agent.activity) {
    wrapText(agent.activity, 15, maxW, titleLines.length > 1 ? 1 : 2).forEach((line, i) =>
      parts.push(text(x, activityTop + i * 19, 15, "#d4d4d8", line)),
    );
  }
  const meta = [kindLabel(agent.kind), agent.label, sub, m.elapsedMs === null ? null : strings.elapsed(m.elapsedMs)]
    .filter(Boolean)
    .join(" · ");
  parts.push(text(x, H - 46, 14, "#a1a1aa", fitText(meta, 14, maxW)));
  parts.push(footerSvg(m.notice ?? null, countsText, tile + 6, W - tile - 6));
  return svg(parts.join(""), W, H);
}

/** Bottom line of the LCD from `x`, `w` wide: the agent summary, or a short notice banner. */
function footerSvg(notice: { readonly text: string; readonly ok: boolean } | null, counts: string, x: number, w: number): string {
  const H = LCD_HEIGHT;
  if (notice) {
    return (
      `<rect x="${x}" y="${H - 32}" width="${w}" height="32" rx="10" fill="${notice.ok ? "#15803d" : "#b45309"}"/>` +
      text(x + 10, H - 10, 15, "#ffffff", fitText(notice.text, 15, w - 20), { bold: true })
    );
  }
  return text(x + 8, H - 14, 14, "#71717a", fitText(counts, 14, w - 16));
}
