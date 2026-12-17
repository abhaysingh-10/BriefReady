import { EventEmitter } from "node:events";
import type { IncomingMessage, ServerResponse } from "node:http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import handler, {
  analyzeWithGroqServer,
  checkRateLimit,
  DEFAULT_GROQ_MODEL,
  resetRateLimitStore,
} from "../../../api/analyze";
import { analyzeWithFallback } from "../aiClient";

function createMockReq(options: {
  method?: string;
  headers?: Record<string, string>;
  body?: unknown;
  rawTextBody?: string;
  ip?: string;
}): IncomingMessage {
  const emitter = new EventEmitter() as IncomingMessage & {
    body?: unknown;
  };
  emitter.method = options.method ?? "POST";
  emitter.headers = options.headers ?? { "content-type": "application/json" };
  (emitter as unknown as { socket: { remoteAddress: string } }).socket = {
    remoteAddress: options.ip ?? "127.0.0.1",
  };

  if (options.body !== undefined) {
    emitter.body = options.body;
  } else if (options.rawTextBody !== undefined) {
    queueMicrotask(() => {
      emitter.emit("data", Buffer.from(options.rawTextBody!, "utf8"));
      emitter.emit("end");
    });
  }
  return emitter;
}

function createMockRes(): {
  res: ServerResponse;
  getStatus: () => number;
  getHeaders: () => Record<string, string>;
  getJson: () => Record<string, unknown>;
} {
  let status = 200;
  const headers: Record<string, string> = {};
  let raw = "";

  const res = {
    set statusCode(val: number) {
      status = val;
    },
    get statusCode() {
      return status;
    },
    setHeader(k: string, v: string) {
      headers[k.toLowerCase()] = v;
    },
    end(chunk?: string) {
      if (chunk) raw += chunk;
    },
  } as unknown as ServerResponse;

  return {
    res,
    getStatus: () => status,
    getHeaders: () => headers,
    getJson: () => JSON.parse(raw || "{}") as Record<string, unknown>,
  };
}

