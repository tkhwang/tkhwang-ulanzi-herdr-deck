// Subset of the herdr socket protocol we rely on (`herdr api schema --json`, herdr 0.9.5).
// Wire format: one JSON object per line. Requests are {id, method, params};
// responses are {id, result} or {id, error: {code, message}}.

import type { AgentStatus } from "../../core/source.js";

export interface HerdrAgentInfo {
  pane_id: string;
  terminal_id: string;
  workspace_id: string;
  tab_id: string;
  agent_status: AgentStatus;
  focused: boolean;
  revision: number;
  state_change_seq?: number;
  agent?: string | null;
  display_agent?: string | null;
  name?: string | null;
  title?: string | null;
  cwd?: string | null;
  foreground_cwd?: string | null;
}

export interface HerdrAgentListResult {
  type: "agent_list";
  agents: HerdrAgentInfo[];
}

export interface HerdrAgentInfoResult {
  type: "agent_info";
  agent: HerdrAgentInfo;
}

export interface HerdrEvent {
  event: string;
  data?: Record<string, unknown> | null;
}

/** Subscriptions that can be requested without a pane id. */
export const TOPOLOGY_EVENTS = [
  "pane.created",
  "pane.closed",
  "pane.exited",
  "pane.moved",
  "pane.focused",
  "pane.agent_detected",
  "tab.created",
  "tab.closed",
  "tab.moved",
  "tab.focused",
  "workspace.created",
  "workspace.closed",
  "workspace.moved",
  "workspace.reordered",
  "workspace.focused",
] as const;

export type HerdrSubscription =
  | { type: (typeof TOPOLOGY_EVENTS)[number] }
  | { type: "pane.agent_status_changed"; pane_id: string };
