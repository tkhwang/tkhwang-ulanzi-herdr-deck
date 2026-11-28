// Reads a pending choice menu from an agent's screen, e.g. Claude Code's permission dialog:
//
//    Do you want to proceed?
//    ❯ 1. Yes
//      2. Yes, and don't ask again for this command
//      3. No, and tell Claude what to do differently (esc)
//
// herdr's "blocked" only says a dialog is up; this tells us what it asks and which option is
// the plain "Yes", so Approve never answers a question it does not understand.

export interface PromptOption {
  readonly n: number;
  readonly text: string;
  /** The option under the cursor (❯ / > marker). */
  readonly selected: boolean;
}

export interface Prompt {
  /** Nearest non-empty line above the options, if any. */
  readonly question: string | null;
  readonly options: PromptOption[];
}

const OPTION = /^\s*(?:[│|]\s*)?([❯›>▶])?\s*(\d{1,2})[.)]\s+(.+?)\s*(?:[│|]\s*)?$/;
const FRAME = /^[\s│|─━╭╮╰╯┌┐└┘═]*$/;

/** The last numbered menu (1, 2, 3, ...) on the screen, or null. */
export function parsePrompt(screen: string): Prompt | null {
  const lines = screen.split("\n");
  for (let end = lines.length - 1; end >= 0; end--) {
    // find the bottom of a menu, then walk up while numbers count down to 1
    const m = OPTION.exec(lines[end] ?? "");
    if (!m) continue;
    const options: PromptOption[] = [];
    let i = end;
    let expected = Number(m[2]);
    while (i >= 0 && expected >= 1) {
      const o = OPTION.exec(lines[i] ?? "");
      if (!o || Number(o[2]) !== expected) break;
      options.unshift({ n: expected, text: (o[3] ?? "").trim(), selected: Boolean(o[1]) });
      expected--;
      i--;
    }
    if (expected !== 0 || options.length < 2) continue; // not a complete 1..N menu
    let question: string | null = null;
    for (let q = i; q >= 0 && q >= i - 3; q--) {
      const line = (lines[q] ?? "").replace(/[│|]/g, "").trim();
      if (line && !FRAME.test(line)) {
        question = line;
        break;
      }
    }
    return { question, options };
  }
  return null;
}

/**
 * Option number of the plain "Yes", if the menu has one. Only a bare "Yes" counts: any option
 * that adds to it ("Yes, and don't ask again", "Yes (allow all edits during this session)")
 * grants more than this one answer and is never chosen.
 */
export function approveOption(prompt: Prompt): number | null {
  const yes = prompt.options.find((o) => /^yes[.!]?$/i.test(o.text));
  return yes ? yes.n : null;
}

/** Same dialog still up: same question and option texts. */
export function samePrompt(a: Prompt | null, b: Prompt | null): boolean {
  if (!a || !b) return false;
  return a.question === b.question && a.options.length === b.options.length && a.options.every((o, i) => o.text === b.options[i]?.text);
}
