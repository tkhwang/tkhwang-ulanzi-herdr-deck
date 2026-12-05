import { describe, expect, it, vi } from "vitest";

import { CliError, type Runner } from "../src/sources/hc/cli.js";
import { agentsFromApp, HcSource, tabLabel, toStatus, type AppLs } from "../src/sources/hc/source.js";

const appLs: AppLs = {
  spaces: [
    {
      id: "sp1",
      name: "monask",
      folder: "/repo/monask",
      tabs: [
        {
          id: "tb1",
          name: "1",
          terminals: [
            { terminal: "t6p", pane: "p1", status: null, app: null, name: null },
            { terminal: "t13", pane: "p2", status: "blocked", app: "claude-code", name: null },
          ],
        },
      ],
    },
    {
      id: "sp2",
      name: "feat-setup-repo",
      folder: "/repo/deck",
      tabs: [{ id: "tb2", name: "1", terminals: [{ terminal: "t1wk", pane: "p3", status: "working", app: "codex", name: "reviewer" }] }],
    },
  ],
};

/** Fake CLI: maps "bin-name args..." to stdout, or throws. */
function fakeRunner(table: Record<string, string | Error>): Runner & { calls: string[] } {
  const calls: string[] = [];
  const run = (async (bin: string, args: readonly string[]) => {
    const cmd = `${bin.split("/").pop()} ${args.join(" ")}`;
    calls.push(cmd);
    const out = table[cmd];
    if (out === undefined) throw new CliError(bin, args, "unexpected call");
    if (out instanceof Error) throw out;
    return out;
  }) as Runner & { calls: string[] };
  run.calls = calls;
  return run;
}

const source = (run: Runner) => new HcSource({ run, hcPath: "/x/hc", herdrAppPath: "/x/herdr-app" });

describe("agentsFromApp", () => {
  it("keeps only terminals that report a status, in window order, with focus from status", () => {
    const agents = agentsFromApp(appLs, { agent: "t1wk" });
    expect(agents.map((a) => [a.id, a.status, a.kind, a.label, a.subLabel, a.focused])).toEqual([
      ["t13", "blocked", "claude-code", "monask", null, false],
      ["t1wk", "working", "codex", "feat-setup-repo", "reviewer", true],
    ]);
  });

  it("names agents of one space by terminal name, else tab name, and drops codex without a status", () => {
    const ls: AppLs = {
      spaces: [
        {
          id: "spB",
          name: "tk-octo",
          folder: "/repo",
          tabs: [
            { id: "tb1", name: "1", terminals: [{ terminal: "t24v", pane: "p1", status: null, app: "codex", name: null }] },
            {
              id: "tb2",
              name: "feat/enhance-task-suggestion",
              terminals: [{ terminal: "t24w", pane: "p2", status: "idle", app: "claude-code", name: null }],
            },
            { id: "tb3", name: "2", terminals: [{ terminal: "t24x", pane: "p3", status: "done", app: "claude-code", name: null }] },
            { id: "tb4", name: "feat/blank", terminals: [{ terminal: "t24y", pane: "p4", status: "idle", app: "claude-code", name: " " }] },
          ],
        },
      ],
    };
    expect(agentsFromApp(ls, {}).map((a) => [a.id, a.label, a.subLabel, a.workspaceId])).toEqual([
      ["t24w", "tk-octo", "enhance-task-suggestion", "spB"],
      ["t24x", "tk-octo", null, "spB"],
      ["t24y", "tk-octo", "blank", "spB"], // a blank terminal name falls back to the tab name
    ]);
  });

  it("shows only tab names that say more than a number", () => {
    expect(tabLabel("feat/resume-started-task")).toBe("resume-started-task");
    expect(tabLabel("intent.md")).toBe("intent.md");
    expect(tabLabel("3")).toBeNull();
    expect(tabLabel(" ")).toBeNull();
    expect(tabLabel(null)).toBeNull();
  });

  it("maps unknown status strings to unknown", () => {
    expect(toStatus("thinking")).toBe("unknown");
    expect(toStatus("error")).toBe("error");
  });
});

