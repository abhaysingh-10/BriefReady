import { useState } from "react";
import { AlertCircle, FileDown, Loader2 } from "lucide-react";
import { formatBriefForCopy } from "@/engine/generators";
import type {
  BriefField,
  BriefFieldKey,
  ChecklistItem,
  Finding,
  GuardResult,
} from "@/engine/types";
import type { SummaryOrigin, SummaryStatus } from "@/hooks/useSummary";
import { getFieldUnclearNote } from "@/lib/briefNotes";
import { exportBriefPdf } from "@/lib/exportBriefPdf";
import { cn } from "@/lib/utils";
import { CopyButton } from "./CopyButton";
import { ProjectSummaryCard } from "./ProjectSummaryCard";
import type { EditableQuestion } from "./QuestionsTab";

type BriefTabProps = {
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
  onUpdateField: (key: BriefField["key"], nextValue: string) => void;
};

export function BriefTab({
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
  onUpdateField,
}: BriefTabProps) {
  const [focusedKey, setFocusedKey] = useState<BriefFieldKey | null>(null);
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
    <div className="space-y-4">
      <ProjectSummaryCard
        summaryText={summaryText}
        summaryStatus={summaryStatus}
        summaryOrigin={summaryOrigin}
        hasPendingBriefChanges={hasPendingBriefChanges}
        onChange={onUpdateSummaryText}
        onRegenerate={onRegenerateSummary}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#5A3E46]">
          Built only from Confirmed statements. Unresolved fields stay{" "}
          <span className="font-mono font-medium text-[#713B4B] bg-[#F7EEE5] border border-[#DDAEAD] px-1.5 py-0.5 rounded">
            To be confirmed
          </span>{" "}
          until verified.
        </p>
        <div className="flex flex-wrap items-center gap-2">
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
      </div>

      {pdfError && (
        <p
          role="alert"
          className="rounded-xl border border-[#B4232C]/60 bg-[#FDE8E8] px-4 py-2 text-xs font-medium text-[#B4232C]"
        >
          {pdfError}
        </p>
      )}

      <div className="divide-y divide-[#DDAEAD]/55 rounded-xl border border-[#DDAEAD] bg-white">
        {fields.map((field) => {
          const isPlaceholder =
            field.value.trim().toLowerCase() === "to be confirmed";
          const isUnresolved = isPlaceholder || field.value.trim() === "";
          const inputValue = isPlaceholder ? "" : field.value;
          const isFocused = focusedKey === field.key;
          const isEdited = Boolean(editedKeys?.has(field.key));
          const unclearNote = getFieldUnclearNote(field, findings, isEdited);
          const showYellowInBox = Boolean(unclearNote && !isFocused);

          return (
            <div
              key={field.key}
              className="grid gap-1.5 px-4 py-3 sm:grid-cols-[175px_1fr] sm:items-start sm:gap-4"
            >
              <label
                htmlFor={`brief-field-${field.key}`}
                className="pt-2 text-xs font-semibold text-[#5A3E46]"
              >
                {field.label}
              </label>

              <div className="min-w-0">
                <label
                  htmlFor={`brief-field-${field.key}`}
                  className={cn(
                    "flex items-center gap-2 rounded-lg border border-[#DDAEAD]/70 bg-[#F7EEE5]/35 px-3 py-2 transition-colors cursor-text",
                    "hover:border-[#A65F70] focus-within:border-[#713B4B] focus-within:bg-white focus-within:ring-2 focus-within:ring-[#713B4B]/20"
                  )}
                >
                  {isUnresolved && showYellowInBox && (
                    <AlertCircle
                      className="h-4 w-4 shrink-0 text-[#EAB308]"
                      aria-hidden="true"
                    />
                  )}

                  <input
                    id={`brief-field-${field.key}`}
                    type="text"
                    value={inputValue}
                    title={showYellowInBox ? unclearNote ?? undefined : undefined}
                    placeholder={
                      isFocused
                        ? ""
                        : isUnresolved && unclearNote
                          ? unclearNote
                          : "To be confirmed"
                    }
                    onFocus={() => setFocusedKey(field.key)}
                    onChange={(e) => onUpdateField(field.key, e.target.value)}
                    onBlur={() => {
                      setFocusedKey((prev) =>
                        prev === field.key ? null : prev
                      );
                      if (field.value.trim() === "") {
                        onUpdateField(field.key, "To be confirmed");
                      }
                    }}
                    className={cn(
                      "min-w-0 flex-1 bg-transparent text-sm focus:outline-none",
                      "placeholder:italic placeholder:font-normal focus:placeholder:text-transparent",
                      isUnresolved && unclearNote
                        ? "placeholder:text-[#6B4214]"
                        : "placeholder:text-[#713B4B]",
                      isUnresolved
                        ? "text-[#713B4B] italic"
                        : "text-[#221216] font-semibold"
                    )}
                  />

                  {!isUnresolved && showYellowInBox && (
                    <span
                      title={unclearNote ?? undefined}
                      className="inline-flex max-w-[55%] shrink items-center gap-1.5 text-xs font-medium italic text-[#6B4214]"
                    >
                      <AlertCircle
                        className="h-4 w-4 shrink-0 text-[#EAB308]"
                        aria-hidden="true"
                      />
                      <span className="truncate">{unclearNote}</span>
                    </span>
                  )}
                </label>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
