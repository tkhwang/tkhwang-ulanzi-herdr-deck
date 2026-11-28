import { afterEach, describe, expect, it } from "vitest";

import { HerdrClient } from "../src/sources/herdr/client.js";
import { HerdrSource, toAgent } from "../src/sources/herdr/source.js";
import { FakeHerdr, agentInfo } from "./fake-herdr.js";

let fake: FakeHerdr | null = null;
const stops: (() => void)[] = [];
afterEach(async () => {
  stops.splice(0).forEach((s) => s());
  await fake?.close();
  fake = null;
});

async function start(agents: () => ReturnType<typeof agentInfo>[]) {
  fake = new FakeHerdr((req) => {
    if (req.method === "agent.list") return { result: { type: "agent_list", agents: agents() } };
    if (req.method === "agent.get") {
      const a = agents().find((x) => x.pane_id === req.params["target"]);
      return a ? { result: { type: "agent_info", agent: a } } : { error: { code: "not_found", message: "gone" } };
    }
    return { result: { type: "ok" } };
  });
  await fake.listen();
  return { fake, source: new HerdrSource(new HerdrClient(fake.socketPath), { pollIntervalMs: 60_000, retryBaseMs: 20 }) };
}

describe("toAgent", () => {
  it("maps herdr AgentInfo, preferring name and foreground cwd", () => {
    expect(toAgent(agentInfo("p1", { name: "reviewer", foreground_cwd: "/repo/p1/sub", state_change_seq: 7 }))).toEqual({
      id: "p1",
      terminalId: "term-p1",
      kind: "claude",
      status: "idle",
      stateChangeSeq: 7,
      focused: false,
      label: "reviewer",
      cwd: "/repo/p1/sub",
      workspaceId: "w1",
      tabId: "t1",
    });
  });

  it("falls back to title, plain cwd and seq 0", () => {
    const { state_change_seq: _seq, ...info } = agentInfo("p1", { agent: null });
    const a = toAgent(info);
    expect(a).toMatchObject({ kind: null, label: "title-p1", cwd: "/repo/p1", stateChangeSeq: 0 });
  });
});

describe("HerdrSource", () => {
  it("lists agents in herdr order", async () => {
    const { source } = await start(() => [agentInfo("p2"), agentInfo("p1")]);
    expect((await source.list()).map((a) => a.id)).toEqual(["p2", "p1"]);
  });

  it("get() returns null when herdr reports the agent missing", async () => {
    const { source } = await start(() => [agentInfo("p1")]);
    expect(await source.get("p1")).toMatchObject({ id: "p1" });
    expect(await source.get("p9")).toBeNull();
  });

  it("sends focus and send_keys with the pane as target", async () => {
    const { fake, source } = await start(() => [agentInfo("p1")]);
    await source.focus("p1");
    await source.sendKeys("p1", ["1", "Enter"]);
    expect(fake.requests.map((r) => [r.method, r.params])).toEqual([
      ["agent.focus", { target: "p1" }],
      ["agent.send_keys", { target: "p1", keys: ["1", "Enter"] }],
    ]);
  });

  it("watch() subscribes to status changes of every current pane plus topology", async () => {
    const { fake, source } = await start(() => [agentInfo("p1"), agentInfo("p2")]);
    let changes = 0;
    stops.push(source.watch(() => changes++));

    await expect.poll(() => fake.subscribers.length).toBe(1);
    const subs = fake.subscribers[0]?.params["subscriptions"] as { type: string; pane_id?: string }[];
    expect(subs.filter((s) => s.type === "pane.agent_status_changed").map((s) => s.pane_id)).toEqual(["p1", "p2"]);
    expect(subs.map((s) => s.type)).toContain("pane.created");

    const before = changes;
    fake.push("pane.agent_status_changed", { pane_id: "p1", agent_status: "blocked" });
    await expect.poll(() => changes).toBeGreaterThan(before);
  });

  it("watch() re-subscribes for the new pane set after a topology event", async () => {
    let agents = [agentInfo("p1")];
    const { fake, source } = await start(() => agents);
    stops.push(source.watch(() => {}));
    await expect.poll(() => fake.subscribers.length).toBe(1);

    agents = [agentInfo("p1"), agentInfo("p3")];
    fake.push("pane.created", { pane_id: "p3" });

    await expect.poll(() => fake.subscribers.length).toBe(2);
    const subs = fake.subscribers[1]?.params["subscriptions"] as { type: string; pane_id?: string }[];
    expect(subs.filter((s) => s.type === "pane.agent_status_changed").map((s) => s.pane_id)).toEqual(["p1", "p3"]);
  });

  it("watch() reconnects after the event stream drops", async () => {
    const { fake, source } = await start(() => [agentInfo("p1")]);
    stops.push(source.watch(() => {}));
    await expect.poll(() => fake.subscribers.length).toBe(1);

    fake.dropSubscribers();

    await expect.poll(() => fake.subscribers.length).toBe(1);
  });
});
