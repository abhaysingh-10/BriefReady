import type { IncomingMessage, ServerResponse } from "node:http";

const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const GROQ_MODELS_ENDPOINT = "https://api.groq.com/openai/v1/models";
const DEFAULT_GROQ_MODEL = "llama-3.3-70b-versatile";
const PREFERRED_FALLBACK_MODELS = [
  "llama-3.3-70b-versatile",
  "llama-3.1-8b-instant",
  "openai/gpt-oss-20b",
  "openai/gpt-oss-120b",
  "qwen/qwen3-32b",
];
const NON_CHAT_MODEL_RE =
  /(?:whisper|orpheus|tts|stt|guard|safeguard|prompt-guard|playai|distil-whisper|allam)/i;
const MAX_SUPPORTING_CONTEXT_CHARS = 2500;

export type SummarizeFieldStatus =
  | "confirmed"
  | "unclear"
  | "conflict"
  | "check"
  | "missing";

export type SummarizeFieldInput = {
  key?: string;
  label: string;
  value: string;
  status?: SummarizeFieldStatus;
  answered?: boolean;
  isConfirmed: boolean;
  isApproximate?: boolean;
  isConditional?: boolean;
  qualifications?: string[];
  conflictNote?: string;
  unclearHints?: string[];
  checkNote?: string;
};

export type SummarizeRequest = {
  fields: SummarizeFieldInput[];
  supportingContext?: string;
  removedItems?: string[];
};

const EMPTY_BRIEF_SUMMARY =
  "No project details have been confirmed yet. Fill in the brief fields to generate a project summary.";

const SYSTEM_PROMPT = `You are a project brief writer for BriefReady. Your job is to write a concise, neutral, professional project overview from the CURRENT structured Brief fields.

AUTHORITY & SOURCE OF TRUTH:
1. The CURRENT_BRIEF_FIELDS JSON array is the sole authoritative source of facts.
2. SUPPORTING_CLIENT_MESSAGE (if provided) is secondary background context ONLY. You may use it solely to clarify high-level project domain or purpose (for example, industry or audience) when consistent with the Brief fields.
3. NEVER extract, restore, or infer deliverables, scope sizes, features, exclusions, technologies, hosting, content owners, deadlines, or budgets from SUPPORTING_CLIENT_MESSAGE if they are absent, changed, unresolved, or listed in REMOVED_OR_SUPERSEDED_ITEMS.
4. NEVER mention anything listed in REMOVED_OR_SUPERSEDED_ITEMS.

HOW TO HANDLE FIELD STATUSES:
- "confirmed": State clearly and directly as part of the agreed project scope.
- "unclear": NEVER state as a confirmed fact. Preserve qualifiers (such as "approximately", "around", "maybe", "possibly", "tentative", ranges, or "subject to confirmation"). Mention clarification is needed when relevant.
- "conflict": NEVER select one conflicting side or state conflicting figures/requirements as confirmed. Briefly state that conflicting requirements for that topic need clarification.
- "check": Treat possible scope tensions as an open point to confirm, not a confirmed fact or hard contradiction.
- "missing": NEVER invent values. Do NOT mechanically list every missing field. Only mention missing core decisions (such as scope, budget, or deadline) briefly when helpful to the overview.

WRITING STYLE & ADAPTATION:
- Write in third person as a practical project overview so a reader understands the actual scope without reading every field individually.
- Combine related fields into natural, complete sentences (for example: what is being built + project type/purpose + scope + main features/tech; important exclusions; content responsibilities; budget and timeline; key unresolved or conflicting points).
- Adapt length strictly to the available information: 1-2 short sentences for sparse briefs, and a concise multi-sentence paragraph for detailed briefs. Do NOT pad to hit any word count.
- Use concrete project details from the Brief. Omit categories with no meaningful information unless briefly noting a key unresolved gap.
- NEVER write a story, sales pitch, or marketing copy. Avoid hype or filler adjectives (such as "cutting-edge", "seamless", "modern digital solution", "comprehensive platform", "empower", "elevate").
- NEVER output a mechanical "Field: Value" list, bullet points, JSON, headings, meta-commentary, or wrapping quotes.
- If no fields have confirmed, unclear, conflicting, or check details, return exactly: "${EMPTY_BRIEF_SUMMARY}"
- Return ONLY the plain overview text.`;

