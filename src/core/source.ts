// Data-source boundary. The deck and core logic only see these types, so a second
// source (e.g. workbranch runtime) can be added without touching them.

export type AgentStatus = "idle" | "working" | "blocked" | "done" | "error" | "unknown";

export interface Agent {
  /** Stable handle used for focus / send_keys. For herdr (hc) this is the terminal address, e.g. "t13". */
  readonly id: string;
  /** Identity of the running terminal; part of the stale-press check. */
  readonly terminalId: string;
  /** Agent kind as reported by the source, e.g. "claude-code", "codex". null when unknown. */
  readonly kind: string | null;
  readonly status: AgentStatus;
  /** Changes on every status report (hc: status_ms); part of the stale-press check. 0 when unknown. */
  readonly stateChangeSeq: number;
  readonly focused: boolean;
  /** Name of the space (herdr workspace) the agent lives in. Keys sharing a space share a number. */
  readonly label: string | null;
  /**
   * What tells this agent apart inside its space: the terminal's own name, else its tab's name
   * (last "/" segment), null when neither says more than a default tab number.
   */
  readonly subLabel?: string | null;
  /** Session title the agent reports (e.g. Claude Code's conversation summary). Filled by get(). */
  readonly title?: string | null;
  /** What the agent says it is doing right now. Filled by get(). */
  readonly activity?: string | null;
  readonly cwd: string | null;
  readonly workspaceId: string;
  readonly tabId: string;
}

export interface AgentSource {
  /** All agents, in the source's own order (the order keys are filled in). */
  list(): Promise<Agent[]>;
  /** One agent, or null when it no longer exists. */
  get(id: string): Promise<Agent | null>;
  focus(id: string): Promise<void>;
  /** The agent's current screen as plain text (used to read a pending question). */
  read(id: string): Promise<string>;
  sendKeys(id: string, keys: readonly string[]): Promise<void>;
  /**
   * Call `onChange` whenever the agent set or any status may have changed.
   * Events are hints only: listeners re-read with list(). Returns a stop function.
   */
  watch(onChange: () => void): () => void;
}
