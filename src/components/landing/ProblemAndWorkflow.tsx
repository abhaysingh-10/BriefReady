import {
  AlertTriangle,
  FileText,
  HelpCircle,
  Layers,
  ListChecks,
  MessageSquareText,
  ScanSearch,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { Reveal } from "./Reveal";
import { SectionHeader } from "./SectionHeader";

const PROBLEM_CARDS = [
  {
    icon: MessageSquareText,
    title: "Scattered Information",
    description: "Important details get lost in conversations.",
  },
  {
    icon: HelpCircle,
    title: "Unclear Expectations",
    description: "Missing decisions and vague requirements create confusion.",
  },
  {
    icon: AlertTriangle,
    title: "Costly Assumptions",
    description: "Misunderstood requirements lead to incorrect project scope.",
  },
] as const;

const WORKFLOW_STEPS = [
  {
    number: "01",
    icon: Upload,
    title: "Share Your Conversation",
    description: "Paste client messages or upload PDFs, documents and images.",
  },
  {
    number: "02",
    icon: ScanSearch,
    title: "Understand the Context",
    description:
      "BriefReady processes the content and identifies meaningful requirements, constraints and exclusions.",
  },
  {
    number: "03",
    icon: Layers,
    title: "Classify Every Detail",
    description:
      "A combination of rule-based analysis and AI identifies confirmed information, unclear statements and missing decisions.",
  },
  {
    number: "04",
    icon: ShieldCheck,
    title: "Verify the Evidence",
    description:
      "Every confirmed finding is checked against the client's original words. Unsupported or unverified information is not silently accepted.",
  },
  {
    number: "05",
    icon: FileText,
    title: "Generate Your Project Brief",
    description:
      "Get structured requirements, follow-up questions, a checklist and a brief you can review and refine.",
  },
] as const;

const CLASSIFICATION_LABELS = [
  {
    name: "Confirmed",
    pillClass: "border-[#A7CBB2] bg-[#E6F1E9] text-[#1D472B]",
    description: "Concrete scope, dates, budgets, or exclusions backed by an exact quote.",
  },
  {
    name: "Unclear",
    pillClass: "border-[#E0BE90] bg-[#FBF0E1] text-[#6B4214]",
    description: "Vague terms, hedged requests, ranges, or conflicting statements to clarify.",
  },
  {
    name: "Missing",
    pillClass: "border-[#DDAEAD] bg-[#F7EEE5] text-[#713B4B]",
    description: "Unstated project decisions kept open as To be confirmed until approved.",
  },
] as const;

export function ProblemSection() {
  return (
    <section
      id="problem"
      className="scroll-mt-24 sm:scroll-mt-20 mx-auto max-w-6xl px-4 py-12 sm:px-6 sm:py-16 lg:px-8"
    >
      <div className="border-t border-[#DDAEAD]/70 pt-12 sm:pt-16 space-y-10">
        <Reveal>
          <SectionHeader
            eyebrow="THE PROBLEM WE SOLVE"
            heading="Good projects start with clear understanding."
            description="Client conversations are rarely structured. Important requirements get buried in long messages, expectations remain unclear, and assumptions can lead to costly misunderstandings."
          />
        </Reveal>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {PROBLEM_CARDS.map((card, idx) => {
            const Icon = card.icon;
            return (
              <Reveal key={card.title} delayMs={idx * 60}>
                <div className="h-full rounded-2xl border border-[#DDAEAD]/80 bg-[#FFFFFF] p-6 transition-colors hover:border-[#A65F70]">
                  <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#DDAEAD]/70 bg-[#F7EEE5] text-[#713B4B]">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="font-display text-lg font-bold text-[#221216]">
                    {card.title}
                  </h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#5A3E46]">
                    {card.description}
                  </p>
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export function HowItWorksSection() {
  return (
    <section
      id="how-it-works"
      className="scroll-mt-24 sm:scroll-mt-20 bg-[#F7EEE5]/45 border-y border-[#DDAEAD]/55"
    >
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8 space-y-12">
        <Reveal>
          <SectionHeader
            eyebrow="SIMPLE INPUT. STRUCTURED OUTPUT."
            heading="From conversation to clarity in five steps."
          />
        </Reveal>

        {/* Desktop horizontal connected workflow */}
        <ol className="hidden lg:grid lg:grid-cols-5 lg:gap-4 relative">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-[10%] right-[10%] top-6 h-px bg-[#DDAEAD]"
          />
          {WORKFLOW_STEPS.map((step, idx) => {
            const Icon = step.icon;
            const isVerify = step.number === "04";
            return (
              <li key={step.number} className="relative">
                <Reveal delayMs={idx * 55} className="h-full flex flex-col">
                  <div className="mb-5 flex items-center gap-2.5">
                    <span
                      className={
                        isVerify
                          ? "relative z-10 inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[#A7CBB2] bg-[#E6F1E9] text-[#1D472B]"
                          : "relative z-10 inline-flex h-12 w-12 items-center justify-center rounded-2xl border border-[#DDAEAD] bg-white text-[#713B4B]"
                      }
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <span className="font-mono text-xs font-semibold text-[#713B4B] bg-[#F7EEE5]/90 px-1.5 py-0.5 rounded">
                      {step.number}
                    </span>
                  </div>

                  <div className="flex-1 rounded-2xl border border-[#DDAEAD]/75 bg-white p-4 transition-colors hover:border-[#A65F70]">
                    <h3 className="font-display text-[15px] font-bold leading-snug text-[#221216]">
                      {step.title}
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-[#5A3E46]">
                      {step.description}
                    </p>
                  </div>
                </Reveal>
              </li>
            );
          })}
        </ol>

        {/* Mobile / tablet vertical timeline */}
        <ol className="relative space-y-5 pl-14 lg:hidden">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-6 left-5 top-6 w-px bg-[#DDAEAD]"
          />
          {WORKFLOW_STEPS.map((step, idx) => {
            const Icon = step.icon;
            const isVerify = step.number === "04";
            return (
              <li key={step.number} className="relative">
                <Reveal delayMs={idx * 40}>
                  <span
                    className={
                      isVerify
                        ? "absolute -left-14 top-1 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#A7CBB2] bg-[#E6F1E9] text-[#1D472B]"
                        : "absolute -left-14 top-1 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#DDAEAD] bg-white text-[#713B4B]"
                    }
                  >
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div className="rounded-xl border border-[#DDAEAD]/80 bg-white p-4 space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-[11px] font-semibold text-[#A65F70]">
                        {step.number}
                      </span>
                      <h3 className="font-display text-base font-bold text-[#221216]">
                        {step.title}
                      </h3>
                    </div>
                    <p className="text-xs leading-relaxed text-[#5A3E46]">
                      {step.description}
                    </p>
                  </div>
                </Reveal>
              </li>
            );
          })}
        </ol>

        {/* Compact anchor strip preserving the navbar "Classification" link */}
        <div
          id="labels"
          className="scroll-mt-24 sm:scroll-mt-20 border-t border-[#DDAEAD]/60 pt-8"
        >
          <div className="mb-4 flex items-center gap-2 text-[#713B4B]">
            <ListChecks className="h-4 w-4" aria-hidden="true" />
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em]">
              How every detail is classified
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
            {CLASSIFICATION_LABELS.map((item) => (
              <div
                key={item.name}
                className="flex items-start gap-3 rounded-xl border border-[#DDAEAD]/65 bg-white/85 px-4 py-3"
              >
                <span
                  className={`mt-0.5 shrink-0 inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold ${item.pillClass}`}
                >
                  {item.name}
                </span>
                <p className="text-xs leading-relaxed text-[#5A3E46]">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
