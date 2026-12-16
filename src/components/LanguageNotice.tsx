import { Languages } from "lucide-react";

export function LanguageNotice() {
  return (
    <p
      role="status"
      className="flex items-center gap-2.5 rounded-xl border border-[#DDAEAD] bg-[#F7EEE5]/75 px-4 py-3 text-xs font-medium text-[#221216]"
    >
      <Languages className="h-4 w-4 shrink-0 text-[#713B4B]" aria-hidden="true" />
      <span>
        This message may not be in English. The review works best on English text.
      </span>
    </p>
  );
}
