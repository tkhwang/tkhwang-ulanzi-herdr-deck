// Type declarations for the vendored ulanziApi.js (not part of the upstream SDK).
// Only the members herdrdeck uses are declared.
import type { EventEmitter } from "node:events";

export interface UlanziEvent {
  readonly cmd: string;
  readonly uuid: string;
  readonly key: string;
  readonly actionid: string;
  /** `${uuid}___${key}___${actionid}`, added by the SDK. */
  readonly context: string;
  readonly param?: Record<string, unknown> | null;
}

export interface UlanziClearEvent {
  readonly cmd: "clear";
  readonly param?: ReadonlyArray<{ uuid: string; key: string; actionid: string; context: string }> | null;
}

export default class UlanziApi extends EventEmitter {
  /** Reads `[address, port, language]` from process.argv, as Studio passes them. */
  connect(uuid: string, port?: number, address?: string): void;
  encodeContext(jsn: { uuid: string; key: string; actionid: string }): string;
  decodeContext(context: string): { uuid: string; key: string; actionid: string };
  toast(msg: string): void;
  /** `data` is base64 image data (whether a `data:` prefix is required is not confirmed on the device yet). */
  setBaseDataIcon(context: string, data: string, text?: string): void;
  setPathIcon(context: string, path: string, text?: string): void;
  onConnected(fn: () => void): this;
  onClose(fn: () => void): this;
  onError(fn: (error: string) => void): this;
  onAdd(fn: (e: UlanziEvent) => void): this;
  onSetActive(fn: (e: UlanziEvent & { active: boolean }) => void): this;
  onClear(fn: (e: UlanziClearEvent) => void): this;
  onRun(fn: (e: UlanziEvent) => void): this;
  onKeyDown(fn: (e: UlanziEvent) => void): this;
  onKeyUp(fn: (e: UlanziEvent) => void): this;
}
