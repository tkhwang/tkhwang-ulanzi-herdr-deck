import net from "node:net";
import os from "node:os";
import path from "node:path";

import type { HerdrEvent, HerdrSubscription } from "./protocol.js";

export const DEFAULT_SOCKET_PATH =
  process.env["HERDR_SOCKET_PATH"] ?? path.join(os.homedir(), ".config", "herdr", "herdr.sock");

export class HerdrError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = "HerdrError";
  }
}

export interface Subscription {
  close(): void;
}

export interface SubscribeHandlers {
  onEvent(event: HerdrEvent): void;
  /** The stream ended (server closed, socket error). Not called after close(). */
  onEnd(error?: Error): void;
}

/** Reads newline-delimited JSON from a socket. */
function lineReader(socket: net.Socket, onLine: (line: string) => void): void {
  socket.setEncoding("utf8"); // never split a multibyte character across chunks
  let buf = "";
  socket.on("data", (chunk: string) => {
    buf += chunk;
    let i: number;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (line) onLine(line);
    }
  });
}

function parseResponse(line: string): unknown {
  const msg = JSON.parse(line) as { result?: unknown; error?: { code?: string; message?: string } };
  if (msg.error) {
    throw new HerdrError(msg.error.code ?? "unknown", msg.error.message ?? msg.error.code ?? "herdr error");
  }
  return msg.result;
}

let nextId = 0;

export class HerdrClient {
  constructor(
    readonly socketPath: string = DEFAULT_SOCKET_PATH,
    readonly timeoutMs = 2500,
  ) {}

  /** One request per connection: herdr closes the connection after each response. */
  request<T>(method: string, params: object = {}): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      const socket = net.connect(this.socketPath);
      let settled = false;
      const finish = (fn: () => void) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        socket.destroy();
        fn();
      };
      const timer = setTimeout(
        () => finish(() => reject(new HerdrError("timeout", `herdr ${method} timed out after ${this.timeoutMs}ms`))),
        this.timeoutMs,
      );
      socket.on("connect", () => {
        socket.write(JSON.stringify({ id: `herdrdeck:${++nextId}`, method, params }) + "\n");
      });
      lineReader(socket, (line) =>
        finish(() => {
          try {
            resolve(parseResponse(line) as T);
          } catch (e) {
            reject(e);
          }
        }),
      );
      socket.on("error", (e) => finish(() => reject(e)));
      socket.on("close", () =>
        finish(() => reject(new HerdrError("closed", `herdr closed the connection before answering ${method}`))),
      );
    });
  }

  /**
   * Long-lived `events.subscribe` stream. Resolves once herdr acknowledges with
   * `subscription_started`; afterwards every event line goes to `onEvent`.
   */
  subscribe(subscriptions: readonly HerdrSubscription[], handlers: SubscribeHandlers): Promise<Subscription> {
    return new Promise<Subscription>((resolve, reject) => {
      const socket = net.connect(this.socketPath);
      let acked = false;
      let closed = false;
      const timer = setTimeout(() => {
        socket.destroy();
        reject(new HerdrError("timeout", "herdr subscription handshake timed out"));
      }, this.timeoutMs);
      const subscription: Subscription = {
        close() {
          closed = true;
          socket.destroy();
        },
      };
      socket.on("connect", () => {
        socket.write(
          JSON.stringify({ id: `herdrdeck:${++nextId}`, method: "events.subscribe", params: { subscriptions } }) + "\n",
        );
      });
      lineReader(socket, (line) => {
        if (!acked) {
          clearTimeout(timer);
          try {
            const result = parseResponse(line) as { type?: string } | undefined;
            if (result?.type !== "subscription_started") {
              throw new HerdrError("bad_ack", `unexpected subscription ack: ${line}`);
            }
            acked = true;
            resolve(subscription);
          } catch (e) {
            socket.destroy();
            reject(e);
          }
          return;
        }
        let evt: HerdrEvent;
        try {
          evt = JSON.parse(line) as HerdrEvent;
        } catch {
          return; // ignore a malformed line rather than dropping the stream
        }
        if (typeof evt?.event === "string") handlers.onEvent(evt);
      });
      let endError: Error | undefined;
      socket.on("error", (e) => {
        endError = e;
        if (!acked) {
          clearTimeout(timer);
          reject(e);
        }
      });
      socket.on("close", () => {
        if (!acked) {
          clearTimeout(timer);
          reject(endError ?? new HerdrError("closed", "herdr closed the subscription before acknowledging"));
          return;
        }
        if (!closed) handlers.onEnd(endError);
      });
    });
  }
}
