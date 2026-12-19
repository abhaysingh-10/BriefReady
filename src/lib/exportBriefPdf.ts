import { CATEGORY_DISPLAY_NAMES } from "@/components/statusStyles";
import type { EditableQuestion } from "@/components/QuestionsTab";
import { NOTE_TEXTS } from "@/engine/index";
import {
  isConflictOrCheckFinding,
  isContradictionFinding,
  isPresentFinding,
  type BriefField,
  type BriefFieldKey,
  type Category,
  type ChecklistItem,
  type Finding,
  type GuardResult,
  type Question,
} from "@/engine/types";
import { getFieldUnclearNote } from "@/lib/briefNotes";

export type ExportBriefPdfInput = {
  fields: BriefField[];
  findings?: Finding[];
  editedKeys?: ReadonlySet<BriefFieldKey>;
  summaryText: string;
  guard?: GuardResult;
  checklistItems?: ChecklistItem[];
  questions?: (EditableQuestion | Question)[];
  exportDate?: Date;
};

export type PdfConfirmedItem = {
  categoryLabel: string;
  value: string;
  quote: string;
};

export type PdfUnclearItem = {
  kind: "unclear" | "check" | "conflict";
  categoryLabel: string;
  quoteLine: string;
  reason: string;
  correctionNote?: string;
};

export type PdfMissingItem = {
  categoryLabel: string;
  note: string;
};

export type PdfBriefRow = {
  label: string;
  value: string;
  isUnresolved: boolean;
  unclearNote: string | null;
};

export type PdfChecklistEntry = {
  checked: boolean;
  statusTag: "Confirmed" | "Unclear" | "Pending";
  text: string;
};

export type PdfQuestionGroup = {
  priority: Question["priority"];
  heading: string;
  items: {
    tag: string;
    isUnclearOrConflict: boolean;
    text: string;
  }[];
};

export type BriefPdfModel = {
  exportDateLabel: string;
  verifiedQuotes: number;
  totalQuotesChecked: number;
  confirmedCount: number;
  unclearCount: number;
  missingCount: number;
  summaryText: string;
  confirmedItems: PdfConfirmedItem[];
  unclearItems: PdfUnclearItem[];
  missingItems: PdfMissingItem[];
  briefRows: PdfBriefRow[];
  checklistEntries: PdfChecklistEntry[];
  questionGroups: PdfQuestionGroup[];
};

const PRIORITY_GROUP_HEADINGS: Record<Question["priority"], string> = {
  first: "Ask First (Unclear & Blockers)",
  next: "Ask Next (Scope & Technical)",
  later: "Can Wait (Secondary)",
};

function countFindingQuotes(f: Finding): number {
  if (f.label === "missing") return 0;
  if (isConflictOrCheckFinding(f)) return f.quotes.length;
  return f.quotes ? f.quotes.length : 1;
}

export function toPdfSafeText(text: string): string {
  return text
    .replace(/\u00A0/g, " ")
    .replace(/₹\s*/g, "Rs. ")
    .replace(/→/g, "->")
    .replace(/←/g, "<-")
    .replace(/✓/g, "v")
    .replace(/[^\u0020-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20AC\u00B7\n]/g, "");
}

