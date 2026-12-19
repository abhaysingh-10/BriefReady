import { useState } from "react";
import { FileDown, Loader2 } from "lucide-react";
import { formatBriefForCopy } from "@/engine/generators";
import type {
  BriefField,
  BriefFieldKey,
  ChecklistItem,
  Finding,
  GuardResult,
} from "@/engine/types";
import type { SummaryOrigin, SummaryStatus } from "@/hooks/useSummary";
import { exportBriefPdf } from "@/lib/exportBriefPdf";
import { CopyButton } from "./CopyButton";
import { ProjectSummaryCard } from "./ProjectSummaryCard";
import type { EditableQuestion } from "./QuestionsTab";

type BriefSummaryPanelProps = {
  fields: BriefField[];
  findings?: Finding[];
  editedKeys?: ReadonlySet<BriefFieldKey>;
  guard?: GuardResult;
  checklistItems?: ChecklistItem[];
  questions?: EditableQuestion[];
  summaryText: string;
  summaryStatus: SummaryStatus;
  summaryOrigin: SummaryOrigin;
  hasPendingBriefChanges: boolean;
  onUpdateSummaryText: (nextText: string) => void;
  onRegenerateSummary: () => void;
};

export function BriefSummaryPanel({
  fields,
  findings = [],
  editedKeys,
  guard,
  checklistItems = [],
  questions = [],
  summaryText,
  summaryStatus,
  summaryOrigin,
  hasPendingBriefChanges,
  onUpdateSummaryText,
  onRegenerateSummary,
}: BriefSummaryPanelProps) {
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const handleExportPdf = async () => {
    if (isExportingPdf) return;
    setIsExportingPdf(true);
    setPdfError(null);
    try {
      await exportBriefPdf({
        fields,
        findings,
        editedKeys,
        summaryText,
        guard,
        checklistItems,
        questions,
      });
    } catch {
      setPdfError("Could not export the PDF right now. Please try again.");
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <aside
      aria-label="Project summary and export"
      className="space-y-3"
    >
      <ProjectSummaryCard
        summaryText={summaryText}
        summaryStatus={summaryStatus}
        summaryOrigin={summaryOrigin}
        hasPendingBriefChanges={hasPendingBriefChanges}
        rows={14}
        onChange={onUpdateSummaryText}
        onRegenerate={onRegenerateSummary}
      />

      <div className="flex flex-wrap items-start justify-end gap-2">
        <CopyButton
          label="Copy brief"
          getText={() => formatBriefForCopy(fields, summaryText)}
        />
        <button
          type="button"
          disabled={isExportingPdf || fields.length === 0}
          aria-busy={isExportingPdf}
          onClick={() => void handleExportPdf()}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#713B4B] px-3.5 py-2 text-xs font-semibold text-[#FAF8F6] hover:bg-[#5B2D3B] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B] focus-visible:ring-offset-2 focus-visible:ring-offset-white"
        >
          {isExportingPdf ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin shrink-0" aria-hidden="true" />
          ) : (
            <FileDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          )}
          <span>{isExportingPdf ? "Exporting…" : "Export as PDF"}</span>
        </button>
      </div>

      {pdfError && (
        <p
          role="alert"
          className="rounded-xl border border-[#B4232C]/60 bg-[#FDE8E8] px-4 py-2 text-xs font-medium text-[#B4232C]"
        >
          {pdfError}
        </p>
      )}
    </aside>
  );
}
