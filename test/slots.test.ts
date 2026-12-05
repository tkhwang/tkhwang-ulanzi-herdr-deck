import { describe, expect, it } from "vitest";

import { assignSlots, orderKeys, uniqueNames, type SlotView } from "../src/core/slots.js";
import { agent } from "./helpers.js";

describe("orderKeys", () => {
  it("orders D200 folder keys row by row, left to right", () => {
    const folder = ["4_1", "0_1", "3_0", "1_0", "2_1", "4_0", "1_1", "2_0", "3_1"];
    expect(orderKeys(folder)).toEqual(["1_0", "2_0", "3_0", "4_0", "0_1", "1_1", "2_1", "3_1", "4_1"]);
  });

  it("compares numerically, not as strings", () => {
    expect(orderKeys(["10_0", "2_0"])).toEqual(["2_0", "10_0"]);
  });
});

describe("assignSlots", () => {
  /** n agents, each alone in its own space. */
  const ids = (n: number) => Array.from({ length: n }, (_, i) => agent(`t${i + 1}`, { workspaceId: `sp${i + 1}` }));
  const shown = (views: SlotView[]) => views.map((v) => (v.kind === "agent" ? `${v.number}:${v.agent.id}` : v.kind));

  it("packs agents in source order and leaves the rest empty, numbered by space", () => {
    const { views, pages } = assignSlots(ids(3), 5);
    expect(shown(views)).toEqual(["1:t1", "2:t2", "3:t3", "empty", "empty"]);
    expect(pages).toBe(1);
  });

  it("gives agents of one space the same number and a name that tells them apart", () => {
    const agents = [
      agent("t238", { workspaceId: "spA", label: "ulanzi-deck", subLabel: null }),
      agent("t24w", { workspaceId: "spB", label: "tk-octo", subLabel: "enhance-task-suggestion" }),
      agent("t24x", { workspaceId: "spB", label: "tk-octo", subLabel: "resume-started-task" }),
    ];
    const { views } = assignSlots(agents, 4);
    expect(views).toEqual([
      { kind: "agent", number: 1, sub: null, agent: agents[0] },
      { kind: "agent", number: 2, sub: "enhance-task-suggestion", agent: agents[1] },
      { kind: "agent", number: 2, sub: "resume-started-task", agent: agents[2] },
      { kind: "empty" },
    ]);
  });

  it("keeps a space's agents side by side even when the source interleaves them", () => {
    const agents = [agent("a1", { workspaceId: "spA" }), agent("b1", { workspaceId: "spB" }), agent("a2", { workspaceId: "spA" })];
    expect(shown(assignSlots(agents, 3).views)).toEqual(["1:a1", "1:a2", "2:b1"]);
  });

  it("groups by space name when the space id is unknown (window closed)", () => {
    const agents = [agent("t1", { workspaceId: "", label: "tk-octo" }), agent("t2", { workspaceId: "", label: "tk-octo" })];
    expect(shown(assignSlots(agents, 2).views)).toEqual(["1:t1", "1:t2"]);
  });

  it("names unnamed agents of a shared space by their place in it, and suffixes clashing names", () => {
    const sub = (subLabels: (string | null)[]) =>
      assignSlots(
        subLabels.map((s, i) => agent(`t${i}`, { workspaceId: "sp", subLabel: s })),
        subLabels.length,
      ).views.map((v) => (v.kind === "agent" ? v.sub : null));
    expect(sub([null, null])).toEqual(["#1", "#2"]);
    expect(sub(["main", null])).toEqual(["main", "#2"]);
    expect(sub(["review", "review", "fix"])).toEqual(["review #1", "review #2", "fix"]);
  });

  it("never gives two agents of one space the same name, even against literal names", () => {
    expect(uniqueNames(["#2", null])).toEqual(["#2", "#2 #2"]);
    expect(uniqueNames(["review", "review", "review #1"])).toEqual(["review #1 #1", "review #2", "review #1"]);
    expect(uniqueNames([null, "#1", null])).toEqual(["#1 #1", "#1", "#3"]);
    for (const names of [["#2", null], ["review", "review", "review #1"], [null, "#1", null], ["a", "a", "a"]]) {
      const out = uniqueNames(names);
      expect(new Set(out).size).toBe(out.length);
    }
  });

  it("shifts later agents left when one closes", () => {
    const before = assignSlots(ids(3), 3).views;
    const after = assignSlots([ids(3)[0]!, ids(3)[2]!], 3).views;
    expect(before[1]).toMatchObject({ kind: "agent", agent: { id: "t2" } });
    expect(after[1]).toMatchObject({ kind: "agent", number: 2, agent: { id: "t3" } });
  });

  it("uses every slot for agents when they fit exactly", () => {
    const { views } = assignSlots(ids(9), 9);
    expect(views.every((v) => v.kind === "agent")).toBe(true);
  });

  it("turns the last slot into a more key on overflow, keeping space numbers across pages", () => {
    const p0 = assignSlots(ids(12), 9, 0);
    expect(p0.views.slice(0, 8).map((v) => (v.kind === "agent" ? v.number : null))).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(p0.views[8]).toEqual({ kind: "more", hidden: 4, page: 0, pages: 2 });

    const p1 = assignSlots(ids(12), 9, 1);
    expect(p1.views.slice(0, 4).map((v) => (v.kind === "agent" ? v.number : null))).toEqual([9, 10, 11, 12]);
    expect(p1.views.slice(4, 8).every((v) => v.kind === "empty")).toBe(true);
    expect(p1.views[8]).toEqual({ kind: "more", hidden: 8, page: 1, pages: 2 });
  });

  it("moves a whole space to the next page instead of splitting it", () => {
    // spaces of 3, 3 and 3 agents on 4 slots (3 per page + more): one space per page
    const agents = ["a", "b", "c"].flatMap((sp) => [1, 2, 3].map((n) => agent(`${sp}${n}`, { workspaceId: sp })));
    const pages = [0, 1, 2].map((p) => shown(assignSlots(agents, 4, p).views));
    expect(pages).toEqual([
      ["1:a1", "1:a2", "1:a3", "more"],
      ["2:b1", "2:b2", "2:b3", "more"],
      ["3:c1", "3:c2", "3:c3", "more"],
    ]);
  });

  it("splits a space only when it is larger than a page", () => {
    const agents = [1, 2, 3, 4, 5].map((n) => agent(`a${n}`, { workspaceId: "a" }));
    expect(shown(assignSlots(agents, 4, 0).views)).toEqual(["1:a1", "1:a2", "1:a3", "more"]);
    expect(shown(assignSlots(agents, 4, 1).views)).toEqual(["1:a4", "1:a5", "empty", "more"]);
  });

  it("wraps the page around and clamps after agents disappear", () => {
    expect(assignSlots(ids(12), 9, 2).page).toBe(0);
    expect(assignSlots(ids(5), 9, 1).page).toBe(0);
  });

  it("handles no slots, and keeps a lone slot on an agent instead of an unreachable more key", () => {
    expect(assignSlots(ids(3), 0).views).toEqual([]);
    const one = assignSlots(ids(3), 1, 2);
    expect(one.views).toEqual([{ kind: "agent", number: 1, sub: null, agent: expect.objectContaining({ id: "t1" }) }]);
    expect(one.pages).toBe(1);
  });
});
