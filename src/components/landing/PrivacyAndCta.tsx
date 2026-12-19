import { ArrowRight, Check, Lock } from "lucide-react";
import { Reveal } from "./Reveal";
import { SectionHeader } from "./SectionHeader";

const PRIVACY_POINTS = [
  "Secret access keys stay locked on our server and are never exposed in your browser.",
  "PDFs, Word files, and screenshots are read directly on your device inside your browser.",
  "When AI is used, your message goes through a protected step on our server—never straight from your browser.",
  "Anything that can't be matched to your client's exact words is never marked as confirmed.",
  "If the AI is busy or unavailable, built-in rule checks automatically step in so you can still get a review.",
] as const;

export function PrivacySection() {
  return (
    <section
      id="privacy"
      className="scroll-mt-24 sm:scroll-mt-20 mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8"
    >
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        <Reveal className="lg:col-span-5 space-y-4">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#DDAEAD]/75 bg-[#F7EEE5] text-[#713B4B]">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <SectionHeader
            eyebrow="BUILT WITH RESPONSIBILITY"
            heading="Your information deserves careful handling."
            description="Your uploaded files are read right inside your browser. When you run AI analysis, your message text is sent securely through our server to Groq to review it."
          />
        </Reveal>

        <Reveal delayMs={60} className="lg:col-span-7">
          <ul className="divide-y divide-[#DDAEAD]/55 rounded-2xl border border-[#DDAEAD]/80 bg-white overflow-hidden">
            {PRIVACY_POINTS.map((point) => (
              <li
                key={point}
                className="flex items-start gap-3.5 px-5 py-4 text-sm text-[#221216]"
              >
                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#A7CBB2] bg-[#E6F1E9] text-[#1D472B]">
                  <Check className="h-3 w-3" aria-hidden="true" />
                </span>
                <span className="leading-relaxed">{point}</span>
              </li>
            ))}
          </ul>
        </Reveal>
      </div>
    </section>
  );
}

type FinalCtaSectionProps = {
  onStartAnalyzing: () => void;
};

export function FinalCtaSection({ onStartAnalyzing }: FinalCtaSectionProps) {
  return (
    <section className="mx-auto max-w-6xl px-4 pb-16 sm:px-6 sm:pb-24 lg:px-8">
      <Reveal>
        <div className="rounded-2xl border border-[#713B4B] bg-[#713B4B] px-6 py-12 text-center sm:px-10 sm:py-16 space-y-5">
          <h2 className="mx-auto max-w-2xl font-display text-2xl sm:text-3xl lg:text-4xl font-bold tracking-[-0.02em] text-white leading-tight">
            Start with a conversation. Finish with clarity.
          </h2>
          <p className="mx-auto max-w-xl text-sm sm:text-base leading-relaxed text-[#F7EEE5]/90">
            Stop guessing what your client means. Understand what they need, identify what is missing and move forward with confidence.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={onStartAnalyzing}
              className="inline-flex items-center gap-2 rounded-lg bg-white px-6 py-3 text-sm font-semibold text-[#713B4B] transition-colors hover:bg-[#F7EEE5] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#713B4B]"
            >
              <span>Analyze your first message</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
