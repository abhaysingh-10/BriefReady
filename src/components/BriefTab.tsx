import { Diff } from "lucide-react";
import { formatBriefForCopy } from "@/engine/generators";
import type { BriefField } from "@/engine/types";
import { cn } from "@/lib/utils";
import { CopyButton } from "./CopyButton";
import { ProjectSummaryCard } from "./ProjectSummaryCard";

type BriefTabProps = {
  fields: BriefField[];
  summaryText: string;
  initialSummaryText: string;
  onUpdateSummaryText: (nextText: string) => void;
  onUpdateField: (key: BriefField["key"], nextValue: string) => void;
};

export function BriefTab({
  fields,
  summaryText,
  initialSummaryText,
  onUpdateSummaryText,
  onUpdateField,
}: BriefTabProps) {
  return (
    <div className="space-y-4">
      <ProjectSummaryCard
        summaryText={summaryText}
        isEdited={summaryText !== initialSummaryText}
        onChange={onUpdateSummaryText}
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#5A3E46]">
          Built only from Confirmed statements. Unresolved fields stay{" "}
          <span className="font-mono font-medium text-[#713B4B] bg-[#F7EEE5] border border-[#DDAEAD] px-1.5 py-0.5 rounded">
            To be confirmed
          </span>{" "}
          until verified.
        </p>
        <CopyButton
          label="Copy brief"
          getText={() => formatBriefForCopy(fields, summaryText)}
        />
      </div>

      <div className="divide-y divide-[#DDAEAD]/55 rounded-xl border border-[#DDAEAD] bg-white">
        {fields.map((field) => {
          const isUnresolved =
            field.value.trim().toLowerCase() === "to be confirmed";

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

              <div className="min-w-0 space-y-1">
                <input
                  id={`brief-field-${field.key}`}
                  type="text"
                  value={field.value}
                  onChange={(e) => onUpdateField(field.key, e.target.value)}
                  className={cn(
                    "w-full rounded-lg border border-[#DDAEAD]/70 bg-[#F7EEE5]/35 px-3 py-2 text-sm transition-colors",
                    "hover:border-[#A65F70] focus:border-[#713B4B] focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]/20",
                    isUnresolved
                      ? "text-[#713B4B] italic"
                      : "text-[#221216] font-semibold"
                  )}
                />

                {isUnresolved && field.conflictNote && (
                  <p className="inline-flex items-center gap-1.5 rounded-md border border-conflict-border bg-conflict-subtle px-2.5 py-1 text-[11px] font-medium text-conflict">
                    <Diff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{field.conflictNote}</span>
                  </p>
                )}

                {isUnresolved &&
                  field.unclearHints &&
                  field.unclearHints.length > 0 && (
                    <p className="px-1 text-[11px] font-medium text-[#6B4214]">
                      {field.unclearHints.join("; ")} (UI note only, excluded from copy)
                    </p>
                  )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
