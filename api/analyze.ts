import type { IncomingMessage, ServerResponse } from "node:http";

const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_MODELS_ENDPOINT = "https://api.groq.com/openai/v1/models";
const DEFAULT_GROQ_MODEL = "llama-3.3-70b-versatile";
const PREFERRED_FALLBACK_MODELS = [
  "llama-3.3-70b-versatile",
  "openai/gpt-oss-120b",
  "llama-3.1-8b-instant",
  "openai/gpt-oss-20b",
  "qwen/qwen3.8-27b",
  "qwen/qwen3-32b",
];
const NON_CHAT_MODEL_RE =
  /(?:whisper|orpheus|tts|stt|guard|safeguard|prompt-guard|playai|distil-whisper|allam)/i;
const MAX_INPUT_CHARS = 5000;
const MIN_INPUT_CHARS = 15;

export type RawAiFinding = {
  label: "confirmed" | "unclear";
  category:
    | "deliverable"
    | "scope"
    | "feature"
    | "deadline"
    | "budget"
    | "content"
    | "design"
    | "technology"
    | "hosting"
    | "revisions"
    | "definition_of_done"
    | "exclusion";
  quote: string;
  value?: string;
  note: string;
  budgetRole?: string;
};

export type RawAiConflict = {
  label: "conflict" | "check";
  category: RawAiFinding["category"];
  quoteA: string;
  quoteB: string;
  reason: string;
  isCorrection?: boolean;
};

export type RawAiResponse = {
  findings: RawAiFinding[];
  conflicts: RawAiConflict[];
  irrelevantCategories?: RawAiFinding["category"][];
};

const SYSTEM_PROMPT = `You are BriefReady's precision scope-extraction engine. Analyze ANY client project request (web, mobile, branding, video, marketing, consulting, automation, or general/outlier requests) and return STRICT JSON.

CORE INVARIANTS (NEVER VIOLATE):
1. NO SILENT ASSUMPTIONS:
   - "confirmed" ONLY when explicitly and concretely stated (exact deliverable, concrete count/metric, absolute calendar date like "20 January" or "2027-01-20", single explicit budget figure, explicit responsibility, explicit exclusion like "no blog").
   - "unclear" for ANY vague adjective ("modern", "clean", "simple", "fast", "ASAP", "affordable"), hedged phrasing ("maybe", "about 5", "around $500", "under $500", "up to 80k"), budget/scope ranges ("15k-20k", "5-7 pages"), or relative timeframes ("by Friday", "next week", "in 2 weeks", "Q2", "mid-May").
2. EXACT VERBATIM QUOTES ONLY:
   - Every "quote", "quoteA", and "quoteB" MUST be copied CHARACTER-FOR-CHARACTER (exact casing, punctuation, spaces) as a contiguous substring of the user's input text.
   - NEVER paraphrase, normalize, or combine non-contiguous words inside a quote. Unverified quotes are dropped by the Evidence Guard.
3. CONTRADICTIONS & TENSIONS:
   - Add to "conflicts" with label="conflict" when two statements in the message cannot both be true:
     * C1: two different scope counts in the same unit family, two different deadlines, or two different competing total budgets (do NOT flag budget ranges like "up to 80k" or distinct payment roles like "deposit 10k" + "total 50k").
     * C2: an item requested and also explicitly excluded ("no login" vs "users must be able to log in").
     * Semantic conflicts in general/outlier requests (e.g. "static brochure site with no database" vs "user accounts and real-time order tracking").
     * Set "isCorrection": true if words like "actually", "instead", "make it", "change that to", "scrap that" introduce the later statement.
   - Add to "conflicts" with label="check" ONLY for possible tension needing client confirmation (e.g. "one-page site" alongside "online shop" or "members area").
   - When two statements conflict, put them in "conflicts" and DO NOT also put them as "confirmed" in "findings".
4. CATEGORIES (use ONLY these exact keys):
   deliverable, scope, feature, deadline, budget, content, design, technology, hosting, revisions, definition_of_done, exclusion.
5. IRRELEVANT CATEGORIES:
   - In "irrelevantCategories", list any of the 12 categories that clearly do NOT apply to the request's domain (for example, ["technology", "hosting"] for a logo, brochure, video, or copywriting request). Never mark deliverable, scope, deadline, or budget irrelevant.

OUTPUT JSON SCHEMA:
{
  "findings": [
    {
      "label": "confirmed" | "unclear",
      "category": "<one of 12 categories>",
      "quote": "<exact verbatim substring from input>",
      "value": "<short normalized value, ONLY when label is confirmed>",
      "note": "<short neutral explanation>",
      "budgetRole": "<optional: Deposit | Advance | Monthly | Retainer | Total, only for role-labelled budgets>"
    }
  ],
  "conflicts": [
    {
      "label": "conflict" | "check",
      "category": "<one of 12 categories>",
      "quoteA": "<exact verbatim earlier substring>",
      "quoteB": "<exact verbatim later substring>",
      "reason": "<neutral 1-sentence explanation>",
      "isCorrection": true | false
    }
  ],
  "irrelevantCategories": ["<optional category names not applicable to this domain>"]
}`;

function extractJsonPayload(content: string): Partial<RawAiResponse> {
  const trimmed = content.trim();
  const fenceMatch = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  const candidate = fenceMatch ? fenceMatch[1] : trimmed;
  try {
    return JSON.parse(candidate) as Partial<RawAiResponse>;
  } catch {
    const firstBrace = candidate.indexOf("{");
    const lastBrace = candidate.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(candidate.slice(firstBrace, lastBrace + 1)) as Partial<RawAiResponse>;
    }
    throw new Error("Groq returned invalid JSON");
  }
}

