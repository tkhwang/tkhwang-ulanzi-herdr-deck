import { describe, expect, it } from "vitest";

import { resolveLang } from "../src/deck/i18n.js";

describe("resolveLang", () => {
  it("prefers the configured language", () => {
    expect(resolveLang("ko", "en-US")).toBe("ko");
    expect(resolveLang("en", "ko-KR")).toBe("en");
  });

  it("otherwise follows Studio's language, treating anything not Korean as English", () => {
    expect(resolveLang(null, "ko-KR")).toBe("ko");
    expect(resolveLang(null, "ko")).toBe("ko");
    expect(resolveLang(null, "en-US")).toBe("en");
    expect(resolveLang(null, "zh-CN")).toBe("en");
    expect(resolveLang(null, undefined)).toBe("en");
  });
});
