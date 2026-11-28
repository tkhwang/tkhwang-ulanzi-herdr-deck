import type { Agent } from "../src/core/source.js";

export function agent(id: string, overrides: Partial<Agent> = {}): Agent {
  return {
    id,
    terminalId: id,
    kind: "claude-code",
    status: "idle",
    stateChangeSeq: 0,
    focused: false,
    label: `space-${id}`,
    cwd: `/repo/${id}`,
    workspaceId: "sp1",
    tabId: "tb1",
    ...overrides,
  };
}
