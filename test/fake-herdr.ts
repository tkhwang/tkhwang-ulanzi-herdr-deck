// A minimal herdr socket server for tests: answers one request per connection,
// and keeps events.subscribe connections open so tests can push events.
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";

import type { HerdrAgentInfo } from "../src/sources/herdr/protocol.js";

export interface Request {
  id: string;
  method: string;
  params: Record<string, unknown>;
}

export type Handler = (req: Request) => { result?: unknown; error?: { code: string; message: string } } | "hang";

export class FakeHerdr {
  readonly socketPath: string;
  readonly requests: Request[] = [];
  readonly subscribers: { socket: net.Socket; params: Record<string, unknown> }[] = [];
  private readonly server: net.Server;
  private readonly dir: string;

  constructor(public handler: Handler) {
    this.dir = fs.mkdtempSync(path.join(os.tmpdir(), "herdrdeck-test-"));
    this.socketPath = path.join(this.dir, "herdr.sock");
    this.server = net.createServer((socket) => {
      socket.setEncoding("utf8");
      let buf = "";
      socket.on("data", (chunk: string) => {
        buf += chunk;
        const i = buf.indexOf("\n");
        if (i < 0) return;
        const req = JSON.parse(buf.slice(0, i)) as Request;
        buf = buf.slice(i + 1);
        this.requests.push(req);
        if (req.method === "events.subscribe") {
          this.subscribers.push({ socket, params: req.params });
          socket.write(JSON.stringify({ id: req.id, result: { type: "subscription_started" } }) + "\n");
          return;
        }
        const res = this.handler(req);
        if (res === "hang") return;
        socket.end(JSON.stringify({ id: req.id, ...res }) + "\n");
      });
      socket.on("error", () => {});
    });
  }

  listen(): Promise<void> {
    return new Promise((resolve) => this.server.listen(this.socketPath, resolve));
  }

  push(event: string, data: Record<string, unknown> = {}): void {
    for (const s of this.subscribers) s.socket.write(JSON.stringify({ event, data }) + "\n");
  }

  dropSubscribers(): void {
    for (const s of this.subscribers.splice(0)) s.socket.destroy();
  }

  async close(): Promise<void> {
    this.dropSubscribers();
    await new Promise<void>((resolve) => this.server.close(() => resolve()));
    fs.rmSync(this.dir, { recursive: true, force: true });
  }
}

export function agentInfo(pane: string, overrides: Partial<HerdrAgentInfo> = {}): HerdrAgentInfo {
  return {
    pane_id: pane,
    terminal_id: `term-${pane}`,
    workspace_id: "w1",
    tab_id: "t1",
    agent_status: "idle",
    focused: false,
    revision: 1,
    state_change_seq: 1,
    agent: "claude",
    name: null,
    title: `title-${pane}`,
    cwd: `/repo/${pane}`,
    foreground_cwd: null,
    ...overrides,
  };
}
