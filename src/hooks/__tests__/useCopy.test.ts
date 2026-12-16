import { afterEach, describe, expect, it, vi } from "vitest";
import { copyTextToClipboard } from "../useCopy";

describe("useCopy / copyTextToClipboard", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("returns true when navigator.clipboard.writeText succeeds", async () => {
    vi.stubGlobal("navigator", {
      clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
    });

    const ok = await copyTextToClipboard("Hello brief");
    expect(ok).toBe(true);
  });

  it("returns false when both Clipboard API and execCommand fallback fail", async () => {
    vi.stubGlobal("navigator", {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error("Denied")) },
    });
    vi.stubGlobal("document", {
      createElement: () => {
        throw new Error("Blocked");
      },
    });

    const ok = await copyTextToClipboard("Hello brief");
    expect(ok).toBe(false);
  });
});
