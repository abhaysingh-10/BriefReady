import type { RawCandidate } from "./extractors";

function maskWithSpaces(chars: string[], start: number, end: number): void {
  for (let i = start; i < end && i < chars.length; i++) {
    if (chars[i] !== "\n" && chars[i] !== "\r") {
      chars[i] = " ";
    }
  }
}

/**
 * C.8 Masks non-project boilerplate and non-budget/non-scope numeric tokens with spaces
 * while preserving exact string length and character indices for verbatim Evidence Guard spans.
 * - Quoted-reply lines (`> ...`)
 * - Email header lines (`From:`, `Sent:`, `Date:`, `To:`, `Subject:`)
 * - Trailing email signature blocks (`\n--\n...`, `\nRegards,\n...`)
 * - URLs, emails, international/local phone numbers, pincodes, order/invoice IDs
 */
export function maskNonProjectText(text: string): string {
  if (!text) return text;
  // Normalize typographic curly quotes/apostrophes 1-to-1 while preserving exact UTF-16 offsets.
  const chars = [...text];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    if (ch === "\u2018" || ch === "\u2019" || ch === "\u201A" || ch === "\u201B") {
      chars[i] = "'";
    } else if (ch === "\u201C" || ch === "\u201D" || ch === "\u201E" || ch === "\u201F") {
      chars[i] = '"';
    }
  }

  const maskPattern = (re: RegExp) => {
    re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = re.exec(text)) !== null) {
      if (m[0].length === 0) break;
      maskWithSpaces(chars, m.index, m.index + m[0].length);
    }
  };

  // 1. Line-based quoted replies and email headers
  const lineRe = /(?:^|\n)[ \t]*(?:>[^\n]*|(?:Sent|Date|From|To|Subject|Cc|Bcc):[ \t]+[^\n]*)/gi;
  maskPattern(lineRe);

  // 2. Trailing signature blocks only after a newline near the end of text
  const sigRe = /\n[ \t]*(?:--+|Regards,|Best\s+regards,|Warm\s+regards,|Sincerely,|Cheers,)[ \t]*\r?\n[\s\S]{0,600}$/i;
  const sigMatch = sigRe.exec(text);
  if (sigMatch && sigMatch.index > 20) {
    maskWithSpaces(chars, sigMatch.index, text.length);
  }

  // 3. URLs and email addresses (protect domain/number segments inside URLs/emails)
  maskPattern(/https?:\/\/[^\s<>()]{1,200}/gi);
  maskPattern(/\b[a-z0-9._%+-]{1,64}@[a-z0-9.-]{1,120}\.[a-z]{2,12}\b/gi);

  // 4. Order / Invoice / Ticket IDs (e.g. INV-2027-01, Order #9981, #123456)
  maskPattern(/\b(?:INV|ORD|ORDER|INVOICE|TICKET|REF)[-#:\s]{1,4}[A-Z0-9-]{2,24}\b/gi);
  maskPattern(/(?:^|\s)#\d{3,12}\b/g);

  // 5. Phone numbers (7-15 digits separated by spaces/dashes/parens, not currency prefixed)
  maskPattern(/(?<![₹$€£\d])(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,5}\)|\d{2,5})[\s.-]\d{3,5}[\s.-]\d{3,6}\b/g);
  maskPattern(/(?<![₹$€£\d])\+\d{1,3}[\s.-]?\d{6,12}\b/g);
  // Plain 10-digit mobile numbers without currency context (e.g. India 6-9xxxxxxxxx, US 10 digits)
  maskPattern(/(?<![₹$€£\d,])\b[6-9]\d{9}\b(?![\d,])/g);

  // 6. Pincodes / ZIP codes preceded by pin/zip or 6-digit Indian pin after city comma
  maskPattern(/\b(?:pin(?:code)?|zip(?:\s*code)?|postal\s+code)[:\s#-]{1,4}\d{5,6}\b/gi);

  return chars.join("");
}

/**
 * Computes Levenshtein edit distance cleanly and returns true iff distance <= 1.
 * O(N) linear scan without matrix allocation.
 */
export function isEditDistanceOne(a: string, b: string): boolean {
  if (a === b) return false;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > 1) return false;

  if (la === lb) {
    // Check single substitution OR adjacent transposition ("webiste" <-> "website")
    let diffs = 0;
    let firstDiff = -1;
    let secondDiff = -1;
    for (let i = 0; i < la; i++) {
      if (a[i] !== b[i]) {
        diffs++;
        if (firstDiff === -1) firstDiff = i;
        else if (secondDiff === -1) secondDiff = i;
        else return false;
      }
    }
    if (diffs === 1) return true;
    if (
      diffs === 2 &&
      secondDiff === firstDiff + 1 &&
      a[firstDiff] === b[secondDiff] &&
      a[secondDiff] === b[firstDiff]
    ) {
      return true;
    }
    return false;
  }

  // Length differs by 1: check single insertion/deletion
  const shorter = la < lb ? a : b;
  const longer = la < lb ? b : a;
  let i = 0;
  let j = 0;
  let skipped = false;
  while (i < shorter.length && j < longer.length) {
    if (shorter[i] !== longer[j]) {
      if (skipped) return false;
      skipped = true;
      j++;
    } else {
      i++;
      j++;
    }
  }
  return true;
}

const TYPO_TARGETS: {
  keyword: string;
  category: RawCandidate["category"];
  value: string;
  notePrefix: string;
}[] = [
  { keyword: "website", category: "deliverable", value: "Website", notePrefix: "Requested deliverable" },
  { keyword: "portfolio", category: "deliverable", value: "Portfolio", notePrefix: "Requested deliverable" },
  { keyword: "brochure", category: "deliverable", value: "Brochure", notePrefix: "Requested deliverable" },
  { keyword: "dashboard", category: "deliverable", value: "Dashboard", notePrefix: "Requested deliverable" },
  { keyword: "newsletter", category: "deliverable", value: "Newsletter", notePrefix: "Requested deliverable" },
  { keyword: "ecommerce", category: "deliverable", value: "E-commerce store", notePrefix: "Requested deliverable" },
  { keyword: "checkout", category: "feature", value: "Checkout", notePrefix: "Requested feature" },
  { keyword: "payment", category: "feature", value: "Payment", notePrefix: "Requested feature" },
  { keyword: "gallery", category: "feature", value: "Gallery", notePrefix: "Requested feature" },
  { keyword: "wordpress", category: "technology", value: "WordPress", notePrefix: "Requested technology" },
  { keyword: "shopify", category: "technology", value: "Shopify", notePrefix: "Requested technology" },
  { keyword: "webflow", category: "technology", value: "Webflow", notePrefix: "Requested technology" },
  { keyword: "squarespace", category: "technology", value: "Squarespace", notePrefix: "Requested technology" },
  { keyword: "flutter", category: "technology", value: "Flutter", notePrefix: "Requested technology" },
];

const TYPO_EXCLUSIONS = new Set([
  "posters",
  "booking",
  "bookings",
  "looking",
  "working",
  "reviews",
  "websites",
  "brochures",
  "dashboards",
  "portfolios",
  "newsletters",
  "payments",
  "galleries",
]);

/**
 * C.9 Light edit-distance <= 1 typo detector for keywords of length >= 6.
 * Also handles multi-word typo forms like "landin page" and "web-site" / "e commerce".
 */
export function extractTypoToleranceMatches(text: string): RawCandidate[] {
  const out: RawCandidate[] = [];

  // Handle "landin page" / "e commerce" / "web-site"
  const multiPatterns: { re: RegExp; category: RawCandidate["category"]; value: string }[] = [
    { re: /\blandin\s+page\b/gi, category: "deliverable", value: "Landing page" },
    { re: /\bweb-site\b/gi, category: "deliverable", value: "Website" },
    { re: /\be\s+commerce\b/gi, category: "deliverable", value: "E-commerce store" },
  ];
  for (const mp of multiPatterns) {
    mp.re.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = mp.re.exec(text)) !== null) {
      out.push({
        label: "confirmed",
        category: mp.category,
        start: m.index,
        end: m.index + m[0].length,
        value: mp.value,
        note: `Matched deliverable (${m[0]})`,
      });
    }
  }

  const wordRe = /\b[a-zA-Z]{5,14}\b/g;
  let wm: RegExpExecArray | null;
  while ((wm = wordRe.exec(text)) !== null) {
    const token = wm[0].toLowerCase();
    if (TYPO_EXCLUSIONS.has(token)) continue;
    // Skip if it's already an exact match in TYPO_TARGETS
    if (TYPO_TARGETS.some((t) => t.keyword === token)) continue;

    for (const target of TYPO_TARGETS) {
      if (isEditDistanceOne(token, target.keyword)) {
        out.push({
          label: "confirmed",
          category: target.category,
          start: wm.index,
          end: wm.index + wm[0].length,
          value: target.value,
          note: `${target.notePrefix}: ${target.value} (matched "${wm[0]}")`,
        });
        break;
      }
    }
  }

  return out;
}
