import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SRC_ROOT = path.resolve(__dirname, "../..");

function collectNonTestSourceFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "__tests__" || entry.name === "node_modules") continue;
      collectNonTestSourceFiles(full, out);
    } else if (
      (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) &&
      !entry.name.endsWith(".test.ts") &&
      !entry.name.endsWith(".test.tsx")
    ) {
      out.push(full);
    }
  }
  return out;
}

describe("Privacy, Storage & Secret-Isolation Gate (Gate 5)", () => {
  it("contains zero browser storage, cookies, XHR, analytics, or VITE_ API secrets in src/", () => {
    const files = collectNonTestSourceFiles(SRC_ROOT);
    expect(files.length).toBeGreaterThan(10);

    const forbiddenPatterns: { name: string; re: RegExp }[] = [
      { name: "localStorage", re: /\blocalStorage\b/ },
      { name: "sessionStorage", re: /\bsessionStorage\b/ },
      { name: "indexedDB", re: /\bindexedDB\b/ },
      { name: "document.cookie", re: /\bdocument\.cookie\b/ },
      { name: "XMLHttpRequest", re: /\bXMLHttpRequest\b/ },
      { name: "VITE_ secret env", re: /\bVITE_[A-Z0-9_]*(?:KEY|SECRET|TOKEN)\b/ },
      { name: "Groq direct URL in client", re: /api\.groq\.com/ },
    ];

    for (const file of files) {
      const content = fs.readFileSync(file, "utf8");
      const rel = path.relative(SRC_ROOT, file).split(path.sep).join("/");

      for (const rule of forbiddenPatterns) {
        expect(
          rule.re.test(content),
          `${rel} must not contain ${rule.name}`
        ).toBe(false);
      }

// Only aiClient.ts may call fetch("/api/analyze") or fetch("/api/summarize")
      if (rel !== "engine/aiClient.ts") {
        expect(
          /\bfetch\s*\(/.test(content),
          `${rel} must not call fetch(); all server calls belong in engine/aiClient.ts`
        ).toBe(false);
      }
    }
  });
});
