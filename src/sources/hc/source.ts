// AgentSource for the herdr desktop app.
//   order + focus : `herdr-app ls` / `herdr-app status`  (what the window shows)
//   status detail : `hc get <t> --json`                    (status_ms for the stale-press check)
//   actions       : `herdr-app do agent.focus`, `hc keys`, `hc read` (pending question)
//   change hints  : `hc events --json` (core) + a short poll (window focus/order is not in hc events)
import type { ChildProcess } from "node:child_process";

import type { Agent, AgentSource, AgentStatus } from "../../core/source.js";
import { execRunner, resolveBin, runJson, spawnLines, type Runner } from "./cli.js";

const STATUSES: readonly AgentStatus[] = ["idle", "working", "blocked", "done", "error"];
export const toStatus = (s: unknown): AgentStatus =>
  STATUSES.includes(s as AgentStatus) ? (s as AgentStatus) : "unknown";

// ---- CLI output shapes (herdr-app 0.1.18, hc 0.1.22) ----
export interface AppLsTerminal {
  terminal: string;
  pane: string;
  status: string | null;
  app: string | null;
  name: string | null;
}
export interface AppLs {
  spaces: { id: string; name: string | null; folder: string | null; tabs: { id: string; name: string | null; terminals: AppLsTerminal[] }[] }[];
}
export interface AppStatus {
  /** Terminal address of the agent the window shows; absent when none. */
  agent?: string | null;
}
export interface HcLsTerminal {
  address: string;
  agent?: string | null;
  cwd?: string | null;
  state: string;
  status?: string | null;
  where?: string | null;
}
export interface HcGet {
  address: string;
  state: string;
  cwd?: string | null;
  status?: { app?: string | null; state?: string | null; msg?: string | null } | null;
  title?: string | null;
  status_ms?: number | null;
  labels?: Record<string, string>;
  name?: string | null;
}

export interface HcSourceOptions {
  run?: Runner;
  hcPath?: string | null;
  herdrAppPath?: string | null;
  /** Window focus and order changes are not in `hc events`, so the deck re-reads this often. */
  pollIntervalMs?: number;
  retryBaseMs?: number;
  retryMaxMs?: number;
  spawn?: typeof spawnLines;
}

/**
 * A tab name worth showing to tell agents apart: null for unnamed or default-numbered tabs
 * ("1", "2"), else its last "/" segment ("feat/resume-task" -> "resume-task").
 */
export function tabLabel(name: string | null | undefined): string | null {
  const n = name?.trim();
  if (!n || /^\d+$/.test(n)) return null;
  return n.split("/").filter(Boolean).pop() ?? n;
}

/** hc's "where" label, "space / tab"; the tab part may itself contain " / ". */
function splitWhere(where: string | null | undefined): { space: string | null; tab: string | null } {
  if (!where) return { space: null, tab: null };
  const [space, ...tab] = where.split(" / ");
  return { space: space || null, tab: tab.length ? tab.join(" / ") : null };
}

/** Agents in window order: spaces > tabs > terminals, keeping terminals that report a status. */
export function agentsFromApp(ls: AppLs, status: AppStatus): Agent[] {
  const agents: Agent[] = [];
  for (const space of ls.spaces) {
    for (const tab of space.tabs) {
      for (const t of tab.terminals) {
        // plain programs report no status: not an agent, even when herdr names its app (e.g. codex)
        if (t.status == null) continue;
        agents.push({
          id: t.terminal,
          terminalId: t.terminal,
          kind: t.app ?? null,
          status: toStatus(t.status),
          stateChangeSeq: 0,
          focused: status.agent === t.terminal,
          label: space.name ?? null,
          subLabel: t.name?.trim() || tabLabel(tab.name),
          cwd: space.folder ?? null,
          workspaceId: space.id,
          tabId: tab.id,
        });
      }
    }
  }
  return agents;
}

/** Fallback when the window is closed: core order, no focus. */
export function agentsFromHc(terminals: readonly HcLsTerminal[]): Agent[] {
  return terminals
    .filter((t) => t.state === "live" && t.status != null)
    .map((t) => {
      const where = splitWhere(t.where);
      return {
        id: t.address,
        terminalId: t.address,
        kind: t.agent ?? null,
        status: toStatus(t.status),
        stateChangeSeq: 0,
        focused: false,
        label: where.space,
        subLabel: tabLabel(where.tab),
        cwd: t.cwd ?? null,
        workspaceId: "",
        tabId: "",
      };
    });
}

