import { afterEach, describe, expect, it, vi } from "vitest";
import { buildAnalyzeResultFromAi, type RawAiResponse } from "../aiAdapter";
import { analyzeWithFallback } from "../aiClient";
import { buildBrief, buildQuestions } from "../generators";
import { isContradictionFinding, isPresentFinding } from "../types";

describe("Guarded AI Adapter & Offline Fallback", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("handles general/outlier requests verbatim and skips domain-irrelevant Missing items", () => {
    const text =
      "We need a HubSpot CRM migration with 3 automated email workflows by 15th March for $2,500.";
    const raw: RawAiResponse = {
      findings: [
        {
          label: "confirmed",
          category: "deliverable",
          quote: "HubSpot CRM migration",
          value: "HubSpot CRM migration",
          note: "Requested CRM migration deliverable",
        },
        {
          label: "confirmed",
          category: "scope",
          quote: "3 automated email workflows",
          value: "3 email workflows",
          note: "Explicit scope count",
        },
        {
          label: "confirmed",
          category: "deadline",
          quote: "by 15th March",
          value: "15 March",
          note: "Explicit deadline",
        },
        {
          label: "confirmed",
          category: "budget",
          quote: "$2,500",
          value: "$2,500",
          note: "Explicit budget",
        },
      ],
      conflicts: [],
      irrelevantCategories: ["hosting"],
    };

    const res = buildAnalyzeResultFromAi(text, raw);
    expect(res.mode).toBe("ai");
    expect(res.guard.dropped).toHaveLength(0);
    expect(res.counts?.confirmed).toBe(4);
    expect(res.counts?.quotesVerified).toBe(4);
    expect(
      res.findings.some((f) => f.label === "missing" && f.category === "hosting")
    ).toBe(false);

    const brief = buildBrief(res.findings);
    expect(brief.find((b) => b.key === "deliverable")?.value).toBe(
      "HubSpot CRM migration"
    );
  });

  it("drops hallucinated or paraphrased AI quotes via Evidence Guard", () => {
    const text = "Build a 5-page website by 20 January.";
    const raw: RawAiResponse = {
      findings: [
        {
          label: "confirmed",
          category: "deliverable",
          quote: "website",
          value: "Website",
          note: "Explicit deliverable",
        },
        {
          label: "confirmed",
          category: "budget",
          quote: "$5,000 budget", // hallucinated; not in text
          value: "$5,000",
          note: "Hallucinated budget",
        },
      ],
      conflicts: [
        {
          label: "conflict",
          category: "scope",
          quoteA: "5-page",
          quoteB: "10 pages", // hallucinated second quote
          reason: "Hallucinated conflict",
        },
      ],
    };

    const res = buildAnalyzeResultFromAi(text, raw);
    expect(res.guard.dropped).toHaveLength(2);
    expect(res.findings.some((f) => f.category === "budget" && f.label === "confirmed")).toBe(
      false
    );
    expect(res.findings.filter(isContradictionFinding)).toHaveLength(0);

    const brief = buildBrief(res.findings);
    expect(brief.find((b) => b.key === "budget")?.value).toBe("To be confirmed");
  });

  it("downgrades AI Confirmed on vague/hedged/relative phrases to Unclear", () => {
    const text = "Build a modern website by Friday, budget under $500.";
    const raw: RawAiResponse = {
      findings: [
        {
          label: "confirmed",
          category: "design",
          quote: "modern",
          value: "Modern",
          note: "AI mistakenly confirmed vague term",
        },
        {
          label: "confirmed",
          category: "deliverable",
          quote: "website",
          value: "Website",
          note: "Explicit deliverable",
        },
        {
          label: "confirmed",
          category: "deadline",
          quote: "by Friday",
          value: "Friday",
          note: "AI mistakenly confirmed relative date",
        },
        {
          label: "confirmed",
          category: "budget",
          quote: "under $500",
          value: "$500",
          note: "AI mistakenly confirmed budget cap",
        },
      ],
      conflicts: [],
    };

    const res = buildAnalyzeResultFromAi(text, raw);
    expect(res.findings.find((f) => f.category === "design")?.label).toBe("unclear");
    expect(res.findings.find((f) => f.category === "deadline")?.label).toBe("unclear");
    expect(res.findings.find((f) => f.category === "budget")?.label).toBe("unclear");
    expect(res.findings.find((f) => f.category === "deliverable")?.label).toBe(
      "confirmed"
    );

    const brief = buildBrief(res.findings);
    expect(brief.find((b) => b.key === "budget")?.value).toBe("To be confirmed");
    expect(brief.find((b) => b.key === "deadline")?.value).toBe("To be confirmed");
  });

  it("verifies semantic AI conflicts and generates Ask first choice questions", () => {
    const text =
      "We only want a static brochure site with no backend. Also users need accounts and live inventory sync.";
    const raw: RawAiResponse = {
      findings: [],
      conflicts: [
        {
          label: "conflict",
          category: "feature",
          quoteA: "static brochure site with no backend",
          quoteB: "users need accounts and live inventory sync",
          reason: "Static site with no backend conflicts with user accounts and live sync.",
          isCorrection: false,
        },
      ],
    };

    const res = buildAnalyzeResultFromAi(text, raw);
    expect(res.guard.dropped).toHaveLength(0);
    expect(res.counts?.conflict).toBe(1);
    expect(res.counts?.quotesVerified).toBe(2);

    const qs = buildQuestions(res.findings);
    const featureQ = qs.find((q) => q.category === "feature");
    expect(featureQ?.priority).toBe("first");
    expect(featureQ?.kind).toBe("conflict");
  });

  it("runs deterministic offline fallback automatically when /api/analyze fails or AI is disabled", async () => {
    const text = "I need a 5 page website. Actually make it 12 pages.";

    // Disabled AI runs deterministic directly without fetch
    const offRes = await analyzeWithFallback(text, false);
    expect(offRes.mode).toBe("deterministic");
    expect(offRes.counts?.conflict).toBe(1);

    // Stub window & fetch returning 503 NO_API_KEY
    vi.stubGlobal("window", globalThis);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 503,
        json: async () => ({
          code: "NO_API_KEY",
          error: "GROQ_API_KEY is not configured on the server",
        }),
      })
    );

    const fallbackRes = await analyzeWithFallback(text, true);
    expect(fallbackRes.mode).toBe("deterministic");
    expect(fallbackRes.fallbackReason).toContain("Groq API key");
    expect(fallbackRes.meta?.fallbackReason).toBe("no_key");
    expect(fallbackRes.counts?.conflict).toBe(1);
  });

  it("enforces N3 sharedFigure, skip-negation, must-not-flag safety, and meta fallback reasons (Phase A)", async () => {
    // 1. N3 sharedFigure applies in AI mode even on non-standard units like "workflows"
    const n3Text = "Need 5 workflows, budget is 5.";
    const n3Raw: RawAiResponse = {
      findings: [
        {
          label: "confirmed",
          category: "scope",
          quote: "5 workflows",
          value: "5 workflows",
          note: "Scope",
        },
        {
          label: "confirmed",
          category: "budget",
          quote: "budget is 5",
          value: "5",
          note: "AI wrongly confirmed bare 5",
        },
      ],
      conflicts: [],
    };
    const n3Res = buildAnalyzeResultFromAi(n3Text, n3Raw);
    const n3Budget = n3Res.findings.find((f) => f.category === "budget");
    expect(n3Budget?.label).toBe("unclear");
    if (n3Budget && n3Budget.label === "unclear") {
      expect(n3Budget.noteIds).toContain("sharedFigure");
    }

    // 2. "skip the blog" flips to exclusion while "skip ahead" does NOT falsely exclude "blog"
    const negRes = buildAnalyzeResultFromAi("Build a website, skip the blog.", {
      findings: [
        {
          label: "confirmed",
          category: "feature",
          quote: "blog",
          value: "Blog",
          note: "Feature",
        },
      ],
      conflicts: [],
    });
    expect(
      negRes.findings.some((f) => f.label === "confirmed" && f.category === "feature")
    ).toBe(false);
    expect(
      negRes.findings.some((f) => f.label === "confirmed" && f.category === "exclusion")
    ).toBe(true);
    expect(negRes.meta?.engineDisagreements).toBeGreaterThanOrEqual(1);

    const safeSkip = buildAnalyzeResultFromAi("Skip ahead to features, we definitely need a blog.", {
      findings: [
        {
          label: "confirmed",
          category: "feature",
          quote: "blog",
          value: "Blog",
          note: "Feature",
        },
      ],
      conflicts: [],
    });
    expect(
      safeSkip.findings.some((f) => f.label === "confirmed" && f.category === "feature")
    ).toBe(true);
    expect(
      safeSkip.findings.some((f) => f.category === "exclusion")
    ).toBe(false);

    // 3. Structured fallbackReason codes in meta
    vi.stubGlobal("window", globalThis);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 429,
        json: async () => ({ error: "Rate limited" }),
      })
    );
    const rateRes = await analyzeWithFallback("Build a 5-page website.", true);
    expect(rateRes.meta?.fallbackReason).toBe("rate_limited");

    const abortErr = new Error("Aborted");
    abortErr.name = "AbortError";
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(abortErr));
    const timeoutRes = await analyzeWithFallback("Build a 5-page website.", true);
    expect(timeoutRes.meta?.fallbackReason).toBe("timeout");

    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({
          findings: [
            {
              label: "confirmed",
              category: "budget",
              quote: "invented quote not present",
              value: "$9000",
              note: "Fabricated",
            },
          ],
          conflicts: [],
        }),
      })
    );
    const unverifiedRes = await analyzeWithFallback("Build a 5-page website.", true);
    expect(unverifiedRes.mode).toBe("deterministic");
    expect(unverifiedRes.meta?.fallbackReason).toBe("no_verified_quotes");
  });

  it("preserves Deliverable and prevents conflicted Confirmed leakage when merging partial AI output", () => {
    const text =
      "We need a one-page website for our store and members area. Make it 5 pages with a contact form and no login. Actually make it 12 pages, users must log in, and add a blog. Deadline is 2027-01-20, wait we need to launch by 2027-03-10. Budget ₹40,000, later they said ₹75,000 total.";

    const raw: RawAiResponse = {
      findings: [
        {
          label: "confirmed",
          category: "deadline",
          quote: "2027-01-20",
          note: "Absolute ISO deadline date stated",
        },
        {
          label: "confirmed",
          category: "deadline",
          quote: "by 2027-03-10",
          note: "Absolute ISO deadline date stated",
        },
        {
          label: "confirmed",
          category: "feature",
          quote: "store and members area",
          value: "Store and members area",
          note: "Requested feature",
        },
        {
          label: "confirmed",
          category: "feature",
          quote: "contact form",
          value: "Contact form",
          note: "Contact form feature",
        },
        {
          label: "confirmed",
          category: "scope",
          quote: "12 pages",
          value: "12 pages",
          note: "Explicit scope quantity: 12 pages",
        },
        {
          label: "confirmed",
          category: "feature",
          quote: "add a blog",
          value: "Blog",
          note: "Blog feature",
        },
        {
          label: "confirmed",
          category: "budget",
          quote: "₹75,000",
          value: "₹75,000",
          budgetRole: "Total",
          note: "Explicit budget stated",
        },
      ],
      conflicts: [
        {
          label: "conflict",
          category: "feature",
          quoteA: "no login",
          quoteB: "users must log in",
          reason: "Login requirement contradictory",
        },
        {
          label: "conflict",
          category: "budget",
          quoteA: "₹40,000",
          quoteB: "₹75,000 total",
          reason: "Budget amount changed",
          isCorrection: true,
        },
        {
          label: "conflict",
          category: "scope",
          quoteA: "one-page",
          quoteB: "5 pages",
          reason: "The client gave two different page counts.",
          isCorrection: true,
        },
      ],
    };

    const res = buildAnalyzeResultFromAi(text, raw);
    const ids = res.findings.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);

    expect(
      res.findings.some(
        (f) => f.label === "confirmed" && f.category === "deliverable" && f.value === "Website"
      )
    ).toBe(true);
    expect(
      res.findings.filter(
        (f) =>
          f.label === "confirmed" &&
          (f.category === "scope" ||
            f.category === "deadline" ||
            f.category === "budget" ||
            f.category === "exclusion")
      )
    ).toHaveLength(0);

    const brief = buildBrief(res.findings);
    expect(brief.find((b) => b.key === "deliverable")?.value).toBe("Website");
    expect(brief.find((b) => b.key === "scope")?.value).toBe("To be confirmed");
    expect(brief.find((b) => b.key === "deadline")?.value).toBe("To be confirmed");
    expect(brief.find((b) => b.key === "budget")?.value).toBe("To be confirmed");

    // Compound AI feature "store and members area" unpacks so bare "store" stays unclear
    // and "members area" stays confirmed
    expect(
      res.findings.some(
        (f) =>
          isPresentFinding(f) &&
          f.label === "unclear" &&
          f.category === "deliverable" &&
          f.quote === "store"
      )
    ).toBe(true);
    expect(
      res.findings.some(
        (f) =>
          isPresentFinding(f) &&
          f.label === "confirmed" &&
          f.category === "feature" &&
          f.quote === "members area"
      )
    ).toBe(true);
  });

  it("dedupes cross-category include/exclude conflicts, 3-way partial overlaps, and conflicted tensions", () => {
    const text =
      "We need a one-page website for our store and members area. Make it 5 pages with a contact form and no login. Actually make it 12 pages, users must log in, and add a blog.";

    const raw: RawAiResponse = {
      findings: [
        {
          label: "confirmed",
          category: "feature",
          quote: "contact form",
          value: "Contact form",
          note: "Contact form",
        },
        {
          label: "confirmed",
          category: "scope",
          quote: "12 pages",
          value: "12 pages",
          note: "12 pages",
        },
      ],
      conflicts: [
        // Cross-category exclusion vs deterministic feature
        {
          label: "conflict",
          category: "exclusion",
          quoteA: "no login",
          quoteB: "users must log in",
          reason: "Login contradiction",
        },
        // Partial 3-way overlap with deterministic ("one-page", "5 pages")
        {
          label: "conflict",
          category: "scope",
          quoteA: "5 pages",
          quoteB: "12 pages",
          reason: "Page count changed again",
          isCorrection: true,
        },
        // Tension check overlapping conflicted "one-page" must be suppressed
        {
          label: "check",
          category: "scope",
          quoteA: "one-page",
          quoteB: "members area",
          reason: "Single page may not fit members area",
        },
      ],
    };

    const res = buildAnalyzeResultFromAi(text, raw);
    const scopeConflicts = res.findings.filter(
      (f) => f.label === "unclear" && "quotes" in f && f.category === "scope"
    );
    expect(scopeConflicts).toHaveLength(1);

    const tensionChecks = res.findings.filter((f) => f.label === "check");
    expect(tensionChecks).toHaveLength(0);

    const loginConflicts = res.findings.filter(
      (f) =>
        isContradictionFinding(f) &&
        f.quotes.some((q) => /log\s?in/i.test(q.text))
    );
    expect(loginConflicts).toHaveLength(1);

    // "12 pages" must remain unclear, never confirmed
    expect(
      res.findings.some(
        (f) => f.label === "confirmed" && f.category === "scope"
      )
    ).toBe(false);
  });

  it("isolates invalid AI conflicts so they never erase real findings or restore unrelated Confirmed budgets", () => {
    const text =
      "We need a one-page website for our store and members area. Make it 5 pages with a contact form and no login. Actually make it 12 pages, users must log in, and add a blog. Deadline is 2027-01-20, wait we need to launch by 2027-03-10. Budget ₹40,000, later they said ₹75,000 total.";

    const raw: RawAiResponse = {
      findings: [
        {
          label: "confirmed",
          category: "deliverable",
          quote: "website",
          value: "Website",
          note: "Core deliverable",
        },
        {
          label: "confirmed",
          category: "feature",
          quote: "members area",
          value: "Members area",
          note: "Requested feature",
        },
        {
          label: "confirmed",
          category: "feature",
          quote: "contact form",
          value: "Contact form",
          note: "Requested feature",
        },
        {
          label: "confirmed",
          category: "feature",
          quote: "blog",
          value: "Blog",
          note: "Requested feature after correction",
        },
        {
          label: "confirmed",
          category: "budget",
          quote: "₹40,000",
          value: "₹40,000",
          budgetRole: "Initial",
          note: "Explicit budget stated",
        },
        {
          label: "confirmed",
          category: "budget",
          quote: "₹75,000",
          value: "₹75,000",
          budgetRole: "Total",
          note: "Explicit budget stated",
        },
      ],
      conflicts: [
        {
          label: "conflict",
          category: "feature",
          quoteA: "no login",
          quoteB: "users must log in",
          reason: "Conflicting login requirements",
          isCorrection: true,
        },
        // Invalid because "no login" is already claimed by conflict #1
        {
          label: "conflict",
          category: "feature",
          quoteA: "members area",
          quoteB: "no login",
          reason: "Members area needs login",
        },
        {
          label: "conflict",
          category: "scope",
          quoteA: "12 pages",
          quoteB: "no login",
          reason: "Invalid pair",
        },
      ],
    };

    const res = buildAnalyzeResultFromAi(text, raw);

    // Invalid AI conflicts are recorded in guard.dropped
    expect(res.guard.dropped.length).toBeGreaterThanOrEqual(2);

    // Zero budget, deadline, scope, or exclusion findings may leak as Confirmed
    expect(
      res.findings.filter(
        (f) =>
          f.label === "confirmed" &&
          (f.category === "budget" ||
            f.category === "deadline" ||
            f.category === "scope" ||
            f.category === "exclusion")
      )
    ).toHaveLength(0);

    // Valid findings whose spans touched an invalid AI conflict must survive
    expect(
      res.findings.some(
        (f) =>
          isPresentFinding(f) &&
          f.label === "confirmed" &&
          f.category === "feature" &&
          f.quote === "members area"
      )
    ).toBe(true);
    expect(
      res.findings.some(
        (f) =>
          isPresentFinding(f) &&
          f.label === "unclear" &&
          f.category === "scope" &&
          f.quote === "12 pages"
      )
    ).toBe(true);

    // All 4 contradictions remain distinct
    expect(res.findings.filter(isContradictionFinding)).toHaveLength(4);
  });
});
