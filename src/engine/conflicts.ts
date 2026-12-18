import {
  CORRECTION_TRIGGERS_RE,
  SINGLE_PAGE_TENSION_ITEMS,
} from "./lexicons";
import type {
  ConflictFinding,
  Finding,
  NoteId,
  PresentFinding,
  Quote,
} from "./types";

const MONTH_MAP: Record<string, number> = {
  january: 1, jan: 1,
  february: 2, feb: 2,
  march: 3, mar: 3,
  april: 4, apr: 4,
  may: 5,
  june: 6, jun: 6,
  july: 7, jul: 7,
  august: 8, aug: 8,
  september: 9, sept: 9, sep: 9,
  october: 10, oct: 10,
  november: 11, nov: 11,
  december: 12, dec: 12,
};

function toQuote(f: PresentFinding): Quote {
  return {
    span: { start: f.start, end: f.end },
    text: f.quote,
  };
}

function sortPairChronologically(
  a: PresentFinding,
  b: PresentFinding
): [PresentFinding, PresentFinding] {
  return a.start <= b.start ? [a, b] : [b, a];
}

function hasCorrectionTriggerBefore(
  text: string,
  earlierEnd: number,
  laterStart: number
): boolean {
  const windowStart = Math.max(earlierEnd, laterStart - 48);
  if (windowStart >= laterStart) return false;
  return CORRECTION_TRIGGERS_RE.test(text.slice(windowStart, laterStart));
}

function parseScopeCountAndFamily(
  value: string
): { count: number; family: string } | null {
  const m = /^(\d+)\s+(.+)$/i.exec(value.trim());
  if (!m) return null;
  const count = Number(m[1]);
  let family = m[2].toLowerCase().trim();
  if (family.endsWith("s") && family.length > 3) {
    family = family.slice(0, -1);
  }
  return { count, family };
}

function normalizeDateKey(
  value: string
): { month: number; day: number; year?: number } | null {
  const clean = value.trim();

  // "20 January" or "20 January 2027"
  const dm = /^(\d{1,2})\s+([a-z]+)(?:\s+(\d{4}))?$/i.exec(clean);
  if (dm && MONTH_MAP[dm[2].toLowerCase()]) {
    return {
      month: MONTH_MAP[dm[2].toLowerCase()],
      day: Number(dm[1]),
      year: dm[3] ? Number(dm[3]) : undefined,
    };
  }

  // "January 20" or "Jan 20, 2027"
  const md = /^([a-z]+)\s+(\d{1,2})(?:,\s*(\d{4}))?$/i.exec(clean);
  if (md && MONTH_MAP[md[1].toLowerCase()]) {
    return {
      month: MONTH_MAP[md[1].toLowerCase()],
      day: Number(md[2]),
      year: md[3] ? Number(md[3]) : undefined,
    };
  }

  // "2027-01-20"
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
  if (iso) {
    return { year: Number(iso[1]), month: Number(iso[2]), day: Number(iso[3]) };
  }

  // "20/01/2027"
  const slash = /^(\d{1,2})\/(\d{1,2})\/(\d{2,4})$/.exec(clean);
  if (slash) {
    const a = Number(slash[1]);
    const b = Number(slash[2]);
    let yr = Number(slash[3]);
    if (yr < 100) yr += 2000;
    // Match DD/MM/YYYY convention unless second part > 12
    const day = b > 12 ? b : a;
    const month = b > 12 ? a : b;
    return { year: yr, month, day };
  }

  return null;
}

function datesDiffer(a: string, b: string): boolean {
  const ka = normalizeDateKey(a);
  const kb = normalizeDateKey(b);
  if (!ka || !kb) return a.toLowerCase() !== b.toLowerCase();
  if (ka.month !== kb.month || ka.day !== kb.day) return true;
  if (ka.year !== undefined && kb.year !== undefined && ka.year !== kb.year) {
    return true;
  }
  return false;
}

function parseBudgetAmountAndCurrency(
  value: string
): { amount: number; currency: string } | null {
  const clean = value.toLowerCase().replace(/,/g, "").trim();
  const numMatch = /(\d+(?:\.\d+)?)(k)?/.exec(clean);
  if (!numMatch) return null;

  let amount = Number(numMatch[1]);
  if (numMatch[2] === "k") amount *= 1000;

  let currency = "";
  if (/(?:₹|rs\.?|inr|rupees)/.test(clean)) currency = "inr";
  else if (/(?:\$|usd|dollars)/.test(clean)) currency = "usd";
  else if (/(?:€|eur|euros)/.test(clean)) currency = "eur";
  else if (/(?:£|gbp|pounds)/.test(clean)) currency = "gbp";

  return { amount, currency };
}