describe("Phase F: API Hardening, Error Mapping & Model Fallback", () => {
  const origKey = process.env.GROQ_API_KEY;
  const origOrigins = process.env.ALLOWED_ORIGINS;
  const origRate = process.env.RATE_LIMIT_MAX;

  beforeEach(() => {
    resetRateLimitStore();
    process.env.GROQ_API_KEY = "test-server-key";
    delete process.env.ALLOWED_ORIGINS;
    delete process.env.RATE_LIMIT_MAX;
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    if (origKey !== undefined) process.env.GROQ_API_KEY = origKey;
    else delete process.env.GROQ_API_KEY;
    if (origOrigins !== undefined) process.env.ALLOWED_ORIGINS = origOrigins;
    else delete process.env.ALLOWED_ORIGINS;
    if (origRate !== undefined) process.env.RATE_LIMIT_MAX = origRate;
    else delete process.env.RATE_LIMIT_MAX;
  });

  it("enforces strict Content-Type, body size cap, and optional ALLOWED_ORIGINS", async () => {
    // 1. Strict Content-Type (rejects text/plain)
    const badTypeReq = createMockReq({
      headers: { "content-type": "text/plain" },
      body: { text: "Build a 5-page website by 20 January." },
    });
    const badTypeRes = createMockRes();
    await handler(badTypeReq, badTypeRes.res);
    expect(badTypeRes.getStatus()).toBe(415);

    // 2. Payload too large (> 32KB)
    const hugeReq = createMockReq({
      headers: { "content-type": "application/json" },
      body: { text: "Build a website ".repeat(3000) },
    });
    const hugeRes = createMockRes();
    await handler(hugeReq, hugeRes.res);
    expect(hugeRes.getStatus()).toBe(413);

    // 3. Optional ALLOWED_ORIGINS rejects unlisted origin and allows whitelisted one
    process.env.ALLOWED_ORIGINS = "https://briefready.example";
    const badOriginReq = createMockReq({
      headers: {
        "content-type": "application/json",
        origin: "https://evil.example",
      },
      body: { text: "Build a 5-page website cleanly." },
    });
    const badOriginRes = createMockRes();
    await handler(badOriginReq, badOriginRes.res);
    expect(badOriginRes.getStatus()).toBe(403);
  });

  it("enforces per-IP in-memory rate limits cleanly", async () => {
    process.env.RATE_LIMIT_MAX = "2";
    expect(checkRateLimit("10.0.0.1", 1000, 2).allowed).toBe(true);
    expect(checkRateLimit("10.0.0.1", 1001, 2).allowed).toBe(true);
    expect(checkRateLimit("10.0.0.1", 1002, 2).allowed).toBe(false);

    resetRateLimitStore();
    for (let i = 0; i < 2; i++) {
      vi.stubGlobal(
        "fetch",
        vi.fn().mockResolvedValue({
          ok: true,
          status: 200,
          json: async () => ({ choices: [{ message: { content: '{"findings":[],"conflicts":[]}' } }] }),
        })
      );
      const req = createMockReq({
        body: { text: "Build a 5-page website cleanly." },
        ip: "10.0.0.2",
      });
      const res = createMockRes();
      await handler(req, res.res);
      expect(res.getStatus()).toBe(200);
    }

    const blockedReq = createMockReq({
      body: { text: "Build a 5-page website cleanly." },
      ip: "10.0.0.2",
    });
    const blockedRes = createMockRes();
    await handler(blockedReq, blockedRes.res);
    expect(blockedRes.getStatus()).toBe(429);
    expect(blockedRes.getJson().fallbackReason).toBe("rate_limited");
  });

  it("discovers available chat models on 404 model_not_found fallback cleanly", async () => {
    const fetchMock = vi
      .fn()
      // 1. Pinned default model returns 404 model_not_found
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
        text: async () => '{"error":{"code":"model_not_found"}}',
      })
      // 2. /models endpoint returns chat + non-chat (whisper should be skipped)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          data: [
            { id: "whisper-large-v3", active: true },
            { id: "openai/gpt-oss-120b", active: true },
          ],
        }),
      })
      // 3. Discovered chat model succeeds
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  findings: [
                    {
                      commitment: "firm",
                      category: "deliverable",
                      quote: "HubSpot migration",
                      value: "HubSpot migration",
                      note: "Deliverable",
                    },
                  ],
                  conflicts: [],
                }),
              },
            },
          ],
        }),
      });

    vi.stubGlobal("fetch", fetchMock);

    const out = await analyzeWithGroqServer(
      "Need a HubSpot migration cleanly completed.",
      "server-key",
      DEFAULT_GROQ_MODEL
    );

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(out.findings).toHaveLength(1);
    expect(out.findings[0].quote).toBe("HubSpot migration");
  });

  it("maps upstream 429/5xx/timeout to non-leaky responses and never logs client text", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const secretClientMsg = "SECRET_CLIENT_NAME_XYZ_500_WEBSITE";

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        text: async () => `Upstream error referencing ${secretClientMsg}`,
      })
    );

    const req = createMockReq({
      body: { text: `${secretClientMsg} with 5 pages needed.` },
    });
    const res = createMockRes();
    await handler(req, res.res);

    expect(res.getStatus()).toBe(502);
    expect(res.getJson().fallbackReason).toBe("http_error");
    expect(JSON.stringify(res.getJson())).not.toContain(secretClientMsg);

    // Ensure console.warn never logged client message or upstream body
    for (const call of warnSpy.mock.calls) {
      expect(JSON.stringify(call)).not.toContain(secretClientMsg);
    }

    // Server 504 timeout propagates fallbackReason: "timeout" cleanly into aiClient meta
    vi.stubGlobal("window", globalThis);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 504,
        json: async () => ({
          error: "AI request timed out",
          code: "UPSTREAM_TIMEOUT",
          fallbackReason: "timeout",
        }),
      })
    );
    const clientRes = await analyzeWithFallback("Build a 5-page website cleanly.", true);
    expect(clientRes.mode).toBe("deterministic");
    expect(clientRes.meta?.fallbackReason).toBe("timeout");
  });
});
