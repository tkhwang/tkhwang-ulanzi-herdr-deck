import { afterEach, describe, expect, it } from "vitest";

import { HerdrClient, HerdrError } from "../src/sources/herdr/client.js";
import { FakeHerdr } from "./fake-herdr.js";

let fake: FakeHerdr | null = null;
afterEach(async () => {
  await fake?.close();
  fake = null;
});

async function start(handler: ConstructorParameters<typeof FakeHerdr>[0]) {
  fake = new FakeHerdr(handler);
  await fake.listen();
  return fake;
}

describe("HerdrClient.request", () => {
  it("sends a newline-delimited request and returns the result", async () => {
    const f = await start((req) => ({ result: { type: "echo", method: req.method, params: req.params } }));
    const client = new HerdrClient(f.socketPath);

    const r = await client.request<{ method: string; params: unknown }>("agent.get", { target: "p1" });

    expect(r).toEqual({ type: "echo", method: "agent.get", params: { target: "p1" } });
    expect(f.requests[0]?.id).toMatch(/^herdrdeck:\d+$/);
  });

  it("turns an error response into a HerdrError carrying the code", async () => {
    const f = await start(() => ({ error: { code: "agent_not_found", message: "no agent p9" } }));
    const client = new HerdrClient(f.socketPath);

    const err = await client.request("agent.get", { target: "p9" }).catch((e: unknown) => e);

    expect(err).toBeInstanceOf(HerdrError);
    expect(err).toMatchObject({ code: "agent_not_found", message: "no agent p9" });
  });

  it("keeps multibyte UTF-8 intact", async () => {
    const f = await start(() => ({ result: { title: "한글 제목 ✓" } }));
    const r = await new HerdrClient(f.socketPath).request<{ title: string }>("agent.get");
    expect(r.title).toBe("한글 제목 ✓");
  });

  it("times out when herdr never answers", async () => {
    const f = await start(() => "hang");
    const err = await new HerdrClient(f.socketPath, 50).request("agent.list").catch((e: unknown) => e);
    expect(err).toMatchObject({ code: "timeout" });
  });

  it("rejects when the server is not running", async () => {
    const err = await new HerdrClient("/nonexistent/herdr.sock").request("agent.list").catch((e: unknown) => e);
    expect((err as NodeJS.ErrnoException).code).toBe("ENOENT");
  });
});

describe("HerdrClient.subscribe", () => {
  it("resolves on subscription_started and delivers events", async () => {
    const f = await start(() => ({ result: {} }));
    const events: string[] = [];
    const sub = await new HerdrClient(f.socketPath).subscribe([{ type: "pane.created" }], {
      onEvent: (e) => events.push(e.event),
      onEnd: () => {},
    });

    expect(f.subscribers[0]?.params).toEqual({ subscriptions: [{ type: "pane.created" }] });
    f.push("pane.created", { pane_id: "p2" });
    await expect.poll(() => events).toEqual(["pane.created"]);
    sub.close();
  });

  it("reports the end of the stream, but not after close()", async () => {
    const f = await start(() => ({ result: {} }));
    let ended = 0;
    const client = new HerdrClient(f.socketPath);

    await client.subscribe([], { onEvent: () => {}, onEnd: () => ended++ });
    f.dropSubscribers();
    await expect.poll(() => ended).toBe(1);

    const sub = await client.subscribe([], { onEvent: () => {}, onEnd: () => ended++ });
    sub.close();
    await new Promise((r) => setTimeout(r, 30));
    expect(ended).toBe(1);
  });
});
