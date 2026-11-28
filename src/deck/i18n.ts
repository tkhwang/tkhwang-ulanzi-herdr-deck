// Text drawn on the keys, in Korean or English.
import type { AgentStatus } from "../core/source.js";

export type Lang = "ko" | "en";

export interface Strings {
  readonly status: Record<AgentStatus, string>;
  readonly more: (page: number, pages: number) => string;
  readonly offline: string;
  readonly approve: string;
  readonly deny: string;
  readonly nextWaiting: string;
  /** LCD when no agent is focused. */
  readonly noFocus: string;
  /** How long the agent has been in its status, e.g. "3m" / "3분째". */
  readonly elapsed: (ms: number) => string;
  /** One-line summary of all agents for the LCD footer. */
  readonly counts: (blocked: number, working: number, total: number) => string;
}

function span(ms: number): { h: number; m: number } | null {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return null;
  return { h: Math.floor(minutes / 60), m: minutes % 60 };
}

export const STRINGS: Record<Lang, Strings> = {
  ko: {
    status: { idle: "여유", working: "진행 중", blocked: "응답 필요", done: "완료", error: "오류", unknown: "알 수 없음" },
    more: (page, pages) => `다음 ${page}/${pages}`,
    offline: "herdr 꺼짐",
    approve: "승인",
    deny: "거부",
    nextWaiting: "다음 응답",
    noFocus: "선택된 agent 없음",
    elapsed: (ms) => {
      const s = span(ms);
      if (!s) return "방금";
      return s.h ? `${s.h}시간 ${s.m}분째` : `${s.m}분째`;
    },
    counts: (blocked, working, total) => `응답 필요 ${blocked} · 진행 중 ${working} · 전체 ${total}`,
  },
  en: {
    status: { idle: "Idle", working: "Working", blocked: "Needs input", done: "Done", error: "Error", unknown: "Unknown" },
    more: (page, pages) => `Next ${page}/${pages}`,
    offline: "herdr off",
    approve: "Approve",
    deny: "Deny",
    nextWaiting: "Next waiting",
    noFocus: "No agent focused",
    elapsed: (ms) => {
      const s = span(ms);
      if (!s) return "just now";
      return s.h ? `${s.h}h ${s.m}m` : `${s.m}m`;
    },
    counts: (blocked, working, total) => `Needs input ${blocked} · Working ${working} · All ${total}`,
  },
};

/**
 * The config's `language` wins; otherwise follow Ulanzi Studio's UI language, which Studio
 * passes as the third argument (e.g. "en-US", "ko-KR"). Anything not Korean is English.
 */
export function resolveLang(configured: Lang | null, studioLanguage: string | undefined): Lang {
  if (configured) return configured;
  return studioLanguage?.toLowerCase().startsWith("ko") ? "ko" : "en";
}