describe("HcSource", () => {
  it("list() reads the window order and focus", async () => {
    const run = fakeRunner({ "herdr-app ls": JSON.stringify(appLs), "herdr-app status": JSON.stringify({ agent: "t13" }) });
    const agents = await source(run).list();
    expect(agents.map((a) => `${a.id}${a.focused ? "*" : ""}`)).toEqual(["t13*", "t1wk"]);
  });

  it("list() falls back to hc when the window is closed", async () => {
    const run = fakeRunner({
      "herdr-app ls": new CliError("herdr-app", ["ls"], "no window"),
      "herdr-app status": new CliError("herdr-app", ["status"], "no window"),
      "hc ls --json": JSON.stringify({
        terminals: [
          { address: "t13", agent: "claude-code", cwd: "/r", state: "live", status: "blocked", where: "monask / feat/x" },
          { address: "t15", agent: "zsh", state: "live" },
          { address: "t9", agent: "claude-code", state: "finished", status: "done" },
        ],
      }),
    });
    const agents = await source(run).list();
    expect(agents.map((a) => [a.id, a.status, a.label, a.subLabel, a.focused])).toEqual([["t13", "blocked", "monask", "x", false]]);
  });

  it("get() returns status_ms as the change marker", async () => {
    const run = fakeRunner({
      "hc get t13 --json": JSON.stringify({
        address: "t13",
        state: "live",
        cwd: "/r",
        status: { app: "claude-code", state: "blocked" },
        status_ms: 1795851663199,
        labels: { where: "monask / feat/resume-task" },
      }),
    });
    expect(await source(run).get("t13")).toMatchObject({
      id: "t13",
      status: "blocked",
      stateChangeSeq: 1795851663199,
      label: "monask",
      subLabel: "resume-task",
    });
  });

  it("get() returns null for a finished or missing terminal, but throws when core is down", async () => {
    const finished = fakeRunner({ "hc get t9 --json": JSON.stringify({ address: "t9", state: "finished", status: { state: "done" } }) });
    expect(await source(finished).get("t9")).toBeNull();

    const missing = fakeRunner({ "hc get t9 --json": new CliError("hc", [], "no such terminal"), "hc ls --json": '{"terminals":[]}' });
    expect(await source(missing).get("t9")).toBeNull();

    const down = fakeRunner({ "hc get t9 --json": new CliError("hc", [], "core down"), "hc ls --json": new CliError("hc", [], "core down") });
    await expect(source(down).get("t9")).rejects.toThrow();
  });

  it("focus() asks the window, sendKeys() asks hc", async () => {
    const run = fakeRunner({ "herdr-app do agent.focus --terminal t13": "{}", "hc keys t13 1 enter": "{}" });
    await source(run).focus("t13");
    await source(run).sendKeys("t13", ["1", "enter"]);
    expect(run.calls).toEqual(["herdr-app do agent.focus --terminal t13", "hc keys t13 1 enter"]);
  });

  it("watch() reacts to hc events and restarts the stream when it ends", async () => {
    vi.useFakeTimers();
    try {
      const streams: { onLine: (l: string) => void; onExit: (c: number | null) => void; killed: boolean }[] = [];
      const spawn = ((_bin: string, args: readonly string[], onLine: (l: string) => void, onExit: (c: number | null) => void) => {
        expect(args).toEqual(["events", "--json"]);
        const s = { onLine, onExit, killed: false };
        streams.push(s);
        return { kill: () => (s.killed = true) } as never;
      }) as never;
      const src = new HcSource({ run: fakeRunner({}), hcPath: "hc", herdrAppPath: "herdr-app", spawn, pollIntervalMs: 60_000, retryBaseMs: 100 });
      let changes = 0;
      const stop = src.watch(() => changes++);
      expect(changes).toBe(1); // initial read

      streams[0]?.onLine('{"seq":1}');
      expect(changes).toBe(2);

      streams[0]?.onExit(1);
      await vi.advanceTimersByTimeAsync(100);
      expect(streams).toHaveLength(2);

      stop();
      expect(streams[1]?.killed).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});