export function buildBriefPdfModel({
  fields,
  findings = [],
  editedKeys,
  summaryText,
  guard,
  checklistItems = [],
  questions = [],
  exportDate = new Date(),
}: ExportBriefPdfInput): BriefPdfModel {
  const confirmedCount = findings.filter((f) => f.label === "confirmed").length;
  // Conflicts and checks are both grouped under Unclear in the memo template
  const unclearCount = findings.filter(
    (f) => f.label === "unclear" || f.label === "check"
  ).length;
  const missingCount = findings.filter((f) => f.label === "missing").length;

  let verifiedQuotes = 0;
  for (const f of findings) {
    verifiedQuotes += countFindingQuotes(f);
  }
  let droppedQuotes = 0;
  for (const d of guard?.dropped ?? []) {
    droppedQuotes += countFindingQuotes(d.finding);
  }
  const totalQuotesChecked = verifiedQuotes + droppedQuotes;

  const confirmedItems: PdfConfirmedItem[] = [];
  const unclearItems: PdfUnclearItem[] = [];
  const missingItems: PdfMissingItem[] = [];
  const unclearCategories = new Set<Category>();

  for (const f of findings) {
    const categoryLabel = CATEGORY_DISPLAY_NAMES[f.category];
    if (isPresentFinding(f) && f.label === "confirmed") {
      confirmedItems.push({
        categoryLabel,
        value: f.value ?? f.quote,
        quote: f.quote,
      });
    } else if (isPresentFinding(f) && f.label === "unclear") {
      unclearCategories.add(f.category);
      const extraNotes = (f.noteIds ?? [])
        .map((id) => NOTE_TEXTS[id])
        .filter(Boolean);
      const reason =
        extraNotes.length > 0 ? `${f.note} (${extraNotes.join("; ")})` : f.note;
      unclearItems.push({
        kind: "unclear",
        categoryLabel,
        quoteLine: `"${f.quote}"`,
        reason,
      });
    } else if (f.label === "check") {
      unclearCategories.add(f.category);
      unclearItems.push({
        kind: "check",
        categoryLabel: `${categoryLabel} (Check)`,
        quoteLine: `"${f.quotes[0].text}" & "${f.quotes[1].text}"`,
        reason: f.reason,
      });
    } else if (isContradictionFinding(f)) {
      unclearCategories.add(f.category);
      unclearItems.push({
        kind: "conflict",
        categoryLabel: `${categoryLabel} (Conflicting statements)`,
        quoteLine: `Earlier: "${f.quotes[0].text}" vs. Later: "${f.quotes[1].text}"`,
        reason: f.reason,
        correctionNote: f.noteIds?.includes("laterMayBeCorrection")
          ? "Note: Later statement may be a correction — no assumption made."
          : undefined,
      });
    } else if (f.label === "missing") {
      missingItems.push({
        categoryLabel,
        note: f.note,
      });
    }
  }

  const briefRows: PdfBriefRow[] = fields.map((field) => {
    const trimmed = field.value.trim();
    const isUnresolved =
      trimmed.toLowerCase() === "to be confirmed" || trimmed === "";
    const isEdited = Boolean(editedKeys?.has(field.key));
    const unclearNote = getFieldUnclearNote(field, findings, isEdited);
    return {
      label: field.label,
      value: isUnresolved ? "To be confirmed" : trimmed,
      isUnresolved,
      unclearNote,
    };
  });

  const checklistEntries: PdfChecklistEntry[] = checklistItems.map((item) => {
    const lowerText = item.text.toLowerCase();
    let statusTag: PdfChecklistEntry["statusTag"];
    if (item.isConfirmed) {
      statusTag = "Confirmed";
    } else if (
      lowerText.includes("(conflicting)") ||
      (item.category && unclearCategories.has(item.category))
    ) {
      statusTag = "Unclear";
    } else {
      statusTag = "Pending";
    }
    return {
      checked: item.checked,
      statusTag,
      text: item.text,
    };
  });

  const selectedQuestions = questions.filter((q) =>
    "selected" in q ? q.selected : true
  );
  const priorities: Question["priority"][] = ["first", "next", "later"];
  const questionGroups: PdfQuestionGroup[] = priorities
    .map((priority) => {
      const items = selectedQuestions
        .filter((q) => q.priority === priority)
        .map((q) => {
          const catName = CATEGORY_DISPLAY_NAMES[q.category];
          const isUnclearOrConflict =
            q.kind === "conflict" || q.kind === "check";
          return {
            tag: isUnclearOrConflict ? `[Unclear · ${catName}]` : `[${catName}]`,
            isUnclearOrConflict,
            text: q.text,
          };
        });
      return {
        priority,
        heading: PRIORITY_GROUP_HEADINGS[priority],
        items,
      };
    })
    .filter((group) => group.items.length > 0);

  const exportDateLabel = exportDate.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });

  return {
    exportDateLabel,
    verifiedQuotes,
    totalQuotesChecked,
    confirmedCount,
    unclearCount,
    missingCount,
    summaryText: summaryText.trim(),
    confirmedItems,
    unclearItems,
    missingItems,
    briefRows,
    checklistEntries,
    questionGroups,
  };
}