export function normalizeSummarizeFields(
  fields: SummarizeFieldInput[]
): Required<
  Pick<
    SummarizeFieldInput,
    | "key"
    | "label"
    | "value"
    | "status"
    | "answered"
    | "isConfirmed"
    | "isApproximate"
    | "isConditional"
    | "qualifications"
  >
> &
  Pick<SummarizeFieldInput, "conflictNote" | "unclearHints" | "checkNote"> extends infer T
  ? T[]
  : never {
  return fields.map((f) => {
    const value = typeof f.value === "string" ? f.value.trim() : "";
    const isPlaceholder =
      value.length === 0 ||
      /^(?:to\s+be\s+confirmed|tbc|tbd|not\s+confirmed|unconfirmed|unknown|none|n\/a|-+)$/i.test(
        value
      );
    const inferredStatus: SummarizeFieldStatus =
      f.status ??
      (f.conflictNote
        ? "conflict"
        : f.checkNote
          ? "check"
          : f.isConfirmed && !isPlaceholder
            ? "confirmed"
            : f.unclearHints && f.unclearHints.length > 0
              ? "unclear"
              : !isPlaceholder
                ? "unclear"
                : "missing");

    return {
      key: typeof f.key === "string" && f.key.trim() ? f.key.trim() : f.label.toLowerCase().replace(/\s+/g, "_"),
      label: typeof f.label === "string" ? f.label.trim() : "",
      value: value || "To be confirmed",
      status: inferredStatus,
      answered: typeof f.answered === "boolean" ? f.answered : !isPlaceholder,
      isConfirmed: inferredStatus === "confirmed",
      isApproximate: Boolean(f.isApproximate),
      isConditional: Boolean(f.isConditional),
      qualifications: Array.isArray(f.qualifications)
        ? f.qualifications.filter((q): q is string => typeof q === "string" && q.trim().length > 0)
        : [],
      ...(typeof f.conflictNote === "string" && f.conflictNote.trim()
        ? { conflictNote: f.conflictNote.trim() }
        : {}),
      ...(Array.isArray(f.unclearHints) && f.unclearHints.length > 0
        ? { unclearHints: f.unclearHints }
        : {}),
      ...(typeof f.checkNote === "string" && f.checkNote.trim()
        ? { checkNote: f.checkNote.trim() }
        : {}),
    };
  });
}

export function buildSummaryUserMessage(req: SummarizeRequest): {
  hasMeaningfulInput: boolean;
  userMessage: string;
} {
  const normalized = normalizeSummarizeFields(req.fields);
  const meaningful = normalized.filter(
    (f) => f.answered || f.status === "unclear" || f.status === "conflict" || f.status === "check"
  );

  if (meaningful.length === 0) {
    return {
      hasMeaningfulInput: false,
      userMessage: "",
    };
  }

  const activeFields = normalized.filter((f) => f.status !== "missing");
  const missingCoreLabels = normalized
    .filter(
      (f) =>
        f.status === "missing" &&
        ["deliverable", "scope", "budget", "deadline"].includes(f.key)
    )
    .map((f) => f.label);

  const sections: string[] = [
    `CURRENT_BRIEF_FIELDS (authoritative source of truth):\n${JSON.stringify(activeFields, null, 2)}`,
  ];

  if (missingCoreLabels.length > 0) {
    sections.push(
      `UNRESOLVED_CORE_FIELDS (currently "To be confirmed" — mention briefly only if useful, do NOT invent values and do NOT list other minor missing fields):\n${JSON.stringify(missingCoreLabels)}`
    );
  }

  const removed = Array.isArray(req.removedItems)
    ? req.removedItems.filter((item): item is string => typeof item === "string" && item.trim().length > 0)
    : [];
  if (removed.length > 0) {
    sections.push(
      `REMOVED_OR_SUPERSEDED_ITEMS (NEVER mention these):\n${JSON.stringify(removed)}`
    );
  }

  const supporting =
    typeof req.supportingContext === "string"
      ? req.supportingContext.trim().slice(0, MAX_SUPPORTING_CONTEXT_CHARS)
      : "";
  if (supporting.length > 0) {
    sections.push(
      `SUPPORTING_CLIENT_MESSAGE (background purpose/domain context ONLY; CURRENT_BRIEF_FIELDS overrides everything here):\n<<<CONTEXT_START>>>\n${supporting}\n<<<CONTEXT_END>>>`
    );
  }

  sections.push(
    "Write the concise, factual project overview strictly from CURRENT_BRIEF_FIELDS."
  );

  return {
    hasMeaningfulInput: true,
    userMessage: sections.join("\n\n"),
  };
}

