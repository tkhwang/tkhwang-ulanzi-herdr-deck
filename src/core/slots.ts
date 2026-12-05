// Slot assignment: physical keys holding the Agent Slot action are filled in reading order, one
// agent per key, agents of one space side by side (closing one shifts the rest left). A key's
// number is its space's number, so keys of one space share it.
import type { Agent } from "./source.js";

/** An agent with the number and second name line its key shows. */
export interface Placed {
  readonly agent: Agent;
  /** Space number: spaces that hold agents, counted from 1 in source order. */
  readonly number: number;
  /** Tells the agent apart inside its space; null when the space holds only this agent. */
  readonly sub: string | null;
}

export type SlotView =
  | ({ readonly kind: "agent" } & Placed)
  | { readonly kind: "empty" }
  /** Last slot when agents overflow: pressing it shows the next page. */
  | { readonly kind: "more"; readonly hidden: number; readonly page: number; readonly pages: number };

/** "col_row" -> [col, row]; unknown shapes sort last. */
function parseKey(key: string): [number, number] {
  const m = /^(\d+)_(\d+)$/.exec(key);
  return m ? [Number(m[1]), Number(m[2])] : [Number.MAX_SAFE_INTEGER, Number.MAX_SAFE_INTEGER];
}

/** Keys in reading order: top row first, left to right. */
export function orderKeys(keys: Iterable<string>): string[] {
  return [...keys].sort((a, b) => {
    const [ca, ra] = parseKey(a);
    const [cb, rb] = parseKey(b);
    return ra - rb || ca - cb;
  });
}

/** Without the window (hc fallback) the space id is unknown: its name stands in. */
const spaceKey = (a: Agent) => a.workspaceId || a.label || a.id;

/**
 * Agents grouped by space, spaces in order of first appearance and agents in source order within
 * each, with each one's space number and second name line.
 */
export function placeAgents(agents: readonly Agent[]): Placed[][] {
  const groups = new Map<string, Agent[]>();
  for (const a of agents) {
    const key = spaceKey(a);
    const group = groups.get(key);
    if (group) group.push(a);
    else groups.set(key, [a]);
  }
  return [...groups.values()].map((group, gi) => {
    if (group.length === 1) return [{ agent: group[0] as Agent, number: gi + 1, sub: null }];
    const subs = uniqueNames(group.map((a) => a.subLabel?.trim() || null));
    return group.map((agent, i) => ({ agent, number: gi + 1, sub: subs[i] as string }));
  });
}

/**
 * Names that tell the agents of one space apart, all different. A name only one agent has stays
 * as it is; a name several share gets its place in the space (" #2"); no name becomes "#2".
 * Anything still taken after that (a literal "review #1") gets the place again until it is free.
 */
export function uniqueNames(names: readonly (string | null)[]): string[] {
  const count = new Map<string, number>();
  for (const n of names) if (n) count.set(n, (count.get(n) ?? 0) + 1);
  const used = new Set<string>();
  const out: (string | null)[] = names.map((n) => (n && count.get(n) === 1 ? n : null));
  for (const n of out) if (n) used.add(n);
  names.forEach((n, i) => {
    if (out[i]) return;
    const place = `#${i + 1}`;
    let name = n ? `${n} ${place}` : place;
    while (used.has(name)) name = `${name} ${place}`;
    used.add(name);
    out[i] = name;
  });
  return out as string[];
}

/** Cut spaces into pages of `perPage`, never splitting a space that fits on one page. */
function paginate(groups: readonly Placed[][], perPage: number): Placed[][] {
  const pages: Placed[][] = [];
  let current: Placed[] = [];
  for (const group of groups) {
    if (current.length > 0 && current.length + group.length > perPage) {
      pages.push(current);
      current = [];
    }
    for (const p of group) {
      if (current.length === perPage) {
        pages.push(current); // a space larger than a page: only then does it split
        current = [];
      }
      current.push(p);
    }
  }
  if (current.length > 0) pages.push(current);
  return pages;
}

export interface Page {
  readonly views: SlotView[];
  /** Page actually shown (the requested one clamped to what exists). */
  readonly page: number;
  readonly pages: number;
}

/**
 * Fill `slotCount` slots from `agents`. When they do not fit, the last slot becomes a "more" key
 * and each page shows up to `slotCount - 1` agents, whole spaces at a time. Numbers are space
 * numbers on every page, so a number always means the same space.
 */
export function assignSlots(agents: readonly Agent[], slotCount: number, page = 0): Page {
  if (slotCount <= 0) return { views: [], page: 0, pages: 1 };
  const groups = placeAgents(agents);
  const placed = groups.flat();
  const fill = (items: readonly Placed[], length: number): SlotView[] =>
    Array.from({ length }, (_, i) => {
      const p = items[i];
      return p ? { kind: "agent", ...p } : { kind: "empty" };
    });
  if (placed.length <= slotCount) return { views: fill(placed, slotCount), page: 0, pages: 1 };
  const perPage = slotCount - 1;
  if (perPage === 0) {
    // A lone slot cannot hold both an agent and a "more" key; a "more" key alone would reach no
    // agent. Show the first agent; the others stay reachable with Next waiting and in herdr.
    return { views: fill(placed, 1), page: 0, pages: 1 };
  }
  const chunks = paginate(groups, perPage);
  const pages = chunks.length;
  const shown = ((page % pages) + pages) % pages;
  const onPage = chunks[shown] as Placed[];
  const views = fill(onPage, perPage);
  views.push({ kind: "more", hidden: placed.length - onPage.length, page: shown, pages });
  return { views, page: shown, pages };
}
