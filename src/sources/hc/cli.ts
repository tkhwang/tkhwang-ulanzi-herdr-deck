// Runs the herdr desktop CLIs: `herdr-app` (the window: order, focus) and `hc` (herdr-core:
// terminals, status, keys). Both print JSON. Ulanzi Studio starts the plugin without the
// user's shell PATH, so binaries are looked up in the usual install locations.
import { execFile, spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

export type Runner = (bin: string, args: readonly string[]) => Promise<string>;

export class CliError extends Error {
  constructor(
    readonly bin: string,
    readonly args: readonly string[],
    message: string,
    readonly stdout = "",
  ) {
    super(`${path.basename(bin)} ${args.join(" ")}: ${message}`);
    this.name = "CliError";
  }
}

const SEARCH_DIRS = [path.join(os.homedir(), ".local", "bin"), "/opt/homebrew/bin", "/usr/local/bin"];

/** Absolute path of `name`, preferring an explicit override; falls back to the bare name (PATH). */
export function resolveBin(name: string, override?: string | null): string {
  if (override) return override;
  for (const dir of SEARCH_DIRS) {
    const p = path.join(dir, name);
    try {
      fs.accessSync(p, fs.constants.X_OK);
      return p;
    } catch {
      // keep looking
    }
  }
  return name;
}

export const execRunner =
  (timeoutMs = 3000): Runner =>
  (bin, args) =>
    new Promise((resolve, reject) => {
      execFile(bin, [...args], { timeout: timeoutMs, maxBuffer: 16 * 1024 * 1024 }, (err, stdout, stderr) => {
        if (err) {
          const detail = String(stderr || stdout || err.message).trim().split("\n")[0] ?? err.message;
          reject(new CliError(bin, args, detail, String(stdout)));
          return;
        }
        resolve(String(stdout));
      });
    });

export async function runJson<T>(run: Runner, bin: string, args: readonly string[]): Promise<T> {
  const out = await run(bin, args);
  try {
    return JSON.parse(out) as T;
  } catch {
    throw new CliError(bin, args, `not JSON: ${out.slice(0, 200)}`, out);
  }
}

/** Long-running process whose stdout lines are delivered one by one (for `hc events --json`). */
export function spawnLines(
  bin: string,
  args: readonly string[],
  onLine: (line: string) => void,
  onExit: (code: number | null) => void,
): ChildProcess {
  const child = spawn(bin, [...args], { stdio: ["ignore", "pipe", "ignore"] });
  let buf = "";
  child.stdout?.setEncoding("utf8");
  child.stdout?.on("data", (chunk: string) => {
    buf += chunk;
    let i: number;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (line) onLine(line);
    }
  });
  let exited = false; // "error" and "exit" can both fire for one failure
  const finish = (code: number | null) => {
    if (exited) return;
    exited = true;
    onExit(code);
  };
  child.on("error", () => finish(null));
  child.on("exit", (code) => finish(code));
  return child;
}
