// Data-source boundary. The deck and core logic only see these types, so a second
// source (e.g. workbranch runtime) can be added without touching them.

export type AgentStatus = "idle" | "working" | "blocked" | "done" | "unknown";

export interface Agent {
  /** Stable handle used for focus / send_keys. For herdr this is the pane id. */
  readonly id: string;
  /** Changes when the pane's terminal is replaced; part of the stale-press check. */
  readonly terminalId: string;
  /** Agent kind as detected by the source, e.g. "claude", "codex". null when undetected. */
  readonly kind: string | null;
  readonly status: AgentStatus;
  /** Bumps on every status transition; part of the stale-press check. */
  readonly stateChangeSeq: number;
  readonly focused: boolean;
  /** Human label: explicit name, else title. */
  readonly label: string | null;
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
  sendKeys(id: string, keys: readonly string[]): Promise<void>;
  /**
   * Call `onChange` whenever the agent set or any status may have changed.
   * Events are hints only: listeners re-read with list(). Returns a stop function.
   */
  watch(onChange: () => void): () => void;
}
