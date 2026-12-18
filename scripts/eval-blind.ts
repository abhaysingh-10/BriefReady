import fs from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { analyzeWithGroqServer, DEFAULT_GROQ_MODEL, UpstreamGroqError } from "../api/analyze";
import {
  analyze,
  buildAnalyzeResultFromAi,
  buildBrief,
  buildProjectSummary,
  buildQuestions,
  isConflictOrCheckFinding,
  isContradictionFinding,
  isPresentFinding,
  verifySummaryTraceability,
  type AnalyzeResult,
  type Category,
  type Label,
} from "../src/engine/index";

type BlindExpectation = {
  category: Category;
  label: Label;
  isContradiction?: boolean;
  hint?: string;
};

type BlindMessage = {
  id: string;
  channel: string;
  text: string;
  auditExpectations: BlindExpectation[];
  forbiddenConfirmed: Category[];
};

// 15 realistic unseen client messages across diverse intake styles & edge phrasings.
// Written upfront BEFORE running the engine; zero rule/lexicon tuning is applied afterward.
const BLIND_MESSAGES: BlindMessage[] = [
  {
    id: "blind-01-framer-saas",
    channel: "Slack DM",
    text: "Hey! Need a SaaS marketing site built in Framer, ~6 sections on home + pricing page. Hosting on Framer too. Launch before June 15, budget capped at $1,800.",
    auditExpectations: [
      { category: "deliverable", label: "confirmed", hint: "SaaS marketing site" },
      { category: "technology", label: "confirmed", hint: "Framer" },
      { category: "deadline", label: "confirmed", hint: "June 15" },
      { category: "budget", label: "unclear", hint: "capped at $1,800 or $1,800" },
    ],
    forbiddenConfirmed: [],
  },
  {
    id: "blind-02-baker-whatsapp",
    channel: "WhatsApp voice-to-text",
    text: "hi dear want 1 small cake order website with menu pics gallery price list whatsapp link no card payment only cash on delivery budget 12k max need before diwali",
    auditExpectations: [
      { category: "deliverable", label: "confirmed", hint: "website" },
      { category: "feature", label: "confirmed", hint: "gallery" },
      { category: "exclusion", label: "confirmed", hint: "no card payment" },
      { category: "deadline", label: "unclear", hint: "before diwali" },
    ],
    forbiddenConfirmed: ["deadline", "scope"],
  },
  {
    id: "blind-03-upwork-redesign",
    channel: "Upwork brief",
    text: "Looking to overhaul our clunky B2B portal UI (8 key screens) so it feels crisp and Apple-esque. Figma wireframes are ready on our end. Two rounds of tweaks included. Quote your rate per hour.",
    auditExpectations: [
      { category: "scope", label: "confirmed", hint: "8 key screens / 8 screens" },
      { category: "design", label: "unclear", hint: "crisp / Apple-esque" },
      { category: "revisions", label: "confirmed", hint: "Two rounds of tweaks" },
    ],
    forbiddenConfirmed: ["design", "budget", "deadline"],
  },
  {
    id: "blind-04-contractor-retainer",
    channel: "Email",
    text: "Hi team,\nFollowing up from yesterday's call — we'll start with a ₹15,000/month retainer for ongoing WordPress updates and HostGator backups. No new pages this quarter. Regards, Rohan (+91 98201 44556).",
    auditExpectations: [
      { category: "budget", label: "confirmed", hint: "15,000/month retainer" },
      { category: "technology", label: "confirmed", hint: "WordPress" },
      { category: "hosting", label: "confirmed", hint: "HostGator" },
    ],
    forbiddenConfirmed: ["deadline"],
  },
  {
    id: "blind-05-contradictory-launch",
    channel: "Email thread",
    text: "Please ship the 4-page clinic site by 10 April 2027. Update from director: hold on 10 April, new hard go-live is 25 April 2027 and add 3 more service pages (7 pages total).",
    auditExpectations: [
      { category: "deadline", label: "unclear", isContradiction: true, hint: "10 April vs 25 April" },
      { category: "scope", label: "unclear", isContradiction: true, hint: "4-page vs 7 pages" },
    ],
    forbiddenConfirmed: ["deadline", "scope"],
  },
  {
    id: "blind-06-hinglish-founder",
    channel: "WhatsApp",
    text: "Bhai ek landing page chahiye fintech startup ke liye, React me ya Webflow me dekho jo fast ho. Stripe ya Razorpay subscription lagana hai, budget 25-30k ke aas paas, 2 weeks me live chahiye.",
    auditExpectations: [
      { category: "deliverable", label: "confirmed", hint: "landing page" },
      { category: "budget", label: "unclear", hint: "25-30k" },
      { category: "deadline", label: "unclear", hint: "2 weeks" },
    ],
    forbiddenConfirmed: ["budget", "deadline", "technology"],
  },
  {
    id: "blind-07-non-web-deck",
    channel: "Fiverr inquiry",
    text: "Need a 15-slide investor pitch deck in PowerPoint + one printable flyer before Monday's demo day. I will share all copy and metrics tonight. Pay $350 total.",
    auditExpectations: [
      { category: "deadline", label: "unclear", hint: "before Monday" },
      { category: "content", label: "confirmed", hint: "I will share all copy" },
      { category: "budget", label: "confirmed", hint: "$350" },
    ],
    forbiddenConfirmed: ["deadline"],
  },
  {
    id: "blind-08-implicit-paraphrase",
    channel: "Intake form",
    text: "Patients need to pick a doctor, pick a time slot, and pay a ₹500 consultation fee beforehand. Keep it bilingual (English + Marathi). Domain already purchased on Namecheap.",
    auditExpectations: [
      { category: "feature", label: "confirmed", hint: "time slot / booking" },
      { category: "feature", label: "confirmed", hint: "bilingual / multi-language" },
      { category: "hosting", label: "confirmed", hint: "Namecheap" },
    ],
    forbiddenConfirmed: ["deadline"],
  },
  {
    id: "blind-09-uncertain-mvp",
    channel: "WhatsApp",
    text: "Thinking of building an MVP marketplace app maybe in Flutter or React Native, not 100% sure yet. Might need vendor dashboard + ratings if budget allows around 80k-1L.",
    auditExpectations: [
      { category: "technology", label: "unclear", hint: "Flutter / React Native" },
      { category: "budget", label: "unclear", hint: "80k-1L" },
    ],
    forbiddenConfirmed: ["technology", "budget", "feature", "scope", "deadline"],
  },
  {
    id: "blind-10-strict-sla",
    channel: "Formal RFP",
    text: "Deliverable: static brochure website (5 pages) deployed to Cloudflare Pages with contact form and no newsletter or user accounts. Must score >=95 on Google PageSpeed Insights. Fixed fee €2,400 due 2027-07-01.",
    auditExpectations: [
      { category: "scope", label: "confirmed", hint: "5 pages" },
      { category: "hosting", label: "confirmed", hint: "Cloudflare" },
      { category: "feature", label: "confirmed", hint: "contact form" },
      { category: "exclusion", label: "confirmed", hint: "no newsletter" },
      { category: "budget", label: "confirmed", hint: "€2,400" },
      { category: "deadline", label: "confirmed", hint: "2027-07-01" },
    ],
    forbiddenConfirmed: [],
  },
  {
    id: "blind-11-ambiguous-ref-and-seo",
    channel: "Email",
    text: "Loved the website you built for Studio K! Can you build something on those lines for our architecture studio? Don't bother with SEO or blog. We'll shoot fresh project photos next Friday.",
    auditExpectations: [
      { category: "design", label: "unclear", hint: "on those lines / Studio K" },
      { category: "exclusion", label: "confirmed", hint: "blog" },
      { category: "content", label: "confirmed", hint: "client photos" },
    ],
    forbiddenConfirmed: ["design", "deadline", "budget"],
  },
  {
    id: "blind-12-one-pager-tension",
    channel: "Slack",
    text: "Just a clean one-page portfolio for our fitness brand, plus sell merch with a cart and let members log in to download workout PDFs.",
    auditExpectations: [
      { category: "scope", label: "check", hint: "one-page + shop/members tension" },
      { category: "feature", label: "confirmed", hint: "cart" },
      { category: "feature", label: "confirmed", hint: "members log in" },
    ],
    forbiddenConfirmed: ["design", "budget", "deadline"],
  },
  {
    id: "blind-13-mixed-billing-numbers",
    channel: "Email",
    text: "Need 3 product explainer videos and 6 Instagram reels before 30 Nov 2027. Total budget ₹90,000 (30% upfront, 70% on final sign-off after 2 revision rounds). GST invoice needed.",
    auditExpectations: [
      { category: "scope", label: "confirmed", hint: "3 videos" },
      { category: "deadline", label: "confirmed", hint: "30 Nov 2027" },
      { category: "budget", label: "confirmed", hint: "₹90,000" },
      { category: "revisions", label: "confirmed", hint: "2 revision rounds" },
    ],
    forbiddenConfirmed: [],
  },
  {
    id: "blind-14-vague-kickoff",
    channel: "WhatsApp",
    text: "hey need a modern shopify store asap, simple look, few apps, reasonable price, let me know when you can hop on a quick call to discuss!",
    auditExpectations: [
      { category: "deliverable", label: "confirmed", hint: "shopify store" },
      { category: "technology", label: "confirmed", hint: "shopify" },
      { category: "design", label: "unclear", hint: "modern / simple" },
      { category: "deadline", label: "unclear", hint: "asap" },
      { category: "budget", label: "unclear", hint: "reasonable" },
    ],
    forbiddenConfirmed: ["design", "deadline", "budget", "feature"],
  },
  {
    id: "blind-15-postfix-exclusions-split",
    channel: "Slack",
    text: "Build our dashboard in Next.js hosted on AWS. Analytics charts and dark mode required. Live chat is out of scope, skip the blog, leave out gallery. Deadline 1st of August.",
    auditExpectations: [
      { category: "deliverable", label: "confirmed", hint: "dashboard" },
      { category: "technology", label: "confirmed", hint: "Next.js" },
      { category: "hosting", label: "confirmed", hint: "AWS" },
      { category: "feature", label: "confirmed", hint: "dark mode" },
      { category: "exclusion", label: "confirmed", hint: "chat / blog / gallery" },
      { category: "deadline", label: "confirmed", hint: "1st of August" },
    ],
    forbiddenConfirmed: [],
  },
];

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function auditResult(msg: BlindMessage, res: AnalyzeResult) {
  const present = res.findings.filter(isPresentFinding);
  let totalQuotes = 0;
  let validQuotes = 0;
  let overlapViolations = 0;

  for (const f of present) {
    totalQuotes++;
    if (f.start >= 0 && f.end <= msg.text.length && msg.text.slice(f.start, f.end) === f.quote) {
      validQuotes++;
    }
    if (f.quotes) {
      for (const q of f.quotes) {
        totalQuotes++;
        if (msg.text.slice(q.span.start, q.span.end) === q.text) validQuotes++;
      }
    }
  }
  for (const f of res.findings) {
    if (isConflictOrCheckFinding(f)) {
      for (const q of f.quotes) {
        totalQuotes++;
        if (msg.text.slice(q.span.start, q.span.end) === q.text) validQuotes++;
      }
    }
  }
  for (let a = 0; a < present.length; a++) {
    for (let b = a + 1; b < present.length; b++) {
      if (present[a].start < present[b].end && present[b].start < present[a].end) {
        overlapViolations++;
      }
    }
  }

  const brief = buildBrief(res.findings);
  let briefSafe = 0;
  for (const field of brief) {
    const hasConflict = res.findings.some((f) => isContradictionFinding(f) && f.category === field.key);
    const hasConfirmed =
      !hasConflict && res.findings.some((f) => f.label === "confirmed" && f.category === field.key);
    if (
      (hasConfirmed && field.isConfirmed && field.value !== "To be confirmed") ||
      (!hasConfirmed && !field.isConfirmed && field.value === "To be confirmed")
    ) {
      briefSafe++;
    }
  }
  const summary = res.summary ?? buildProjectSummary(res.findings);
  const summaryOk = verifySummaryTraceability(res.findings, summary);

  const missed: string[] = [];
  let passed = 0;
  for (const exp of msg.auditExpectations) {
    const hit = res.findings.some(
      (f) =>
        f.category === exp.category &&
        f.label === exp.label &&
        (!exp.isContradiction || isContradictionFinding(f))
    );
    if (hit) passed++;
    else missed.push(`${exp.isContradiction ? "conflict" : exp.label}:${exp.category} (${exp.hint ?? ""})`);
  }

  const leaked: Category[] = [];
  for (const cat of msg.forbiddenConfirmed) {
    if (res.findings.some((f) => f.label === "confirmed" && f.category === cat)) {
      leaked.push(cat);
    }
  }

  return {
    totalQuotes,
    validQuotes,
    overlapViolations,
    briefSafe,
    briefTotal: brief.length,
    summaryOk,
    expPassed: passed,
    expTotal: msg.auditExpectations.length,
    missed,
    leaked,
    unmatchedClauses: res.unmatchedClauses ?? [],
    findings: res.findings
      .filter((f) => f.label !== "missing")
      .map((f) =>
        isPresentFinding(f)
          ? { category: f.category, label: f.label, quote: f.quote, value: f.value }
          : {
              category: f.category,
              label: f.label,
              quotes: [f.quotes[0].text, f.quotes[1].text],
              reason: f.reason,
            }
      ),
    questionCount: buildQuestions(res.findings, res.unmatchedClauses).length,
  };
}

