import { describe, expect, it } from "vitest";

import { approveOption, parsePrompt, samePrompt } from "../src/core/prompt.js";

const claudePermission = `
⏺ Bash(pnpm check)
  ⎿  Running…

╭───────────────────────────────────────────────────────────────╮
│ Bash command                                                  │
│                                                               │
│   pnpm check                                                  │
│   Run typecheck, tests and build                              │
│                                                               │
│ Do you want to proceed?                                       │
│ ❯ 1. Yes                                                      │
│   2. Yes, and don't ask again for pnpm check commands         │
│   3. No, and tell Claude what to do differently (esc)         │
╰───────────────────────────────────────────────────────────────╯
`;

const plainMenu = `Edit file src/app.ts?
 Do you want to make this edit to app.ts?
 ❯ 1. Yes
   2. Yes, allow all edits during this session (shift+tab)
   3. No, and tell Claude what to do differently (esc)
`;

const question = `Which layout should we use?
❯ 1. Folder with 9 agents
  2. Full page with 10 agents
  3. Type something.
`;

describe("parsePrompt", () => {
  it("reads Claude Code's boxed permission dialog", () => {
    const p = parsePrompt(claudePermission);
    expect(p?.question).toBe("Do you want to proceed?");
    expect(p?.options.map((o) => [o.n, o.text, o.selected])).toEqual([
      [1, "Yes", true],
      [2, "Yes, and don't ask again for pnpm check commands", false],
      [3, "No, and tell Claude what to do differently (esc)", false],
    ]);
  });

  it("reads an unboxed menu and tracks the cursor", () => {
    const p = parsePrompt(plainMenu.replace("❯ 1. Yes", "  1. Yes").replace("   2. Yes, allow", " ❯ 2. Yes, allow"));
    expect(p?.options.map((o) => o.selected)).toEqual([false, true, false]);
  });

  it("returns null without a complete 1..N menu", () => {
    expect(parsePrompt("just output\n2. second\n3. third")).toBeNull();
    expect(parsePrompt("1. only one option")).toBeNull();
    expect(parsePrompt("")).toBeNull();
  });

  it("uses the last menu on screen", () => {
    const p = parsePrompt(`old:\n❯ 1. A\n  2. B\n\nnew:\n❯ 1. Yes\n  2. No`);
    expect(p?.options.map((o) => o.text)).toEqual(["Yes", "No"]);
    expect(p?.question).toBe("new:");
  });
});

describe("approveOption", () => {
  it("picks the plain Yes, never the don't-ask-again one", () => {
    expect(approveOption(parsePrompt(claudePermission)!)).toBe(1);
    expect(approveOption(parsePrompt(plainMenu)!)).toBe(1);
  });

  it("never picks a Yes that grants more than this one answer", () => {
    const sessionWide = parsePrompt("Make this edit?\n❯ 1. Yes (allow all edits during this session)\n  2. No");
    expect(approveOption(sessionWide!)).toBeNull();
    const bare = parsePrompt("Proceed?\n  1. Yes, and don't ask again\n❯ 2. Yes.\n  3. No");
    expect(approveOption(bare!)).toBe(2);
  });

  it("finds no approval in a free-form question", () => {
    expect(approveOption(parsePrompt(question)!)).toBeNull();
  });

  it("finds Yes even when it is not first", () => {
    expect(approveOption(parsePrompt("Proceed?\n❯ 1. No\n  2. Yes")!)).toBe(2);
  });
});

describe("samePrompt", () => {
  it("compares question and option texts, not the cursor", () => {
    const a = parsePrompt(plainMenu);
    const b = parsePrompt(plainMenu.replace("❯ 1. Yes", "  1. Yes"));
    expect(samePrompt(a, b)).toBe(true);
    expect(samePrompt(a, parsePrompt(claudePermission))).toBe(false);
    expect(samePrompt(a, null)).toBe(false);
  });
});