export class HcSource implements AgentSource {
  private readonly run: Runner;
  private readonly hc: string;
  private readonly app: string;
  private readonly pollIntervalMs: number;
  private readonly retryBaseMs: number;
  private readonly retryMaxMs: number;
  private readonly spawn: typeof spawnLines;

  constructor(options: HcSourceOptions = {}) {
    this.run = options.run ?? execRunner();
    this.hc = resolveBin("hc", options.hcPath);
    this.app = resolveBin("herdr-app", options.herdrAppPath);
    this.pollIntervalMs = options.pollIntervalMs ?? 1000;
    this.retryBaseMs = options.retryBaseMs ?? 1000;
    this.retryMaxMs = options.retryMaxMs ?? 10_000;
    this.spawn = options.spawn ?? spawnLines;
  }

  async list(): Promise<Agent[]> {
    try {
      const [ls, status] = await Promise.all([
        runJson<AppLs>(this.run, this.app, ["ls"]),
        runJson<AppStatus>(this.run, this.app, ["status"]),
      ]);
      return agentsFromApp(ls, status);
    } catch {
      const r = await runJson<{ terminals: HcLsTerminal[] }>(this.run, this.hc, ["ls", "--json"]);
      return agentsFromHc(r.terminals);
    }
  }

  async get(id: string): Promise<Agent | null> {
    let t: HcGet;
    try {
      t = await runJson<HcGet>(this.run, this.hc, ["get", id, "--json"]);
    } catch {
      // hc failed: either the terminal is gone or core is down. Tell them apart via ls.
      const r = await runJson<{ terminals: HcLsTerminal[] }>(this.run, this.hc, ["ls", "--json"]);
      if (r.terminals.some((x) => x.address === id)) throw new Error(`hc get ${id} failed`);
      return null;
    }
    if (t.state !== "live" || !t.status?.state) return null;
    const where = splitWhere(t.labels?.["where"]);
    return {
      id: t.address,
      terminalId: t.address,
      kind: t.status.app ?? null,
      status: toStatus(t.status.state),
      stateChangeSeq: t.status_ms ?? 0,
      focused: false, // window focus is not known to hc; list() reports it
      label: where.space,
      subLabel: t.name?.trim() || tabLabel(where.tab),
      title: t.title ?? null,
      activity: t.status.msg ?? null,
      cwd: t.cwd ?? null,
      workspaceId: t.labels?.["herdr.space"] ?? "",
      tabId: t.labels?.["herdr.tab"] ?? "",
    };
  }

  async focus(id: string): Promise<void> {
    await this.run(this.app, ["do", "agent.focus", "--terminal", id]);
  }

  async read(id: string): Promise<string> {
    const r = await runJson<{ text?: string }>(this.run, this.hc, ["read", id, "--json"]);
    return r.text ?? "";
  }

  async sendKeys(id: string, keys: readonly string[]): Promise<void> {
    await this.run(this.hc, ["keys", id, ...keys]);
  }

  watch(onChange: () => void): () => void {
    let stopped = false;
    let child: ChildProcess | null = null;
    let retryTimer: NodeJS.Timeout | null = null;
    let retryDelay = this.retryBaseMs;

    const start = () => {
      if (stopped) return;
      let gotLine = false;
      child = this.spawn(
        this.hc,
        ["events", "--json"],
        () => {
          if (!gotLine) retryDelay = this.retryBaseMs; // stream is healthy again
          gotLine = true;
          onChange();
        },
        () => {
          child = null;
          if (stopped) return;
          retryTimer = setTimeout(() => {
            retryTimer = null;
            start();
          }, retryDelay);
          retryDelay = Math.min(retryDelay * 2, this.retryMaxMs);
        },
      );
    };

    const poll = setInterval(onChange, this.pollIntervalMs);
    start();
    onChange();

    return () => {
      stopped = true;
      clearInterval(poll);
      if (retryTimer) clearTimeout(retryTimer);
      child?.kill();
      child = null;
    };
  }
}
