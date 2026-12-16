import { Check, CircleAlert } from "lucide-react";
import { useCopy } from "@/hooks/useCopy";
import { cn } from "@/lib/utils";

type CopyButtonProps = {
  getText: () => string;
  label: string;
  disabled?: boolean;
  className?: string;
};

export function CopyButton({
  getText,
  label,
  disabled = false,
  className,
}: CopyButtonProps) {
  const { status, copy } = useCopy();
  const copied = status === "copied";
  const failed = status === "failed";

  return (
    <div className="inline-flex flex-col items-end gap-1.5">
      <button
        type="button"
        onClick={() => void copy(getText())}
        disabled={disabled}
        className={cn(
          "inline-flex items-center justify-center gap-1.5 rounded-lg border px-4 py-2 text-xs font-semibold transition-colors duration-150 ease-out cursor-pointer",
          "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]",
          "disabled:opacity-40 disabled:cursor-not-allowed",
          copied
            ? "border-[#713B4B] bg-[#713B4B] text-white"
            : "border-[#A65F70] bg-white text-[#713B4B] hover:bg-[#F7EEE5]",
          className
        )}
      >
        {copied && <Check className="h-3.5 w-3.5" aria-hidden="true" />}
        <span>{copied ? "Copied" : label}</span>
        <span className="sr-only" aria-live="polite">
          {copied ? `${label} copied to clipboard` : ""}
        </span>
      </button>

      {failed && (
        <p
          role="alert"
          className="inline-flex items-center gap-1.5 rounded-md border border-[#A65F70] bg-[#F7EEE5] px-2.5 py-1 text-[11px] font-medium text-[#713B4B]"
        >
          <CircleAlert className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>Could not copy automatically. Select the text and copy manually.</span>
        </p>
      )}
    </div>
  );
}