// Palette matching BriefReady UI & Memo template (RGB tuples)
const COLORS = {
  maroon: [113, 59, 75] as const,
  mauve: [166, 95, 112] as const,
  blush: [221, 174, 173] as const,
  ink: [34, 18, 22] as const,
  muted: [90, 62, 70] as const,
  confirmed: [29, 71, 43] as const,
  unclear: [138, 81, 0] as const,
  unclearBody: [107, 66, 20] as const,
  creamBg: [250, 245, 240] as const,
  amberBg: [253, 246, 233] as const,
};

export async function exportBriefPdf(input: ExportBriefPdfInput): Promise<void> {
  const { jsPDF } = await import("jspdf");
  const model = buildBriefPdfModel(input);

  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
    compress: true,
  });

  const pageWidth = doc.internal.pageSize.getWidth(); // 210
  const pageHeight = doc.internal.pageSize.getHeight(); // 297
  const marginX = 16;
  const contentWidth = pageWidth - marginX * 2;
  const topStartY = 26;
  const bottomLimitY = pageHeight - 20;

  let y = topStartY;
  const pageHeaders: string[] = ["CLIENT REQUIREMENT MEMO"];
  const pageFooters: string[] = [
    "Minimal Memo Template · Evidence-verified points only",
  ];

  const drawLogo = (x: number, topY: number) => {
    // Geometric BriefReady "B" monogram in vector primitives
    doc.setFillColor(...COLORS.maroon);
    doc.rect(x, topY, 1.8, 7.2, "F");
    doc.rect(x + 1.8, topY + 3.4, 3.8, 1.2, "F");
    doc.rect(x + 1.8, topY + 6.0, 3.9, 1.2, "F");
    doc.roundedRect(x + 4.3, topY + 3.4, 2.2, 3.8, 1.0, 1.0, "F");

    doc.setFillColor(...COLORS.mauve);
    doc.rect(x + 2.2, topY, 3.3, 1.1, "F");
    doc.rect(x + 2.2, topY + 1.8, 3.3, 1.1, "F");
    doc.roundedRect(x + 4.1, topY, 2.1, 2.9, 0.9, 0.9, "F");
  };

  const drawPageChrome = (
    pageIndex: number,
    totalPages: number,
    headerLabel: string,
    footerLabel: string
  ) => {
    doc.setPage(pageIndex);

    // Header
    drawLogo(marginX, 11.5);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(...COLORS.muted);
    doc.text(toPdfSafeText(headerLabel), pageWidth - marginX, 16, {
      align: "right",
      charSpace: 0.7,
    });

    // Footer
    const footerLineY = pageHeight - 14.5;
    doc.setDrawColor(...COLORS.blush);
    doc.setLineWidth(0.25);
    doc.line(marginX, footerLineY, pageWidth - marginX, footerLineY);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...COLORS.muted);
    doc.text(toPdfSafeText(footerLabel), marginX, pageHeight - 10);
    doc.text(`${pageIndex} / ${totalPages}`, pageWidth - marginX, pageHeight - 10, {
      align: "right",
    });
  };

  const startNewPage = (headerLabel: string, footerLabel: string) => {
    doc.addPage();
    pageHeaders.push(headerLabel);
    pageFooters.push(footerLabel);
    y = topStartY;
  };

  const ensureSpace = (
    neededMm: number,
    headerLabel: string,
    footerLabel: string
  ) => {
    if (y + neededMm > bottomLimitY) {
      startNewPage(headerLabel, footerLabel);
    }
  };

  const writeWrapped = (
    text: string,
    x: number,
    maxWidth: number,
    lineHeight: number,
    headerLabel: string,
    footerLabel: string
  ) => {
    const lines = doc.splitTextToSize(toPdfSafeText(text), maxWidth) as string[];
    for (const line of lines) {
      ensureSpace(lineHeight, headerLabel, footerLabel);
      doc.text(line, x, y);
      y += lineHeight;
    }
  };

  const drawSectionHeading = (
    title: string,
    headerLabel: string,
    footerLabel: string
  ) => {
    ensureSpace(9, headerLabel, footerLabel);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(...COLORS.maroon);
    doc.text(toPdfSafeText(title), marginX, y);
    y += 5.2;
  };

  // ==================== PAGE 1: SUMMARY & FINDINGS ====================
  const p1Header = "CLIENT REQUIREMENT MEMO";
  const p1Footer = "Minimal Memo Template · Evidence-verified points only";

  doc.setFont("helvetica", "bold");
  doc.setFontSize(17.5);
  doc.setTextColor(...COLORS.ink);
  doc.text("Scope Review & Clarification Notes", marginX, y);
  y += 6.2;

  const metaLine = `Date: ${model.exportDateLabel}  ·  Verified Quotes: ${model.verifiedQuotes} of ${model.totalQuotesChecked}  ·  Confirmed: ${model.confirmedCount}  ·  Unclear: ${model.unclearCount}  ·  Missing: ${model.missingCount}`;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.2);
  doc.setTextColor(...COLORS.muted);
  writeWrapped(metaLine, marginX, contentWidth, 4.0, p1Header, p1Footer);
  y += 1.2;

  doc.setDrawColor(...COLORS.maroon);
  doc.setLineWidth(0.45);
  doc.line(marginX, y, pageWidth - marginX, y);
  y += 7;

  // Summary
  drawSectionHeading("Summary", p1Header, p1Footer);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.2);
  doc.setTextColor(...COLORS.ink);
  const summaryToRender =
    model.summaryText ||
    "No confirmed requirements were extracted yet. Review unclear and missing items below.";
  writeWrapped(summaryToRender, marginX, contentWidth, 4.4, p1Header, p1Footer);
  y += 4.5;

  // Findings
  drawSectionHeading("Findings", p1Header, p1Footer);

  // Confirmed Requirements
  if (model.confirmedItems.length > 0) {
    ensureSpace(8, p1Header, p1Footer);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.2);
    doc.setTextColor(...COLORS.confirmed);
    doc.text("Confirmed Requirements", marginX, y);
    y += 4.6;

    doc.setFontSize(8.6);
    for (const item of model.confirmedItems) {
      const lineText = `${item.categoryLabel}: ${item.value} ("${item.quote}")`;
      const wrapped = doc.splitTextToSize(
        toPdfSafeText(lineText),
        contentWidth - 5
      ) as string[];
      ensureSpace(wrapped.length * 4.1 + 1, p1Header, p1Footer);

      doc.setFont("helvetica", "bold");
      doc.setTextColor(...COLORS.ink);
      doc.text("•", marginX + 1.2, y);

      doc.setFont("helvetica", "normal");
      for (const l of wrapped) {
        doc.text(l, marginX + 4.8, y);
        y += 4.1;
      }
      y += 0.7;
    }
    y += 2.5;
  }

  // Unclear Statements (includes unclear, check, and conflict findings)
  if (model.unclearItems.length > 0) {
    ensureSpace(10, p1Header, p1Footer);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.2);
    doc.setTextColor(...COLORS.unclear);
    doc.text("Unclear Statements (Includes Conflicts & Checks)", marginX, y);
    y += 4.8;

    for (const item of model.unclearItems) {
      const detailLines = doc.splitTextToSize(
        toPdfSafeText(`${item.quoteLine} — ${item.reason}`),
        contentWidth - 9
      ) as string[];
      const correctionLines = item.correctionNote
        ? (doc.splitTextToSize(
            toPdfSafeText(item.correctionNote),
            contentWidth - 9
          ) as string[])
        : [];
      const blockHeight =
        4.2 + detailLines.length * 3.9 + correctionLines.length * 3.9 + 2.2;

      ensureSpace(blockHeight, p1Header, p1Footer);

      const blockStartY = y - 2.8;

      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.6);
      doc.setTextColor(...COLORS.unclearBody);
      doc.text(`•  ${toPdfSafeText(item.categoryLabel)}`, marginX + 3.5, y);
      y += 4.1;

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.3);
      doc.setTextColor(...COLORS.ink);
      for (const l of detailLines) {
        doc.text(l, marginX + 7.2, y);
        y += 3.9;
      }

      if (correctionLines.length > 0) {
        doc.setFont("helvetica", "italic");
        doc.setTextColor(...COLORS.unclearBody);
        for (const l of correctionLines) {
          doc.text(l, marginX + 7.2, y);
          y += 3.9;
        }
      }

      // Subtle left accent line in amber/unclear tone
      doc.setDrawColor(...COLORS.unclear);
      doc.setLineWidth(0.55);
      doc.line(marginX + 1.2, blockStartY, marginX + 1.2, y - 2.2);

      y += 1.8;
    }
    y += 2.2;
  }

  // Missing Decisions
  if (model.missingItems.length > 0) {
    ensureSpace(8, p1Header, p1Footer);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.2);
    doc.setTextColor(...COLORS.maroon);
    doc.text("Missing Decisions", marginX, y);
    y += 4.6;

    doc.setFontSize(8.6);
    for (const item of model.missingItems) {
      const wrapped = doc.splitTextToSize(
        toPdfSafeText(`${item.categoryLabel}: ${item.note}`),
        contentWidth - 5
      ) as string[];
      ensureSpace(wrapped.length * 4.1 + 1, p1Header, p1Footer);

      doc.setFont("helvetica", "bold");
      doc.setTextColor(...COLORS.ink);
      doc.text("•", marginX + 1.2, y);

      doc.setFont("helvetica", "normal");
      for (const l of wrapped) {
        doc.text(l, marginX + 4.8, y);
        y += 4.1;
      }
      y += 0.6;
    }
  }

  // ==================== PAGE 2: BRIEF · CHECKLIST · QUESTIONS ====================
  const p2Header = "DRAFT BRIEF · CHECKLIST · QUESTIONS";
  const p2Footer = "Minimal Memo Template · Live brief, checklist & questions";
  startNewPage(p2Header, p2Footer);

  // Project Brief (12 Fields)
  drawSectionHeading("Project Brief (12 Fields)", p2Header, p2Footer);

  const labelColW = 43;
  const valueColX = marginX + labelColW + 3;
  const valueColW = contentWidth - labelColW - 3;

  for (const row of model.briefRows) {
    const primaryText =
      row.isUnresolved && row.unclearNote
        ? `${row.value} (${row.unclearNote})`
        : row.value;
    const primaryLines = doc.splitTextToSize(
      toPdfSafeText(primaryText),
      valueColW
    ) as string[];
    const extraNoteLines =
      !row.isUnresolved && row.unclearNote
        ? (doc.splitTextToSize(
            toPdfSafeText(`Unclear note: ${row.unclearNote}`),
            valueColW
          ) as string[])
        : [];

    const rowHeight =
      Math.max(1, primaryLines.length) * 4.0 +
      extraNoteLines.length * 3.7 +
      2.6;

    ensureSpace(rowHeight + 1, p2Header, p2Footer);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(8.4);
    doc.setTextColor(...COLORS.muted);
    doc.text(toPdfSafeText(row.label), marginX, y);

    if (row.isUnresolved) {
      doc.setFont("helvetica", "italic");
      const c = row.unclearNote ? COLORS.unclearBody : COLORS.muted;
      doc.setTextColor(c[0], c[1], c[2]);
    } else {
      doc.setFont("helvetica", "normal");
      doc.setTextColor(...COLORS.ink);
    }
    doc.setFontSize(8.5);
    let rowY = y;
    for (const line of primaryLines) {
      doc.text(line, valueColX, rowY);
      rowY += 4.0;
    }

    if (extraNoteLines.length > 0) {
      doc.setFont("helvetica", "italic");
      doc.setFontSize(7.9);
      doc.setTextColor(...COLORS.unclearBody);
      for (const line of extraNoteLines) {
        doc.text(line, valueColX, rowY);
        rowY += 3.7;
      }
    }

    y = rowY + 0.8;
    doc.setDrawColor(...COLORS.blush);
    doc.setLineWidth(0.18);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 3.2;
  }

  y += 2.5;

  // Checklist
  if (model.checklistEntries.length > 0) {
    drawSectionHeading("Checklist", p2Header, p2Footer);

    for (const entry of model.checklistEntries) {
      const fullLine = `${entry.statusTag}: ${entry.text}`;
      const wrapped = doc.splitTextToSize(
        toPdfSafeText(fullLine),
        contentWidth - 7
      ) as string[];
      ensureSpace(wrapped.length * 4.0 + 1.2, p2Header, p2Footer);

      // Draw crisp square checkbox
      const boxY = y - 2.6;
      doc.setLineWidth(0.3);
      if (entry.checked) {
        doc.setDrawColor(...COLORS.confirmed);
        doc.setFillColor(...COLORS.confirmed);
        doc.rect(marginX + 0.5, boxY, 2.7, 2.7, "FD");
        doc.setDrawColor(255, 255, 255);
        doc.setLineWidth(0.45);
        doc.line(marginX + 1.0, boxY + 1.4, marginX + 1.6, boxY + 2.1);
        doc.line(marginX + 1.6, boxY + 2.1, marginX + 2.8, boxY + 0.7);
      } else {
        const boxColor =
          entry.statusTag === "Unclear" ? COLORS.unclear : COLORS.mauve;
        doc.setDrawColor(boxColor[0], boxColor[1], boxColor[2]);
        doc.rect(marginX + 0.5, boxY, 2.7, 2.7, "S");
      }

      doc.setFontSize(8.4);
      doc.setFont(
        "helvetica",
        entry.statusTag === "Confirmed" ? "normal" : "italic"
      );
      const entryTextColor =
        entry.statusTag === "Unclear"
          ? COLORS.unclearBody
          : entry.statusTag === "Confirmed"
            ? COLORS.ink
            : COLORS.muted;
      doc.setTextColor(entryTextColor[0], entryTextColor[1], entryTextColor[2]);

      for (const line of wrapped) {
        doc.text(line, marginX + 5.2, y);
        y += 4.0;
      }
      y += 0.8;
    }

    y += 2.8;
  }

  // Questions for the Client
  if (model.questionGroups.length > 0) {
    drawSectionHeading("Questions for the Client", p2Header, p2Footer);

    for (const group of model.questionGroups) {
      ensureSpace(9, p2Header, p2Footer);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.8);
      doc.setTextColor(...COLORS.ink);
      doc.text(toPdfSafeText(group.heading), marginX, y);
      y += 4.3;

      group.items.forEach((q, idx) => {
        const lineText = `${idx + 1}. ${q.tag} ${q.text}`;
        const wrapped = doc.splitTextToSize(
          toPdfSafeText(lineText),
          contentWidth - 3
        ) as string[];
        ensureSpace(wrapped.length * 4.0 + 1.2, p2Header, p2Footer);

        doc.setFont("helvetica", q.isUnclearOrConflict ? "italic" : "normal");
        doc.setFontSize(8.4);
        const qColor = q.isUnclearOrConflict ? COLORS.unclearBody : COLORS.ink;
        doc.setTextColor(qColor[0], qColor[1], qColor[2]);

        for (const line of wrapped) {
          doc.text(line, marginX + 2, y);
          y += 4.0;
        }
        y += 0.9;
      });

      y += 2.2;
    }
  }

  // Stamp header & footer across all generated pages
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    drawPageChrome(
      p,
      totalPages,
      pageHeaders[p - 1] ?? p2Header,
      pageFooters[p - 1] ?? p2Footer
    );
  }

  const stamp = input.exportDate
    ? input.exportDate.toISOString().slice(0, 10)
    : new Date().toISOString().slice(0, 10);
  doc.save(`briefready-client-memo-${stamp}.pdf`);
}
