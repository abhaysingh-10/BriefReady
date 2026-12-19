import { useEffect } from "react";
import { X } from "lucide-react";

type PrivacyPolicyModalProps = {
  open: boolean;
  onClose: () => void;
};

const POLICY_SECTIONS = [
  {
    title: "1. What BriefReady Collects",
    body: "BriefReady does not require an account, login, or personal profile. We do not use cookies, advertising trackers, or saved browser storage to remember your messages or briefs.",
  },
  {
    title: "2. Files & Images You Upload",
    body: "When you upload a PDF, Word document (.docx), text file, or image/screenshot, BriefReady reads and extracts the text directly inside your browser on your device. Your original uploaded file is not uploaded to or stored on a BriefReady server.",
  },
  {
    title: "3. Message Analysis & AI Processing",
    body: "When AI-powered analysis or summary writing is enabled, the text you submit (or your current brief fields and supporting context) is sent securely over HTTPS through BriefReady's server endpoints to Groq, our AI provider, solely to extract findings, spot unclear items, and draft a project overview. Please review Groq's privacy policy for how they handle API requests. If AI is unavailable or turned off, built-in rule checks run directly in your browser without sending your text externally.",
  },
  {
    title: "4. Keeping Access Keys & Requests Protected",
    body: "API access keys stay strictly on our server and are never sent to your browser. To prevent misuse, our server may briefly keep an in-memory request counter per IP address that resets automatically and is not saved to a permanent database.",
  },
  {
    title: "5. No Permanent Storage & PDF Export",
    body: "BriefReady does not store your conversations, briefs, checklists, questions, or exported PDFs in a database. Closing or refreshing the tab clears your current work. PDF exports are generated directly inside your browser and downloaded straight to your device.",
  },
  {
    title: "6. Sensitive Information",
    body: "Because AI analysis sends message text to Groq, please avoid pasting passwords, payment card details, government IDs, medical records, or other confidential personal data unless you have permission and have removed unnecessary sensitive details first.",
  },
  {
    title: "7. Reviewing Suggestions",
    body: "BriefReady verifies confirmed quotes against your original message to reduce mistakes, but automated labels and summaries are still suggestions. Always review generated briefs and follow-up questions before sharing them with clients.",
  },
  {
    title: "8. Updates to This Policy",
    body: "We may update this Privacy Policy as BriefReady's features evolve. When we do, we will update the effective date shown below.",
  },
] as const;

export function PrivacyPolicyModal({ open, onClose }: PrivacyPolicyModalProps) {
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="privacy-policy-title"
    >
      <div
        className="fixed inset-0 bg-[#221216]/50 backdrop-blur-[2px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#DDAEAD] bg-white shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-[#DDAEAD]/70 bg-[#F7EEE5] px-6 py-4">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-[#713B4B]">
              BriefReady
            </p>
            <h2
              id="privacy-policy-title"
              className="font-display text-xl font-bold text-[#221216]"
            >
              Privacy Policy
            </h2>
            <p className="text-[11px] text-[#4A2B34] mt-0.5">
              Last updated: December 19, 2026
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Privacy Policy"
            className="rounded-lg border border-[#DDAEAD] bg-white p-1.5 text-[#5A3E46] hover:border-[#713B4B] hover:text-[#221216] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5 text-sm text-[#221216]">
          <p className="text-xs leading-relaxed text-[#4A2B34]">
            This policy explains in plain English how BriefReady handles the messages and files you review. It applies to the BriefReady web application.
          </p>

          {POLICY_SECTIONS.map((section) => (
            <section key={section.title} className="space-y-1.5">
              <h3 className="font-display text-sm font-bold text-[#221216]">
                {section.title}
              </h3>
              <p className="text-xs leading-relaxed text-[#4A2B34]">
                {section.body}
              </p>
            </section>
          ))}
        </div>

        <div className="flex items-center justify-end border-t border-[#DDAEAD]/70 bg-[#F7EEE5]/60 px-6 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-[#713B4B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#5B2D3B] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
