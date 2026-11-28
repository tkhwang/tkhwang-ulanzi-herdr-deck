import type { Agent, AgentSource } from "../../core/source.js";
import { HerdrClient, HerdrError, type Subscription } from "./client.js";
import {
  TOPOLOGY_EVENTS,
  type HerdrAgentInfo,
  type HerdrAgentInfoResult,
  type HerdrAgentListResult,
  type HerdrSubscription,
} from "./protocol.js";

export function toAgent(info: HerdrAgentInfo): Agent {
  return {
    id: info.pane_id,
    terminalId: info.terminal_id,
    kind: info.agent ?? null,
    status: info.agent_status,
    stateChangeSeq: info.state_change_seq ?? 0,
    focused: info.focused,
    label: info.name ?? info.title ?? null,
    cwd: info.foreground_cwd ?? info.cwd ?? null,
    workspaceId: info.workspace_id,
    tabId: info.tab_id,
  };
}

const isTransportError = (e: unknown) =>
  !(e instanceof HerdrError) || e.code === "timeout" || e.code === "closed";

export interface HerdrSourceOptions {
  /** Safety-net refresh in case an event is missed or the stream is down. */
  pollIntervalMs?: number;
  /** Delay before re-subscribing after the event stream fails; doubles up to the max. */
  retryBaseMs?: number;
  retryMaxMs?: number;
}

export class HerdrSource implements AgentSource {
  private readonly pollIntervalMs: number;
  private readonly retryBaseMs: number;
  private readonly retryMaxMs: number;

  constructor(
    private readonly client: HerdrClient = new HerdrClient(),
    options: HerdrSourceOptions = {},
  ) {
    this.pollIntervalMs = options.pollIntervalMs ?? 3000;
    this.retryBaseMs = options.retryBaseMs ?? 1000;
    this.retryMaxMs = options.retryMaxMs ?? 10_000;
  }

  async list(): Promise<Agent[]> {
    const r = await this.client.request<HerdrAgentListResult>("agent.list");
    return r.agents.map(toAgent);
  }

  async get(id: string): Promise<Agent | null> {
    try {
      const r = await this.client.request<HerdrAgentInfoResult>("agent.get", { target: id });
      return toAgent(r.agent);
    } catch (e) {
      if (isTransportError(e)) throw e;
      // herdr answered with an error. Its "missing target" code is not pinned down,
      // so confirm absence from the full list instead of guessing error codes.
      return (await this.list()).find((a) => a.id === id) ?? null;
    }
  }

  async focus(id: string): Promise<void> {
    await this.client.request("agent.focus", { target: id });
  }

  async sendKeys(id: string, keys: readonly string[]): Promise<void> {
    await this.client.request("agent.send_keys", { target: id, keys });
  }

  watch(onChange: () => void): () => void {
    let stopped = false;
    let sub: Subscription | null = null;
    let retryTimer: NodeJS.Timeout | null = null;
    let retryDelay = this.retryBaseMs;

    const scheduleRetry = () => {
      if (stopped || retryTimer) return;
      retryTimer = setTimeout(() => {
        retryTimer = null;
        void connect();
      }, retryDelay);
      retryDelay = Math.min(retryDelay * 2, this.retryMaxMs);
    };

    // pane.agent_status_changed needs a pane id, so the subscription is rebuilt
    // for the current pane set whenever the topology changes.
    const connect = async () => {
      if (stopped) return;
      sub?.close();
      sub = null;
      try {
        const panes = (await this.list()).map((a) => a.id);
        const subscriptions: HerdrSubscription[] = [
          ...TOPOLOGY_EVENTS.map((type) => ({ type })),
          ...panes.map((pane_id) => ({ type: "pane.agent_status_changed" as const, pane_id })),
        ];
        const next = await this.client.subscribe(subscriptions, {
          onEvent: (evt) => {
            onChange();
            if (evt.event !== "pane.agent_status_changed") void connect();
          },
          onEnd: () => {
            if (sub === next) sub = null;
            scheduleRetry();
          },
        });
        if (stopped) {
          next.close();
          return;
        }
        sub = next;
        retryDelay = this.retryBaseMs;
        onChange(); // the agent set may have moved while we were (re)subscribing
      } catch {
        scheduleRetry();
      }
    };

    const poll = setInterval(onChange, this.pollIntervalMs);
    void connect();

    return () => {
      stopped = true;
      clearInterval(poll);
      if (retryTimer) clearTimeout(retryTimer);
      sub?.close();
      sub = null;
    };
  }
}
