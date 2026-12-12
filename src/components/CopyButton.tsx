import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";

type CopyButtonProps = {
  getText: () => string;
  label: string;
  disabled?: boolean;
  className?: string;
};

async function copyToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }

  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function CopyButton({
  getText,
  label,
  disabled = false,
  className,
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const handleCopy = async () => {
    const text = getText();
    if (!text) return;
    const ok = await copyToClipboard(text);
    if (ok) setCopied(true);
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      disabled={disabled}
      className={cn(
        "inline-flex items-center justify-center rounded-lg border px-4 py-2 text-xs font-semibold transition-colors duration-150 ease-out cursor-pointer",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]",
        "disabled:opacity-40 disabled:cursor-not-allowed",
        copied
          ? "border-[#713B4B] bg-[#713B4B] text-white"
          : "border-[#A65F70] bg-white text-[#713B4B] hover:bg-[#F7EEE5]",
        className
      )}
    >
      <span>{copied ? "Copied" : label}</span>
      <span className="sr-only" aria-live="polite">
        {copied ? `${label} copied to clipboard` : ""}
      </span>
    </button>
  );
}
