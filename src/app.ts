// Plugin entry, run by Ulanzi Studio's bundled Node as `node plugin/app.js <address> <port> <language>`.
//
// Stage 1 (skeleton): connect to Studio, track which of our actions sit on which keys,
// and keep a live agent list from herdr. Rendering and responses come in later stages
// (docs/design.md "구현 순서").
import UlanziApi from "./vendor/ulanzi/libs/ulanziApi.js";
import type { Agent } from "./core/source.js";
import { log, LOG_PATH } from "./core/log.js";
import { HerdrSource } from "./sources/herdr/source.js";

export const PLUGIN_UUID = "app.tkbetter.herdrdeck.ulanzi";

const studio = new UlanziApi();
const source = new HerdrSource();

/** context -> physical key ("col_row") for every key holding one of our actions. */
const keys = new Map<string, string>();
let agents: Agent[] = [];

let refreshing = false;
let refreshAgain = false;
async function refresh(): Promise<void> {
  if (refreshing) {
    refreshAgain = true; // coalesce bursts of events into one extra read
    return;
  }
  refreshing = true;
  try {
    do {
      refreshAgain = false;
      try {
        const next = await source.list();
        if (next.length !== agents.length || next.some((a, i) => a.id !== agents[i]?.id || a.status !== agents[i]?.status)) {
          log(`agents: ${next.map((a) => `${a.kind ?? "?"}:${a.status}`).join(", ") || "(none)"}`);
        }
        agents = next;
      } catch (e) {
        if (agents.length) log(`herdr unavailable: ${(e as Error).message}`);
        agents = [];
      }
    } while (refreshAgain);
  } finally {
    refreshing = false;
  }
}

// Studio passes `<address> <port> <language> <version>`. The SDK consumes process.argv on its
// first connect(), so keep a copy for reconnects.
const [argAddress = "127.0.0.1", argPort = "3906"] = process.argv.slice(2);
const MAX_CONNECT_ATTEMPTS = 30;
let connected = false;
let connectAttempts = 0;

function connectStudio(): void {
  connectAttempts++;
  studio.connect(PLUGIN_UUID, Number(argPort), argAddress);
}

studio.onConnected(() => {
  connected = true;
  log("connected to Ulanzi Studio");
});
// Without a listener the SDK's "error" event would throw and kill the plugin.
studio.onError((error) => log(`Studio socket error: ${error}`));
studio.onAdd((e) => {
  keys.set(e.context, e.key);
  log(`add ${e.uuid} at ${e.key}`);
});
studio.onClear((e) => {
  for (const p of e.param ?? []) keys.delete(p.context);
});
studio.onSetActive((e) => {
  keys.set(e.context, e.key);
  log(`setactive ${e.uuid} at ${e.key} active=${e.active}`);
});
// Stage 1 records every press-like event to learn which ones the D200 sends.
studio.onRun((e) => log(`run ${e.uuid} at ${e.key}`));
studio.onKeyDown((e) => log(`keydown ${e.uuid} at ${e.key}`));
studio.onKeyUp((e) => log(`keyup ${e.uuid} at ${e.key}`));
studio.onClose(() => {
  if (connected) {
    log("Studio connection closed, exiting");
    process.exit(0); // Studio is gone: exit instead of lingering
  }
  // Never connected: Studio may still be starting its socket server. Retry for a while.
  if (connectAttempts >= MAX_CONNECT_ATTEMPTS) {
    log(`could not connect to Studio after ${connectAttempts} attempts, exiting`);
    process.exit(1);
  }
  setTimeout(connectStudio, 1000);
});

log(`start pid=${process.pid} argv=${process.argv.slice(2).join(" ")} log=${LOG_PATH}`);
connectStudio();
source.watch(() => void refresh());
