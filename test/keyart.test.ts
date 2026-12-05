import { describe, expect, it } from "vitest";

import { fitLabel, fitText, kindBadge, kindLabel, labelSvg, lcdSvg, slotSvg, STATUS_STYLE, wrapText } from "../src/deck/keyart.js";
import { agent } from "./helpers.js";

describe("slotSvg", () => {
  it("paints the status colour with number, kind, status label and folder", () => {
    const svg = slotSvg({ kind: "agent", number: 3, sub: null, agent: agent("t1", { status: "working", label: "feat-setup-repo" }) }, { lang: "ko" });
    expect(svg).toContain(`fill="${STATUS_STYLE.working.bg}"`);
    expect(svg).toContain(">3</text>");
    expect(svg).toContain('fill="#c15f3c" stroke="#ffffff"'); // Claude badge
    expect(svg).toContain(">C</text>");
    expect(svg).toContain(">진행 중</text>");
    expect(svg).toContain(">feat-setup-repo</text>");
  });

  it("marks the focused agent with a white border and an inverted badge, keeping the status colour", () => {
    const plain = slotSvg({ kind: "agent", number: 1, sub: null, agent: agent("t1", { status: "idle" }) });
    const focused = slotSvg({ kind: "agent", number: 1, sub: null, agent: agent("t1", { status: "idle", focused: true }) });
    expect(plain).not.toContain('stroke="#ffffff" stroke-width="8"');
    expect(focused).toContain('stroke="#ffffff" stroke-width="8"');
    expect(focused).toContain('<circle cx="36" cy="36" r="24" fill="#ffffff"/>');
    expect(focused).toContain(`fill="${STATUS_STYLE.idle.bg}"`);
  });

  it("blinks only blocked agents, and keeps the focus border on both frames", () => {
    const blocked = agent("t1", { status: "blocked", focused: true });
    const a = slotSvg({ kind: "agent", number: 1, sub: null, agent: blocked }, { blinkAlt: false });
    const b = slotSvg({ kind: "agent", number: 1, sub: null, agent: blocked }, { blinkAlt: true });
    expect(a).toContain(`fill="${STATUS_STYLE.blocked.bg}"`);
    expect(b).toContain(`fill="${STATUS_STYLE.blocked.bgAlt}"`);
    expect(b).toContain('stroke-width="8"');

    const working = agent("t1", { status: "working" });
    expect(slotSvg({ kind: "agent", number: 1, sub: null, agent: working }, { blinkAlt: true })).toBe(
      slotSvg({ kind: "agent", number: 1, sub: null, agent: working }, { blinkAlt: false }),
    );
  });

  it("writes status and navigation text in English by default", () => {
    expect(slotSvg({ kind: "agent", number: 1, sub: null, agent: agent("t1", { status: "blocked" }) })).toContain(">Needs input</text>");
    expect(slotSvg({ kind: "more", hidden: 2, page: 1, pages: 3 })).toContain(">Next 2/3</text>");
  });

  it("puts the space name above the name that tells agents of one space apart", () => {
    const svg = slotSvg({ kind: "agent", number: 2, sub: "enhance-task-suggestion", agent: agent("t1", { label: "tk-octo" }) });
    expect(svg).toContain(">2</text>");
    expect(svg).toMatch(/y="110"[^>]*>tk-octo<\/text>/);
    expect(svg).toMatch(/y="128"[^>]*>enhance-task-s.*…<\/text>/);
  });

  it("keeps the place suffix visible when a shared name is cut", () => {
    const a = slotSvg({ kind: "agent", number: 2, sub: "enhance-task-suggestion #1", agent: agent("t1") });
    const b = slotSvg({ kind: "agent", number: 2, sub: "enhance-task-suggestion #2", agent: agent("t2") });
    expect(a).toMatch(/>enhance-.*… #1<\/text>/);
    expect(b).toMatch(/>enhance-.*… #2<\/text>/);
    expect(fitLabel("short #1", 15, 118)).toBe("short #1");
    expect(fitLabel("a-very-long-name-without-suffix", 15, 118)).toBe(fitText("a-very-long-name-without-suffix", 15, 118));
  });

  it("escapes markup in labels", () => {
    expect(slotSvg({ kind: "agent", number: 1, sub: null, agent: agent("t1", { label: "a<b>&c" }) })).toContain("a&lt;b&gt;&amp;c");
  });

  it("draws empty and more keys", () => {
    expect(slotSvg({ kind: "empty" })).not.toContain("<text");
    const more = slotSvg({ kind: "more", hidden: 5, page: 0, pages: 2 }, { lang: "ko" });
    expect(more).toContain(">+5</text>");
    expect(more).toContain(">다음 1/2</text>");
  });
});

describe("kindBadge", () => {
  it("gives Claude, Codex and Grok their own colour and initial", () => {
    expect(kindBadge("claude-code")).toEqual({ letter: "C", color: "#c15f3c" });
    expect(kindBadge("codex")).toEqual({ letter: "X", color: "#0a0a0a" });
    expect(kindBadge("grok-cli")).toEqual({ letter: "G", color: "#7c3aed" });
  });

  it("uses a neutral badge for other kinds and none when unknown", () => {
    expect(kindBadge("opencode")).toEqual({ letter: "O", color: "#52525b" });
    expect(kindBadge(null)).toBeNull();
  });
});

describe("text helpers", () => {
  it("shortens known kinds and passes unknown ones through", () => {
    expect(kindLabel("claude-code")).toBe("Claude");
    expect(kindLabel("aider")).toBe("aider");
    expect(kindLabel(null)).toBe("");
  });

  it("cuts long text with an ellipsis, counting Hangul as wide", () => {
    expect(fitText("short", 17, 116)).toBe("short");
    expect(fitText("a-very-long-folder-name-here", 17, 116)).toMatch(/…$/);
    const hangul = fitText("세션지식그래프관계탐색기", 17, 116);
    expect(hangul.endsWith("…")).toBe(true);
    expect([...hangul].length).toBeLessThanOrEqual(7);
  });

  it("wraps folder names onto two lines, preferring separators", () => {
    expect(wrapText("feat-setup-repo", 15, 118)).toEqual(["feat-setup-repo"]);
    expect(wrapText("feature-cpq-task-a-long", 15, 118)).toEqual(["feature-cpq-", "task-a-long"]);
    const long = wrapText("monask-fullstack-master-worktree-feature", 15, 118);
    expect(long).toHaveLength(2);
    expect(long[1]).toMatch(/…$/);
  });
});

describe("lcdSvg", () => {
  const counts = { blocked: 1, working: 2, total: 4 };

  it("shows the focused agent's number, status, title, activity and meta", () => {
    const a = agent("t13", { status: "blocked", focused: true, label: "feat-setup-repo", title: "Herdr Ulanzi 연동", activity: "Running tests" });
    const svg = lcdSvg({ focused: { agent: a, number: 2 }, counts, elapsedMs: 5 * 60_000, lang: "ko" });
    expect(svg).toContain('width="458" height="196"');
    expect(svg).toContain(`fill="${STATUS_STYLE.blocked.bg}"`);
    expect(svg).toContain(">2</text>");
    expect(svg).toContain(">응답 필요</text>");
    expect(svg).toContain(">Herdr Ulanzi 연동</text>");
    expect(svg).toContain(">Running tests</text>");
    expect(svg).toContain(">Claude · feat-setup-repo · 5분째</text>");
    expect(svg).toContain(">응답 필요 1 · 진행 중 2 · 전체 4</text>");
  });

  it("falls back to the label when there is no title, and a dot when the space number is unknown", () => {
    const a = agent("t13", { focused: true, label: "skills" });
    const svg = lcdSvg({ focused: { agent: a, number: null }, counts, elapsedMs: null, lang: "en" });
    expect(svg).toContain(">·</text>");
    expect(svg).toContain(">skills</text>");
    expect(svg).toContain(">Claude · skills</text>");
  });

  it("adds the name that tells the agent apart inside its space to the meta line", () => {
    const a = agent("t24w", { focused: true, label: "tk-octo", title: "start-task" });
    const svg = lcdSvg({ focused: { agent: a, number: 2, sub: "enhance-task" }, counts, elapsedMs: null, lang: "en" });
    expect(svg).toContain(">2</text>");
    expect(svg).toContain(">Claude · tk-octo · enhance-task</text>");
  });

  it("says so when no agent is focused", () => {
    expect(lcdSvg({ focused: null, counts, elapsedMs: null, lang: "en" })).toContain(">No agent focused</text>");
  });
});

describe("labelSvg", () => {
  it("wraps long shared-key labels onto two lines", () => {
    const svg = labelSvg("Next waiting", "#000");
    expect(svg).toContain(">Next</text>");
    expect(svg).toContain(">waiting</text>");
  });
});

describe("lcdSvg kind badge", () => {
  it("shows the same kind badge as the keys", () => {
    const counts = { blocked: 0, working: 1, total: 1 };
    const svg = lcdSvg({ focused: { agent: agent("t1", { focused: true, kind: "codex" }), number: 1 }, counts, elapsedMs: null, lang: "en" });
    expect(svg).toContain('fill="#0a0a0a" stroke="#ffffff"');
    expect(svg).toContain(">X</text>");
  });
});
