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
  /** Short LCD banners after a shared-key press. */
  readonly notice: Record<
    "approved" | "denied" | "focused" | "no-focus" | "not-blocked" | "stale" | "unreadable" | "no-yes" | "none-waiting" | "failed",
    string
  >;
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
    notice: {
      approved: "승인을 보냈습니다",
      denied: "거부를 보냈습니다",
      focused: "응답 필요한 agent 로 이동",
      "no-focus": "선택된 agent 가 없습니다",
      "not-blocked": "응답을 기다리지 않습니다",
      stale: "화면이 바뀌었습니다. 다시 확인 후 누르세요",
      unreadable: "질문을 읽지 못했습니다. 터미널에서 답하세요",
      "no-yes": "승인할 수 없는 질문입니다. 터미널에서 답하세요",
      "none-waiting": "응답 필요한 agent 가 없습니다",
      failed: "보내지 못했습니다",
    },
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
    notice: {
      approved: "Approve sent",
      denied: "Deny sent",
      focused: "Moved to an agent needing input",
      "no-focus": "No agent focused",
      "not-blocked": "Not waiting for input",
      stale: "Screen changed. Check and press again",
      unreadable: "Could not read the question. Answer in the terminal",
      "no-yes": "Not a yes/no approval. Answer in the terminal",
      "none-waiting": "No agent needs input",
      failed: "Could not send",
    },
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
