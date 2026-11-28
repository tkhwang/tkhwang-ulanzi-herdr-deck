// Ulanzi Studio discards plugin stdout, so the plugin keeps its own log file.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export const LOG_PATH = process.env["HERDRDECK_LOG"] ?? path.join(os.homedir(), "Library", "Logs", "herdrdeck", "plugin.log");

const MAX_BYTES = 1024 * 1024;

function open(): number | null {
  try {
    fs.mkdirSync(path.dirname(LOG_PATH), { recursive: true });
    // keep one previous log; start fresh when the current one grows too large
    if ((fs.statSync(LOG_PATH, { throwIfNoEntry: false })?.size ?? 0) > MAX_BYTES) {
      fs.renameSync(LOG_PATH, `${LOG_PATH}.1`);
    }
    return fs.openSync(LOG_PATH, "a");
  } catch {
    return null; // logging must never stop the plugin
  }
}

const fd = open();

export function log(...args: unknown[]): void {
  const text = args.map((a) => (typeof a === "string" ? a : a instanceof Error ? a.message : JSON.stringify(a))).join(" ");
  const line = `${new Date().toISOString()} ${text}\n`;
  if (fd !== null) {
    try {
      fs.writeSync(fd, line);
    } catch {
      // ignore: disk full or file removed
    }
  }
  process.stdout.write(`[herdrdeck] ${line}`);
}
