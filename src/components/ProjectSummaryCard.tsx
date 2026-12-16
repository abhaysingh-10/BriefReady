import { FileText } from "lucide-react";

type ProjectSummaryCardProps = {
  summaryText: string;
  isEdited: boolean;
  onChange: (nextText: string) => void;
};

export function ProjectSummaryCard({
  summaryText,
  isEdited,
  onChange,
}: ProjectSummaryCardProps) {
  return (
    <section
      aria-labelledby="project-summary-heading"
      className="rounded-xl border border-[#DDAEAD] bg-white p-4 shadow-xs"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <FileText
            className="h-4 w-4 text-[#713B4B]"
            aria-hidden="true"
          />
          <h3
            id="project-summary-heading"
            className="text-xs font-semibold uppercase tracking-wider text-[#713B4B] font-mono"
          >
            Project summary
          </h3>
        </div>

        <div className="flex items-center gap-2">
          {isEdited && (
            <span className="inline-flex items-center rounded border border-[#A65F70]/60 bg-[#F7EEE5] px-2 py-0.5 text-[11px] font-medium text-[#713B4B]">
              Edited
            </span>
          )}
          <span
            id="project-summary-caption"
            className="text-[11px] text-[#5A3E46]"
          >
            Built only from confirmed details.
          </span>
        </div>
      </div>

      <label htmlFor="project-summary-textarea" className="sr-only">
        Project summary paragraph
      </label>
      <textarea
        id="project-summary-textarea"
        aria-describedby="project-summary-caption"
        rows={3}
        value={summaryText}
        onChange={(e) => onChange(e.target.value)}
        className="mt-2.5 w-full resize-y rounded-lg border border-[#DDAEAD]/70 bg-[#F7EEE5]/35 px-3 py-2 text-sm leading-relaxed text-[#221216] transition-colors hover:border-[#A65F70] focus:border-[#713B4B] focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]/20"
      />
    </section>
  );
}