async function fetchAvailableChatModels(apiKey: string): Promise<string[]> {
  const res = await fetch(GROQ_MODELS_ENDPOINT, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (!res.ok) return [];
  const data = (await res.json()) as { data?: { id?: string; active?: boolean }[] };
  const activeIds = (data.data ?? [])
    .filter((m) => m.id && m.active !== false && !NON_CHAT_MODEL_RE.test(m.id))
    .map((m) => m.id!);

  const rank = (id: string): number => {
    const idx = PREFERRED_FALLBACK_MODELS.indexOf(id);
    return idx === -1 ? PREFERRED_FALLBACK_MODELS.length : idx;
  };
  return activeIds.sort((a, b) => rank(a) - rank(b));
}

async function callGroqChat(
  text: string,
  apiKey: string,
  model: string,
  useJsonFormat: boolean
): Promise<Response> {
  const body: Record<string, unknown> = {
    model,
    temperature: 0,
    max_tokens: 2500,
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content: `Analyze this client project request verbatim:\n\n<<<REQUEST_START>>>\n${text}\n<<<REQUEST_END>>>`,
      },
    ],
  };
  if (useJsonFormat) {
    body.response_format = { type: "json_object" };
  }

  return fetch(GROQ_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
}

export async function analyzeWithGroqServer(
  rawText: string,
  apiKey: string,
  model: string = DEFAULT_GROQ_MODEL
): Promise<RawAiResponse> {
  const text = rawText.slice(0, MAX_INPUT_CHARS);
  let activeModel = model;
  let response = await callGroqChat(text, apiKey, activeModel, true);
  let errText = response.ok ? "" : await response.text().catch(() => "");

  // If the requested model isn't enabled/found on this Groq account, auto-pick an available chat model
  if (
    !response.ok &&
    (response.status === 404 ||
      /model_not_found|model_decommissioned|does not exist|access to it/i.test(errText))
  ) {
    const available = await fetchAvailableChatModels(apiKey);
    for (const candidateModel of available) {
      if (candidateModel === activeModel) continue;
      activeModel = candidateModel;
      response = await callGroqChat(text, apiKey, activeModel, true);
      if (response.ok) break;
      errText = await response.text().catch(() => "");
      if (
        response.status === 400 &&
        /response_format|json_object/i.test(errText)
      ) {
        response = await callGroqChat(text, apiKey, activeModel, false);
        if (response.ok) break;
        errText = await response.text().catch(() => "");
      }
    }
  } else if (
    !response.ok &&
    response.status === 400 &&
    /response_format|json_object/i.test(errText)
  ) {
    response = await callGroqChat(text, apiKey, activeModel, false);
    if (!response.ok) {
      errText = await response.text().catch(() => "");
    }
  }

  if (!response.ok) {
    throw new Error(`Groq API error (${response.status}): ${errText.slice(0, 200)}`);
  }

  const data = (await response.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error("Groq returned an empty completion");
  }

  const parsed = extractJsonPayload(content);
  return {
    findings: Array.isArray(parsed.findings) ? parsed.findings : [],
    conflicts: Array.isArray(parsed.conflicts) ? parsed.conflicts : [],
    irrelevantCategories: Array.isArray(parsed.irrelevantCategories)
      ? parsed.irrelevantCategories
      : [],
  };
}

function readJsonBody(req: IncomingMessage): Promise<Record<string, unknown>> {
  const preParsed = (req as IncomingMessage & { body?: unknown }).body;
  if (preParsed && typeof preParsed === "object") {
    return Promise.resolve(preParsed as Record<string, unknown>);
  }
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let totalBytes = 0;
    req.on("data", (chunk: Buffer) => {
      totalBytes += chunk.length;
      if (totalBytes > 64 * 1024) {
        reject(new Error("Request body too large"));
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      try {
        const raw = Buffer.concat(chunks).toString("utf8");
        resolve(raw ? (JSON.parse(raw) as Record<string, unknown>) : {});
      } catch {
        reject(new Error("Invalid JSON body"));
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(payload));
}

export default async function handler(
  req: IncomingMessage,
  res: ServerResponse
): Promise<void> {
  if (req.method !== "POST") {
    sendJson(res, 405, { error: "Method not allowed" });
    return;
  }

  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    sendJson(res, 503, {
      error: "GROQ_API_KEY is not configured on the server",
      code: "NO_API_KEY",
    });
    return;
  }

  let body: Record<string, unknown>;
  try {
    body = await readJsonBody(req);
  } catch (err) {
    sendJson(res, 400, {
      error: err instanceof Error ? err.message : "Invalid request body",
    });
    return;
  }

  const text = typeof body.text === "string" ? body.text : "";
  if (text.trim().length < MIN_INPUT_CHARS) {
    sendJson(res, 400, {
      error: `Request text must be at least ${MIN_INPUT_CHARS} characters`,
    });
    return;
  }

  const model = process.env.GROQ_MODEL?.trim() || DEFAULT_GROQ_MODEL;

  try {
    const result = await analyzeWithGroqServer(text, apiKey, model);
    sendJson(res, 200, result);
  } catch (err) {
    sendJson(res, 502, {
      error: err instanceof Error ? err.message : "AI analysis failed",
      code: "UPSTREAM_ERROR",
    });
  }
}