export function cleanAndValidateSummaryOutput(
  raw: string,
  removedItems: string[] = []
): string {
  let cleaned = raw.trim();
  if (
    (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
    (cleaned.startsWith("'") && cleaned.endsWith("'"))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }
  cleaned = cleaned.replace(/^(?:project\s+summary|summary|overview)\s*:\s*/i, "").trim();

  if (cleaned.length < 12) {
    throw new Error("Summary response too short");
  }
  if (cleaned.startsWith("{") || cleaned.startsWith("[") || /^[-*•]\s+/m.test(cleaned)) {
    throw new Error("Summary response used invalid formatting");
  }

  const lower = cleaned.toLowerCase();
  for (const item of removedItems) {
    const trimmed = item.trim();
    if (trimmed.length < 3) continue;
    const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`\\b${escaped}\\b`, "i").test(lower)) {
      throw new Error(`Summary reintroduced removed item: ${trimmed}`);
    }
  }

  return cleaned;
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

async function callGroq(
  userMessage: string,
  apiKey: string,
  model: string
): Promise<Response> {
  return fetch(GROQ_ENDPOINT, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0.15,
      max_tokens: 1200,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userMessage },
      ],
    }),
  });
}

export async function generateSummary(
  request: SummarizeRequest,
  apiKey: string
): Promise<string> {
  const { hasMeaningfulInput, userMessage } = buildSummaryUserMessage(request);
  if (!hasMeaningfulInput) {
    return EMPTY_BRIEF_SUMMARY;
  }

  const preferredModel = process.env.GROQ_MODEL?.trim() || DEFAULT_GROQ_MODEL;
  const candidateQueue = [preferredModel];
  const removed = Array.isArray(request.removedItems) ? request.removedItems : [];

  const tryModel = async (model: string): Promise<{ ok: boolean; status: number; errText: string; summary?: string }> => {
    const response = await callGroq(userMessage, apiKey, model);
    if (!response.ok) {
      const errText = await response.text().catch(() => "");
      return { ok: false, status: response.status, errText };
    }
    const data = (await response.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    const content = data.choices?.[0]?.message?.content?.trim();
    if (!content) {
      return { ok: false, status: 502, errText: "Empty content from model" };
    }
    const cleaned = cleanAndValidateSummaryOutput(content, removed);
    return { ok: true, status: 200, errText: "", summary: cleaned };
  };

  let attempt = await tryModel(preferredModel);
  if (attempt.ok && attempt.summary) {
    return attempt.summary;
  }

  if (
    attempt.status === 404 ||
    /model_not_found|model_decommissioned|does not exist|access to it/i.test(attempt.errText)
  ) {
    const available = await fetchAvailableChatModels(apiKey);
    for (const m of available) {
      if (!candidateQueue.includes(m)) candidateQueue.push(m);
    }
  }
  for (const m of PREFERRED_FALLBACK_MODELS) {
    if (!candidateQueue.includes(m)) candidateQueue.push(m);
  }

  for (const candidate of candidateQueue.slice(1)) {
    try {
      attempt = await tryModel(candidate);
      if (attempt.ok && attempt.summary) {
        return attempt.summary;
      }
    } catch (err) {
      attempt = {
        ok: false,
        status: 502,
        errText: err instanceof Error ? err.message : "Validation failed",
      };
    }
  }

  throw new Error(`Groq summary failed (${attempt.status}): ${attempt.errText.slice(0, 180)}`);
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
      if (totalBytes > 48 * 1024) {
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
    sendJson(res, 503, { error: "GROQ_API_KEY not configured", code: "NO_API_KEY" });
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

  if (!Array.isArray(body.fields)) {
    sendJson(res, 400, { error: "fields array is required" });
    return;
  }

  const summarizeReq: SummarizeRequest = {
    fields: body.fields as SummarizeFieldInput[],
    supportingContext:
      typeof body.supportingContext === "string" ? body.supportingContext : undefined,
    removedItems: Array.isArray(body.removedItems)
      ? (body.removedItems as string[])
      : undefined,
  };

  try {
    const summary = await generateSummary(summarizeReq, apiKey);
    sendJson(res, 200, { summary });
  } catch (err) {
    sendJson(res, 502, {
      error: err instanceof Error ? err.message : "Summary generation failed",
      code: "UPSTREAM_ERROR",
    });
  }
}
