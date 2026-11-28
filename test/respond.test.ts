import { describe, expect, it } from "vitest";

import { approve, deny, nextWaiting, responseKeys, type RespondDeps } from "../src/core/respond.js";
import type { Agent, AgentSource } from "../src/core/source.js";
import { agent } from "./helpers.js";

const MENU = "Do you want to proceed?\n❯ 1. Yes\n  2. Yes, and don't ask again\n  3. No, and tell Claude what to do differently (esc)";

/** Scriptable source: `screens` are returned by read() in order (last one repeats). */
function fakeSource(init: { agents: Agent[]; screens?: string[]; afterKeys?: (keys: readonly string[]) => void }) {
  const state = { agents: init.agents, sent: [] as string[][], focused: [] as string[], reads: 0 };
  const screens = init.screens ?? [MENU];
  const source: AgentSource = {
    list: async () => state.agents,
    get: async (id) => state.agents.find((a) => a.id === id) ?? null,
    focus: async (id) => void state.focused.push(id),
    read: async () => screens[Math.min(state.reads++, screens.length - 1)] ?? "",
    sendKeys: async (_id, keys) => {
      state.sent.push([...keys]);
      init.afterKeys?.(keys);
    },
    watch: () => () => {},
  };
  return { source, state };
}

const deps = (source: AgentSource): RespondDeps => ({ source, settle: async () => {} });
const blocked = (id = "t1", extra: Partial<Agent> = {}) => agent(id, { status: "blocked", focused: true, stateChangeSeq: 100, ...extra });

describe("responseKeys", () => {
  it("reads the dialog for Claude and falls back to Enter / Esc for others", () => {
    expect(responseKeys("claude-code")).toEqual({ approve: "menu", deny: ["esc"] });
    expect(responseKeys("aider")).toEqual({ approve: ["enter"], deny: ["esc"] });
    expect(responseKeys(null)).toEqual({ approve: ["enter"], deny: ["esc"] });
  });

  it("lets config override per kind substring", () => {
    const o = { codex: { approve: ["y", "enter"], deny: ["n", "enter"] }, claude: { deny: ["3"] } };
    expect(responseKeys("codex", o)).toEqual({ approve: ["y", "enter"], deny: ["n", "enter"] });
    expect(responseKeys("claude-code", o)).toEqual({ approve: "menu", deny: ["3"] });
  });
});