function budgetsDiffer(a: string, b: string): boolean {
  const pa = parseBudgetAmountAndCurrency(a);
  const pb = parseBudgetAmountAndCurrency(b);
  if (!pa || !pb) return a.toLowerCase() !== b.toLowerCase();
  if (pa.amount !== pb.amount) return true;
  if (pa.currency && pb.currency && pa.currency !== pb.currency) return true;
  return false;
}

function normalizeItemKey(raw: string): string {
  const lower = raw
    .toLowerCase()
    .replace(
      /^(?:(?:don't|do\s+not)\s+(?:need|want)|leave\s+out|without|exclude|skip|forget|no|not|add|include|want|need)\s+/i,
      ""
    )
    .replace(/^(?:a|an|the)\s+/i, "")
    .trim();
  if (/(?:e-?commerce|online\s+(?:store|shop)|^shop$|^store$)/.test(lower)) {
    return "ecommerce";
  }
  if (/^(?:login|log in|sign[\s-]?in|sign[\s-]?up|register|registration)$/.test(lower)) {
    return "login";
  }
  if (/^(?:members?\s+area|membership)$/.test(lower)) {
    return "members area";
  }
  if (/^(?:appointment\s+booking|booking)$/.test(lower)) {
    return "booking";
  }
  if (/^(?:payment\s+(?:gateway|integration)|payment)$/.test(lower)) {
    return "payment";
  }
  if (/^(?:shopping\s+cart|cart)$/.test(lower)) {
    return "cart";
  }
  if (/^(?:admin\s+panel|admin\s+dashboard)$/.test(lower)) {
    return "admin panel";
  }
  if (/^(?:mobile\s+app|web\s+app|app)$/.test(lower)) {
    return "app";
  }
  return lower;
}

export type DetectConflictsResult = {
  findings: Finding[];
  conflictSources: Map<string, [PresentFinding, PresentFinding]>;
};

/**
 * Compares Confirmed findings for explicit contradictions (C1, C2) and single-page
 * feature tensions (C3 "Check this"). Runs before guard() so both quotes are verified.
 */
export function detectConflicts(
  findings: Finding[],
  text: string
): DetectConflictsResult {
  const presentConfirmed = findings.filter(
    (f): f is PresentFinding =>
      f.label === "confirmed" &&
      f.start >= 0 &&
      f.end > f.start &&
      f.end <= text.length
  );

  const consumedIds = new Set<string>();
  const downgradedExtraIds = new Set<string>();
  const conflicts: ConflictFinding[] = [];
  const conflictSources = new Map<string, [PresentFinding, PresentFinding]>();
  let conflictIdx = 1;
  let checkIdx = 1;

  const formatCountWord = (n: number): string => (n === 2 ? "two" : String(n));

  const formatExtraValuesSuffix = (
    pair: [PresentFinding, PresentFinding],
    distinctItems: PresentFinding[]
  ): string => {
    const shownIds = new Set([pair[0].id, pair[1].id]);
    const extras = distinctItems
      .filter((item) => !shownIds.has(item.id))
      .map((item) => `"${item.quote}"`);
    return extras.length > 0 ? ` (also ${extras.join(", ")})` : "";
  };

  const SCHEDULE_BUDGET_ROLES = new Set([
    "deposit",
    "advance",
    "upfront",
    "milestone",
    "balance",
    "first payment",
    "monthly",
    "retainer",
    "rate",
  ]);

  const registerConflict = (
    a: PresentFinding,
    b: PresentFinding,
    category: ConflictFinding["category"],
    reason: string,
    conflictKind: "value" | "include_exclude",
    extraEntries?: PresentFinding[]
  ) => {
    const [earlier, later] = sortPairChronologically(a, b);
    const id = `c-${conflictIdx++}`;
    const noteIds: NoteId[] = [];
    if (conflictKind === "value") {
      const hasTrigger =
        hasCorrectionTriggerBefore(text, earlier.end, later.start) ||
        (extraEntries ?? []).some(
          (ex) =>
            ex.start > earlier.end &&
            hasCorrectionTriggerBefore(text, earlier.end, ex.start)
        );
      if (hasTrigger) {
        noteIds.push("laterMayBeCorrection");
      }
    }

    const conflict: ConflictFinding = {
      id,
      label: "unclear",
      category,
      quotes: [toQuote(earlier), toQuote(later)],
      reason,
      sourceIds: [earlier.id, later.id],
      conflictKind,
    };
    if (noteIds.length > 0) {
      conflict.noteIds = noteIds;
    }

    consumedIds.add(earlier.id);
    consumedIds.add(later.id);
    conflicts.push(conflict);
    conflictSources.set(id, [earlier, later]);
  };

  // C1a: Scope conflicts (same unit family, different numeric count)
  const scopeByFamily = new Map<
    string,
    { finding: PresentFinding; count: number }[]
  >();
  for (const f of presentConfirmed) {
    if (f.category !== "scope" || !f.value) continue;
    const parsed = parseScopeCountAndFamily(f.value);
    if (!parsed) continue;
    const list = scopeByFamily.get(parsed.family) ?? [];
    list.push({ finding: f, count: parsed.count });
    scopeByFamily.set(parsed.family, list);
  }
  for (const [family, entries] of scopeByFamily) {
    if (entries.length < 2) continue;
    const first = entries[0];
    const differing = entries.find(
      (e) => e.count !== first.count && !consumedIds.has(e.finding.id)
    );
    if (differing && !consumedIds.has(first.finding.id)) {
      const distinctEntries: { finding: PresentFinding; count: number }[] = [];
      for (const e of entries) {
        if (!distinctEntries.some((u) => u.count === e.count)) {
          distinctEntries.push(e);
        }
      }
      const extraSuffix = formatExtraValuesSuffix(
        [first.finding, differing.finding],
        distinctEntries.map((e) => e.finding)
      );
      registerConflict(
        first.finding,
        differing.finding,
        "scope",
        `The client gave ${formatCountWord(distinctEntries.length)} different ${family} counts${extraSuffix}.`,
        "value",
        entries.map((e) => e.finding)
      );
      for (const extra of entries) {
        if (!consumedIds.has(extra.finding.id)) {
          downgradedExtraIds.add(extra.finding.id);
        }
      }
    }
  }

  // C1b: Deadline conflicts (two differing Confirmed absolute dates)
  const confirmedDeadlines = presentConfirmed.filter(
    (f) => f.category === "deadline" && f.value
  );
  if (confirmedDeadlines.length >= 2) {
    const first = confirmedDeadlines[0];
    const differing = confirmedDeadlines.find(
      (d) =>
        d.id !== first.id &&
        datesDiffer(first.value!, d.value!) &&
        !consumedIds.has(d.id)
    );
    if (differing && !consumedIds.has(first.id)) {
      const distinctDeadlines: PresentFinding[] = [];
      for (const d of confirmedDeadlines) {
        if (!distinctDeadlines.some((u) => !datesDiffer(u.value!, d.value!))) {
          distinctDeadlines.push(d);
        }
      }
      const extraSuffix = formatExtraValuesSuffix(
        [first, differing],
        distinctDeadlines
      );
      registerConflict(
        first,
        differing,
        "deadline",
        `The client gave ${formatCountWord(distinctDeadlines.length)} different deadline dates${extraSuffix}.`,
        "value",
        confirmedDeadlines
      );
      for (const extra of confirmedDeadlines) {
        if (!consumedIds.has(extra.id)) {
          downgradedExtraIds.add(extra.id);
        }
      }
    }
  }

  // C1c: Budget conflicts (two differing Confirmed total budgets without distinct payment-schedule role words)
  const confirmedTotalBudgets = presentConfirmed.filter(
    (f) =>
      f.category === "budget" &&
      f.value &&
      (!f.budgetRole || !SCHEDULE_BUDGET_ROLES.has(f.budgetRole.toLowerCase().trim()))
  );
  if (confirmedTotalBudgets.length >= 2) {
    const first = confirmedTotalBudgets[0];
    const differing = confirmedTotalBudgets.find(
      (b) =>
        b.id !== first.id &&
        budgetsDiffer(first.value!, b.value!) &&
        !consumedIds.has(b.id)
    );
    if (differing && !consumedIds.has(first.id)) {
      const distinctBudgets: PresentFinding[] = [];
      for (const b of confirmedTotalBudgets) {
        if (!distinctBudgets.some((u) => !budgetsDiffer(u.value!, b.value!))) {
          distinctBudgets.push(b);
        }
      }
      const extraSuffix = formatExtraValuesSuffix(
        [first, differing],
        distinctBudgets
      );
      registerConflict(
        first,
        differing,
        "budget",
        `The client gave ${formatCountWord(distinctBudgets.length)} different budget amounts${extraSuffix}.`,
        "value",
        confirmedTotalBudgets
      );
      for (const extra of confirmedTotalBudgets) {
        if (!consumedIds.has(extra.id)) {
          downgradedExtraIds.add(extra.id);
        }
      }
    }
  }

  // C1d: Revisions conflicts (competing Confirmed revision counts or unlimited vs bounded)
  const confirmedRevisions = presentConfirmed.filter(
    (f) => f.category === "revisions" && f.value
  );
  const parseRevisionValue = (val: string): number | "unlimited" | null => {
    const lower = val.toLowerCase();
    if (/\bunlimited\b/.test(lower)) return "unlimited";
    const num = /(\d+)/.exec(lower);
    return num ? Number(num[1]) : null;
  };
  if (confirmedRevisions.length >= 2) {
    const parsedRevs = confirmedRevisions
      .map((f) => ({ finding: f, rev: parseRevisionValue(f.value!) }))
      .filter((x): x is { finding: PresentFinding; rev: number | "unlimited" } => x.rev !== null);
    if (parsedRevs.length >= 2) {
      const first = parsedRevs[0];
      const differing = parsedRevs.find(
        (r) => r.rev !== first.rev && !consumedIds.has(r.finding.id)
      );
      if (differing && !consumedIds.has(first.finding.id)) {
        const distinctRevs: { finding: PresentFinding; rev: number | "unlimited" }[] = [];
        for (const r of parsedRevs) {
          if (!distinctRevs.some((u) => u.rev === r.rev)) {
            distinctRevs.push(r);
          }
        }
        const extraSuffix = formatExtraValuesSuffix(
          [first.finding, differing.finding],
          distinctRevs.map((r) => r.finding)
        );
        registerConflict(
          first.finding,
          differing.finding,
          "revisions",
          `The client gave ${formatCountWord(distinctRevs.length)} different revision limits${extraSuffix}.`,
          "value",
          parsedRevs.map((r) => r.finding)
        );
        for (const extra of parsedRevs) {
          if (!consumedIds.has(extra.finding.id)) {
            downgradedExtraIds.add(extra.finding.id);
          }
        }
      }
    }
  }

  // C2: Include vs. exclude (Confirmed feature/deliverable matching a Confirmed exclusion)
  const positives = presentConfirmed.filter(
    (f) =>
      (f.category === "feature" || f.category === "deliverable") &&
      !consumedIds.has(f.id)
  );
  const exclusions = presentConfirmed.filter(
    (f) => f.category === "exclusion" && !consumedIds.has(f.id)
  );
  for (const pos of positives) {
    if (consumedIds.has(pos.id)) continue;
    const posKey = normalizeItemKey(pos.value ?? pos.quote);
    const matchingExcl = exclusions.find(
      (ex) =>
        !consumedIds.has(ex.id) &&
        normalizeItemKey(ex.value ?? ex.quote) === posKey
    );
    if (matchingExcl) {
      registerConflict(
        pos,
        matchingExcl,
        pos.category,
        "The client requested and also excluded the same item.",
        "include_exclude"
      );
      // Consume synonymous positive/exclusion occurrences for the same item key (e.g. "login" + "sign in")
      for (const extraPos of positives) {
        if (normalizeItemKey(extraPos.value ?? extraPos.quote) === posKey) {
          consumedIds.add(extraPos.id);
        }
      }
      for (const extraEx of exclusions) {
        if (normalizeItemKey(extraEx.value ?? extraEx.quote) === posKey) {
          consumedIds.add(extraEx.id);
        }
      }
    }
  }

  // C3: Possible tension ("Check this") — one-page claim alongside shop, members area, or blog
  const onePageFinding = presentConfirmed.find((f) => {
    if (consumedIds.has(f.id) || f.category !== "scope" || !f.value) return false;
    const parsed = parseScopeCountAndFamily(f.value);
    return parsed?.family === "page" && parsed.count === 1;
  });

  if (onePageFinding) {
    const tensionItems = presentConfirmed.filter((f) => {
      if (consumedIds.has(f.id)) return false;
      if (f.category !== "feature" && f.category !== "deliverable") return false;
      return SINGLE_PAGE_TENSION_ITEMS.has((f.value ?? f.quote).toLowerCase());
    });

    if (tensionItems.length > 0) {
      const [earlier, later] = sortPairChronologically(
        onePageFinding,
        tensionItems[0]
      );
      conflicts.push({
        id: `chk-${checkIdx++}`,
        label: "check",
        category: "scope",
        quotes: [toQuote(earlier), toQuote(later)],
        reason: "A single page may not fit these. Confirm with the client.",
        noteIds: ["singlePageMayNotFit"],
        sourceIds: [earlier.id, later.id],
        conflictKind: "tension",
      });
    }
  }

  const remaining = findings
    .filter((f) => !consumedIds.has(f.id))
    .map((f) =>
      downgradedExtraIds.has(f.id) && f.label === "confirmed"
        ? {
            ...f,
            label: "unclear" as const,
            value: undefined,
            note: "Additional conflicting figure stated; confirm with client",
          }
        : f
    );
  return {
    findings: [...conflicts, ...remaining],
    conflictSources,
  };
}

/**
 * Unified backend entry combining classification ("unclear") and contradiction detection
 * ("detectConflicts") under the single "unclear" label while keeping both internal detectors.
 */
export function resolveUnclearAndConflicts(
  findings: Finding[],
  text: string
): DetectConflictsResult {
  return detectConflicts(findings, text);
}
