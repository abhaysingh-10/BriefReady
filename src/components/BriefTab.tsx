import { useRef, useState } from "react";
import { AlertCircle } from "lucide-react";
import { formatBriefForCopy } from "@/engine/generators";
import type { BriefField, BriefFieldKey, Finding } from "@/engine/types";
import type { SummaryOrigin, SummaryStatus } from "@/hooks/useSummary";
import { cn } from "@/lib/utils";
import { CopyButton } from "./CopyButton";
import { ProjectSummaryCard } from "./ProjectSummaryCard";

type BriefTabProps = {
  fields: BriefField[];
  findings?: Finding[];
  editedKeys?: ReadonlySet<BriefFieldKey>;
  summaryText: string;
  summaryStatus: SummaryStatus;
  summaryOrigin: SummaryOrigin;
  hasPendingBriefChanges: boolean;
  onUpdateSummaryText: (nextText: string) => void;
  onRegenerateSummary: () => void;
  onUpdateField: (key: BriefField["key"], nextValue: string) => void;
};

function getInBoxUnclearNote(
  field: BriefField,
  findings: Finding[],
  isEdited: boolean
): string | null {
  if (isEdited) return null;

  const notes: string[] = [];
  const seen = new Set<string>();
  const addNote = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      notes.push(trimmed);
    }
  };

  // Include conflict notes under the same unclear-in-box rule
  if (field.conflictNote) {
    addNote(field.conflictNote);
  }
  for (const hint of field.unclearHints ?? []) {
    addNote(hint);
  }

  // Also surface all unclear / check findings from the paragraph for this category,
  // including categories that also have Confirmed values (e.g. Features).
  for (const f of findings) {
    if (f.category !== field.key) continue;
    if (f.label === "unclear") {
      addNote(`Client wrote "${f.quote}"`);
    } else if (f.label === "check") {
      addNote(f.reason);
    } else if (f.label === "conflict" && !field.conflictNote) {
      addNote(
        `Client gave conflicting details: "${f.quotes[0].text}" and "${f.quotes[1].text}"`
      );
    }
  }

  return notes.length > 0 ? notes.join("; ") : null;
}

export function BriefTab({
  fields,
  findings = [],
  editedKeys,
  summaryText,
  summaryStatus,
  summaryOrigin,
  hasPendingBriefChanges,
  onUpdateSummaryText,
  onRegenerateSummary,
  onUpdateField,
}: BriefTabProps) {
  const [focusedKey, setFocusedKey] = useState<BriefFieldKey | null>(null);
  const inputRefs = useRef<Partial<Record<BriefFieldKey, HTMLInputElement | null>>>(
    {}
  );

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
        <CopyButton
          label="Copy brief"
          getText={() => formatBriefForCopy(fields, summaryText)}
        />
      </div>

      <div className="divide-y divide-[#DDAEAD]/55 rounded-xl border border-[#DDAEAD] bg-white">
        {fields.map((field) => {
          const isPlaceholder =
            field.value.trim().toLowerCase() === "to be confirmed";
          const isUnresolved = isPlaceholder || field.value.trim() === "";
          const inputValue = isPlaceholder ? "" : field.value;
          const isFocused = focusedKey === field.key;
          const isEdited = Boolean(editedKeys?.has(field.key));
          const unclearNote = getInBoxUnclearNote(field, findings, isEdited);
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
                <div
                  onMouseDown={(e) => {
                    const target = e.target as HTMLElement;
                    if (target.tagName !== "INPUT") {
                      e.preventDefault();
                      inputRefs.current[field.key]?.focus();
                    }
                  }}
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
                    ref={(el) => {
                      inputRefs.current[field.key] = el;
                    }}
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
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
