// Slot assignment: physical keys holding the Agent Slot action are numbered in reading
// order, and agents are packed into them in source order (closing one shifts the rest left).
import type { Agent } from "./source.js";

export type SlotView =
  | { readonly kind: "agent"; readonly number: number; readonly agent: Agent }
  | { readonly kind: "empty"; readonly number: number }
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

export interface Page {
  readonly views: SlotView[];
  /** Page actually shown (the requested one clamped to what exists). */
  readonly page: number;
  readonly pages: number;
}

/**
 * Fill `slotCount` slots from `agents`. When they do not fit, the last slot becomes a
 * "more" key and each page shows `slotCount - 1` agents; numbers stay global (page 2
 * starts after page 1's last number) so a number always means the same agent.
 */
export function assignSlots(agents: readonly Agent[], slotCount: number, page = 0): Page {
  if (slotCount <= 0) return { views: [], page: 0, pages: 1 };
  if (agents.length <= slotCount) {
    const views: SlotView[] = Array.from({ length: slotCount }, (_, i) => {
      const agent = agents[i];
      return agent ? { kind: "agent", number: i + 1, agent } : { kind: "empty", number: i + 1 };
    });
    return { views, page: 0, pages: 1 };
  }
  const perPage = slotCount - 1;
  if (perPage === 0) {
    // A lone slot cannot hold both an agent and a "more" key; a "more" key alone would reach no
    // agent. Show the first agent; the others stay reachable with Next waiting and in herdr.
    return { views: [{ kind: "agent", number: 1, agent: agents[0] as Agent }], page: 0, pages: 1 };
  }
  const pages = Math.ceil(agents.length / perPage);
  const shown = ((page % pages) + pages) % pages;
  const start = shown * perPage;
  const views: SlotView[] = [];
  for (let i = 0; i < perPage; i++) {
    const agent = agents[start + i];
    views.push(agent ? { kind: "agent", number: start + i + 1, agent } : { kind: "empty", number: start + i + 1 });
  }
  const onPage = Math.min(perPage, agents.length - start);
  views.push({ kind: "more", hidden: agents.length - onPage, page: shown, pages });
  return { views, page: shown, pages };
}