describe("approve", () => {
  it("presses the plain Yes number when the number submits the dialog", async () => {
    const { source, state } = fakeSource({
      agents: [blocked()],
      screens: [MENU, "working…"], // after "1" the dialog is gone
    });
    const out = await approve(deps(source), { id: "t1", stateChangeSeq: 100 });
    expect(out).toMatchObject({ ok: true, action: "approved", keys: ["1"] });
    expect(state.sent).toEqual([["1"]]);
  });

  it("adds Enter only when the same dialog is still up with Yes selected", async () => {
    const { source, state } = fakeSource({ agents: [blocked()], screens: [MENU, MENU] });
    await approve(deps(source), { id: "t1", stateChangeSeq: 100 });
    expect(state.sent).toEqual([["1"], ["enter"]]);
  });

  it("never presses Enter on a different dialog that appeared meanwhile", async () => {
    const other = "Do you want to make this edit?\n❯ 1. Yes\n  2. No";
    const { source, state } = fakeSource({ agents: [blocked()], screens: [MENU, other] });
    await approve(deps(source), { id: "t1", stateChangeSeq: 100 });
    expect(state.sent).toEqual([["1"]]);
  });

  it("never presses Enter once the status changed", async () => {
    const f = fakeSource({ agents: [blocked()], screens: [MENU, MENU] });
    const src: AgentSource = { ...f.source, sendKeys: async (_id, k) => { f.state.sent.push([...k]); f.state.agents = [blocked("t1", { stateChangeSeq: 200 })]; } };
    await approve(deps(src), { id: "t1", stateChangeSeq: 100 });
    expect(f.state.sent).toEqual([["1"]]);
  });

  it("refuses when focus moved to another agent since the deck showed it", async () => {
    const { source, state } = fakeSource({ agents: [blocked("t2")] });
    expect(await approve(deps(source), { id: "t1", stateChangeSeq: 100 })).toMatchObject({ ok: false, reason: "stale" });
    expect(state.sent).toEqual([]);
  });

  it("refuses when the dialog is a newer one than the deck showed", async () => {
    const { source, state } = fakeSource({ agents: [blocked("t1", { stateChangeSeq: 999 })] });
    expect(await approve(deps(source), { id: "t1", stateChangeSeq: 100 })).toMatchObject({ ok: false, reason: "stale" });
    expect(state.sent).toEqual([]);
  });

  it("refuses when nothing is focused or the focused agent is not blocked", async () => {
    expect(await approve(deps(fakeSource({ agents: [agent("t1")] }).source), null)).toMatchObject({ reason: "no-focus" });
    const working = fakeSource({ agents: [agent("t1", { focused: true, status: "working" })] });
    expect(await approve(deps(working.source), { id: "t1", stateChangeSeq: 100 })).toMatchObject({ reason: "not-blocked" });
    expect(working.state.sent).toEqual([]);
  });

  it("refuses an agent the deck did not show, or showed without a consistent observation", async () => {
    const a = fakeSource({ agents: [blocked()] });
    expect(await approve(deps(a.source), null)).toMatchObject({ ok: false, reason: "stale" });
    expect(await deny(deps(a.source), null)).toMatchObject({ ok: false, reason: "stale" });
    expect(await approve(deps(a.source), { id: "t1", stateChangeSeq: 0 })).toMatchObject({ ok: false, reason: "stale" });
    expect(a.state.sent).toEqual([]);
  });

  it("refuses when the dialog on screen is not the one the LCD showed", async () => {
    const other = "Do you want to make this edit?\n❯ 1. Yes\n  2. No";
    const { source, state } = fakeSource({ agents: [blocked()], screens: [other] });
    const shownPrompt = (await import("../src/core/prompt.js")).parsePrompt(MENU);
    expect(await approve(deps(source), { id: "t1", stateChangeSeq: 100, prompt: shownPrompt })).toMatchObject({ reason: "stale" });
    expect(state.sent).toEqual([]);
  });

  it("refuses when a newer dialog replaces the validated one before the number is sent", async () => {
    const f = fakeSource({ agents: [blocked()] });
    let gets = 0;
    const src: AgentSource = {
      ...f.source,
      // validation sees seq 100; the re-check right after reading the screen sees a newer report
      get: async (id) => (gets++ === 0 ? (f.state.agents.find((a) => a.id === id) ?? null) : blocked("t1", { stateChangeSeq: 200 })),
    };
    expect(await approve(deps(src), { id: "t1", stateChangeSeq: 100 })).toMatchObject({ reason: "stale" });
    expect(f.state.sent).toEqual([]);
  });

  it("refuses free-form questions and unreadable screens", async () => {
    const q = fakeSource({ agents: [blocked()], screens: ["Which one?\n❯ 1. Folder\n  2. Page"] });
    expect(await approve(deps(q.source), { id: "t1", stateChangeSeq: 100 })).toMatchObject({ reason: "no-yes" });
    const none = fakeSource({ agents: [blocked()], screens: ["no menu here"] });
    expect(await approve(deps(none.source), { id: "t1", stateChangeSeq: 100 })).toMatchObject({ reason: "unreadable" });
    expect([...q.state.sent, ...none.state.sent]).toEqual([]);
  });

  it("sends configured keys as-is for other kinds", async () => {
    const { source, state } = fakeSource({ agents: [blocked("t1", { kind: "codex" })] });
    await approve({ source, overrides: { codex: { approve: ["y", "enter"] } } }, { id: "t1", stateChangeSeq: 100 });
    expect(state.sent).toEqual([["y", "enter"]]);
  });
});

describe("deny", () => {
  it("sends Esc to the focused blocked agent", async () => {
    const { source, state } = fakeSource({ agents: [blocked()] });
    expect(await deny(deps(source), { id: "t1", stateChangeSeq: 100 })).toMatchObject({ ok: true, action: "denied" });
    expect(state.sent).toEqual([["esc"]]);
  });

  it("refuses a stale target", async () => {
    const { source, state } = fakeSource({ agents: [blocked("t2")] });
    expect(await deny(deps(source), { id: "t1", stateChangeSeq: 100 })).toMatchObject({ reason: "stale" });
    expect(state.sent).toEqual([]);
  });
});

describe("nextWaiting", () => {
  it("focuses the next blocked agent after the focused one, wrapping around", async () => {
    const list = [
      agent("t1", { status: "blocked" }),
      agent("t2", { focused: true }),
      agent("t3", { status: "working" }),
      agent("t4", { status: "blocked" }),
    ];
    const a = fakeSource({ agents: list });
    expect(await nextWaiting(deps(a.source))).toMatchObject({ ok: true, agent: { id: "t4" } });

    const b = fakeSource({ agents: list.map((x) => ({ ...x, focused: x.id === "t4" })) });
    expect(await nextWaiting(deps(b.source))).toMatchObject({ agent: { id: "t1" } });
    expect([...a.state.focused, ...b.state.focused]).toEqual(["t4", "t1"]);
  });

  it("reports when nobody is waiting", async () => {
    expect(await nextWaiting(deps(fakeSource({ agents: [agent("t1")] }).source))).toMatchObject({ ok: false, reason: "none-waiting" });
  });
});
