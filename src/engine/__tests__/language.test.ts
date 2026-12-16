import { describe, expect, it } from "vitest";
import { analyze } from "../analyze";
import { hasNonEnglishNotice } from "../language";

describe("Non-Latin Language Notice (D10, Q3)", () => {
  it("flags Hindi / Devanagari requests while still running analysis", () => {
    const hindi = "हमें अपनी दुकान के लिए एक आधुनिक वेबसाइट बनवानी है।";
    expect(hasNonEnglishNotice(hindi, 0)).toBe(true);

    const res = analyze(hindi);
    expect(res.languageNotice).toBe(true);
    expect(res.findings.some((f) => f.label === "missing")).toBe(true);
  });

  it("does not flag English no-detail text or normal English requests", () => {
    const nonsense = "asdf qwerty zxcv lorem ipsum dolor sit amet.";
    expect(hasNonEnglishNotice(nonsense, 0)).toBe(false);

    const resNonsense = analyze(nonsense);
    expect(Boolean(resNonsense.languageNotice)).toBe(false);

    const english = analyze("Build a 5-page website by 20 January.");
    expect(Boolean(english.languageNotice)).toBe(false);
  });
});
