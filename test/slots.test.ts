import { describe, expect, it } from "vitest";

import { assignSlots, orderKeys } from "../src/core/slots.js";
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
  const ids = (n: number) => Array.from({ length: n }, (_, i) => agent(`t${i + 1}`));

  it("packs agents in source order and leaves the rest empty", () => {
    const { views, pages } = assignSlots(ids(3), 5);
    expect(views.map((v) => (v.kind === "agent" ? v.agent.id : v.kind))).toEqual(["t1", "t2", "t3", "empty", "empty"]);
    expect(views.map((v) => ("number" in v ? v.number : null))).toEqual([1, 2, 3, 4, 5]);
    expect(pages).toBe(1);
  });

  it("shifts later agents left when one closes", () => {
    const before = assignSlots([agent("t1"), agent("t2"), agent("t3")], 3).views;
    const after = assignSlots([agent("t1"), agent("t3")], 3).views;
    expect(before[1]).toMatchObject({ kind: "agent", agent: { id: "t2" } });
    expect(after[1]).toMatchObject({ kind: "agent", number: 2, agent: { id: "t3" } });
  });

  it("uses every slot for agents when they fit exactly", () => {
    const { views } = assignSlots(ids(9), 9);
    expect(views.every((v) => v.kind === "agent")).toBe(true);
  });

  it("turns the last slot into a more key on overflow, with global numbers", () => {
    const p0 = assignSlots(ids(12), 9, 0);
    expect(p0.views.slice(0, 8).map((v) => (v.kind === "agent" ? v.number : null))).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(p0.views[8]).toEqual({ kind: "more", hidden: 4, page: 0, pages: 2 });

    const p1 = assignSlots(ids(12), 9, 1);
    expect(p1.views.slice(0, 4).map((v) => (v.kind === "agent" ? v.number : null))).toEqual([9, 10, 11, 12]);
    expect(p1.views.slice(4, 8).every((v) => v.kind === "empty")).toBe(true);
    expect(p1.views[8]).toEqual({ kind: "more", hidden: 8, page: 1, pages: 2 });
  });

  it("wraps the page around and clamps after agents disappear", () => {
    expect(assignSlots(ids(12), 9, 2).page).toBe(0);
    expect(assignSlots(ids(5), 9, 1).page).toBe(0);
  });

  it("handles no slots, and keeps a lone slot on an agent instead of an unreachable more key", () => {
    expect(assignSlots(ids(3), 0).views).toEqual([]);
    const one = assignSlots(ids(3), 1, 2);
    expect(one.views).toEqual([{ kind: "agent", number: 1, agent: expect.objectContaining({ id: "t1" }) }]);
    expect(one.pages).toBe(1);
  });
});