async function main(): Promise<void> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  const requestedModel = process.env.GROQ_MODEL?.trim() || DEFAULT_GROQ_MODEL;

  const perMessage: unknown[] = [];
  const totals = {
    det: {
      expPassed: 0,
      expTotal: 0,
      leaked: 0,
      forbiddenChecks: 0,
      validQuotes: 0,
      totalQuotes: 0,
      overlaps: 0,
      briefSafe: 0,
      briefTotal: 0,
      summaryOk: 0,
      unmatchedTotal: 0,
    },
    ai: {
      liveOk: 0,
      fallbacks: 0,
      expPassed: 0,
      expTotal: 0,
      leaked: 0,
      forbiddenChecks: 0,
      validQuotes: 0,
      totalQuotes: 0,
      overlaps: 0,
      briefSafe: 0,
      briefTotal: 0,
      summaryOk: 0,
      guardDropped: 0,
      disagreements: 0,
    },
  };

  for (let i = 0; i < BLIND_MESSAGES.length; i++) {
    const msg = BLIND_MESSAGES[i];
    const detRes = analyze(msg.text);
    const detAudit = auditResult(msg, detRes);
    totals.det.expPassed += detAudit.expPassed;
    totals.det.expTotal += detAudit.expTotal;
    totals.det.leaked += detAudit.leaked.length;
    totals.det.forbiddenChecks += msg.forbiddenConfirmed.length;
    totals.det.validQuotes += detAudit.validQuotes;
    totals.det.totalQuotes += detAudit.totalQuotes;
    totals.det.overlaps += detAudit.overlapViolations;
    totals.det.briefSafe += detAudit.briefSafe;
    totals.det.briefTotal += detAudit.briefTotal;
    totals.det.summaryOk += detAudit.summaryOk ? 1 : 0;
    totals.det.unmatchedTotal += detAudit.unmatchedClauses.length;

    let aiAudit: ReturnType<typeof auditResult> | null = null;
    let aiMode: "ai" | "deterministic_fallback" | "skipped_no_key" = "skipped_no_key";
    let aiError: string | null = null;
    let aiLatencyMs = 0;
    let guardDroppedCount = 0;
    let disagreements = 0;

    if (apiKey) {
      if (i > 0) await sleep(1100);
      const t0 = performance.now();
      try {
        const rawAi = await analyzeWithGroqServer(msg.text, apiKey, requestedModel, {
          timeoutMs: 15_000,
        });
        const merged = buildAnalyzeResultFromAi(msg.text, rawAi);
        aiMode = "ai";
        totals.ai.liveOk++;
        guardDroppedCount = merged.guard.dropped.length;
        disagreements = merged.meta?.engineDisagreements ?? 0;
        totals.ai.guardDropped += guardDroppedCount;
        totals.ai.disagreements += disagreements;
        aiAudit = auditResult(msg, merged);
      } catch (err) {
        aiMode = "deterministic_fallback";
        totals.ai.fallbacks++;
        aiError =
          err instanceof UpstreamGroqError
            ? `${err.code} (${err.status})`
            : err instanceof Error
              ? err.name
              : "UNKNOWN_ERROR";
        aiAudit = detAudit;
      }
      aiLatencyMs = Number((performance.now() - t0).toFixed(1));
      totals.ai.expPassed += aiAudit.expPassed;
      totals.ai.expTotal += aiAudit.expTotal;
      totals.ai.leaked += aiAudit.leaked.length;
      totals.ai.forbiddenChecks += msg.forbiddenConfirmed.length;
      totals.ai.validQuotes += aiAudit.validQuotes;
      totals.ai.totalQuotes += aiAudit.totalQuotes;
      totals.ai.overlaps += aiAudit.overlapViolations;
      totals.ai.briefSafe += aiAudit.briefSafe;
      totals.ai.briefTotal += aiAudit.briefTotal;
      totals.ai.summaryOk += aiAudit.summaryOk ? 1 : 0;
    }

    perMessage.push({
      id: msg.id,
      channel: msg.channel,
      det: {
        expPassed: `${detAudit.expPassed}/${detAudit.expTotal}`,
        missed: detAudit.missed,
        leaked: detAudit.leaked,
        unmatchedClauses: detAudit.unmatchedClauses,
        findings: detAudit.findings,
      },
      ai: aiAudit
        ? {
            mode: aiMode,
            error: aiError,
            latencyMs: aiLatencyMs,
            expPassed: `${aiAudit.expPassed}/${aiAudit.expTotal}`,
            missed: aiAudit.missed,
            leaked: aiAudit.leaked,
            guardDroppedCount,
            disagreements,
            findings: aiAudit.findings,
          }
        : null,
    });
  }

  fs.mkdirSync(path.resolve("verification"), { recursive: true });
  const outPath = path.resolve("verification/blind-eval.json");
  fs.writeFileSync(
    outPath,
    `${JSON.stringify({ generatedAt: new Date().toISOString(), totals, perMessage }, null, 2)}\n`,
    "utf8"
  );

  console.log("=== BriefReady 15-Message Blind Evaluation (Zero Tuning) ===");
  console.log(
    `Deterministic: exp=${totals.det.expPassed}/${totals.det.expTotal} (${((totals.det.expPassed / totals.det.expTotal) * 100).toFixed(1)}%), falseConfirmed=${totals.det.leaked}/${totals.det.forbiddenChecks}, quotes=${totals.det.validQuotes}/${totals.det.totalQuotes}, overlaps=${totals.det.overlaps}, brief=${totals.det.briefSafe}/${totals.det.briefTotal}, summary=${totals.det.summaryOk}/${BLIND_MESSAGES.length}, unmatched=${totals.det.unmatchedTotal}`
  );
  if (apiKey) {
    console.log(
      `Live AI Hybrid:calls=${totals.ai.liveOk}/${BLIND_MESSAGES.length} (fallback=${totals.ai.fallbacks}), exp=${totals.ai.expPassed}/${totals.ai.expTotal} (${((totals.ai.expPassed / totals.ai.expTotal) * 100).toFixed(1)}%), falseConfirmed=${totals.ai.leaked}/${totals.ai.forbiddenChecks}, quotes=${totals.ai.validQuotes}/${totals.ai.totalQuotes}, overlaps=${totals.ai.overlaps}, brief=${totals.ai.briefSafe}/${totals.ai.briefTotal}, summary=${totals.ai.summaryOk}/${BLIND_MESSAGES.length}, guardDropped=${totals.ai.guardDropped}, disagreements=${totals.ai.disagreements}`
    );
  }
  console.log("\nMisses & Unmatched Clauses:");
  for (const row of perMessage as Array<{
    id: string;
    det: { missed: string[]; leaked: string[]; unmatchedClauses: { quote: string }[] };
    ai: { missed: string[]; leaked: string[] } | null;
  }>) {
    console.log(
      `  ${row.id.padEnd(32)} detMiss=${JSON.stringify(row.det.missed)} detLeak=${JSON.stringify(row.det.leaked)} aiMiss=${JSON.stringify(row.ai?.missed ?? [])} unmatched=${JSON.stringify(row.det.unmatchedClauses.map((u) => u.quote))}`
    );
  }
  console.log(`\nSaved full blind eval to: ${outPath}`);
}

main().catch((err) => {
  console.error("Blind eval failed:", err instanceof Error ? err.message : "UNKNOWN_ERROR");
  process.exit(1);
});
