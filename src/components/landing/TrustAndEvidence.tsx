import {
  ArrowDown,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Quote,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { Reveal } from "./Reveal";
import { SectionHeader } from "./SectionHeader";

const TRUST_BENEFITS = [
  {
    icon: Quote,
    title: "Evidence-backed findings",
    description:
      "Every confirmed detail is linked to its exact source in the original message.",
  },
  {
    icon: ShieldAlert,
    title: "No silent assumptions",
    description:
      "Vague, optional and conditional statements are kept separate from confirmed requirements.",
  },
  {
    icon: Cpu,
    title: "Hybrid intelligence",
    description:
      "Deterministic rules and AI work together, combining structured analysis with language understanding.",
  },
  {
    icon: RefreshCw,
    title: "Reliable fallback",
    description:
      "When AI is unavailable or its output cannot be verified, deterministic analysis provides an alternative.",
  },
] as const;

const METRICS = [
  {
    value: "289/289",
    label: "Quality checks passed",
    accent: "text-[#1D472B]",
    border: "border-[#A7CBB2]",
  },
  {
    value: "100%",
    label: "Quotes matched the original message word for word (359/359)",
    accent: "text-[#1D472B]",
    border: "border-[#A7CBB2]",
  },
  {
    value: "98.5%",
    label: "Right answers on brand-new messages it hadn't seen before (67/68)",
    accent: "text-[#713B4B]",
    border: "border-[#DDAEAD]",
  },
  {
    value: "0",
    label: "Unclear details mistakenly marked as confirmed (out of 71 checked)",
    accent: "text-[#1D472B]",
    border: "border-[#A7CBB2]",
  },
] as const;

export function TrustAndEvidenceSection() {
  return (
    <section
      id="guard"
      className="scroll-mt-24 sm:scroll-mt-20 mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8 space-y-12"
    >
      <Reveal>
        <SectionHeader
          eyebrow="BUILT FOR TRUST, NOT JUST SPEED"
          heading="We don't just extract information. We verify it."
        />
      </Reveal>

      {/* Featured Evidence Guard Demonstration */}
      <Reveal delayMs={50}>
        <div className="rounded-2xl border border-[#DDAEAD] bg-[#FFFFFF] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#DDAEAD]/65 bg-[#F7EEE5]/55 px-5 py-3">
            <div className="inline-flex items-center gap-2 text-[#1D472B]">
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="text-xs font-semibold">
                Evidence Guard Check
              </span>
            </div>
            <span className="font-mono text-[11px] font-medium text-[#5A3E46]">
              Illustration — fictional example
            </span>
          </div>

          <div className="p-5 sm:p-7 grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-center">
            {/* Step 1: Original client statement */}
            <div className="lg:col-span-5 rounded-xl border border-[#DDAEAD]/80 bg-[#F7EEE5]/35 p-4 space-y-2.5">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#713B4B]">
                Original client statement
              </p>
              <p className="text-sm leading-relaxed text-[#221216]">
                &ldquo;We need a{" "}
                <mark className="rounded bg-[#E6F1E9] px-1 py-0.5 font-medium text-[#1D472B] ring-1 ring-[#A7CBB2]">
                  5-page website
                </mark>{" "}
                with a contact form.{" "}
                <mark className="rounded border border-dashed border-[#E0BE90] bg-[#FBF0E1] px-1 py-0.5 font-medium text-[#6B4214]">
                  Maybe a blog
                </mark>{" "}
                if we have time.&rdquo;
              </p>
            </div>

            {/* Connector */}
            <div className="flex items-center justify-center lg:col-span-1">
              <ArrowDown
                className="h-5 w-5 text-[#A65F70] lg:hidden"
                aria-hidden="true"
              />
              <ArrowRight
                className="hidden h-5 w-5 text-[#A65F70] lg:block"
                aria-hidden="true"
              />
            </div>

            {/* Step 2: Extracted finding & verified source proof */}
            <div className="lg:col-span-6 space-y-3">
              <div className="rounded-xl border border-[#A7CBB2] bg-[#E6F1E9]/45 p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center rounded border border-[#A7CBB2] bg-[#E6F1E9] px-2 py-0.5 text-[11px] font-semibold text-[#1D472B]">
                      Confirmed
                    </span>
                    <span className="text-xs font-semibold text-[#221216]">
                      Size and scope
                    </span>
                  </div>
                  <span className="inline-flex items-center gap-1 font-mono text-[11px] font-medium text-[#1D472B]">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Verified quote
                  </span>
                </div>
                <p className="text-sm font-semibold text-[#221216]">5 pages</p>
                <p className="font-mono text-xs text-[#1D472B] bg-white/90 border border-[#A7CBB2]/70 rounded-lg px-3 py-1.5 inline-block">
                  Source: &ldquo;5-page website&rdquo;
                </p>
              </div>

              <div className="rounded-xl border border-[#E0BE90] bg-[#FBF0E1]/50 p-4 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center rounded border border-[#E0BE90] bg-[#FBF0E1] px-2 py-0.5 text-[11px] font-semibold text-[#6B4214]">
                      Unclear
                    </span>
                    <span className="text-xs font-semibold text-[#221216]">
                      Feature
                    </span>
                  </div>
                  <span className="font-mono text-[11px] font-medium text-[#6B4214]">
                    Held for confirmation
                  </span>
                </div>
                <p className="text-xs text-[#5A3E46]">
                  Source: &ldquo;Maybe a blog&rdquo; — optional wording is not promoted to a confirmed commitment.
                </p>
              </div>
            </div>
          </div>
        </div>
      </Reveal>

      {/* Four Trust Benefits */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {TRUST_BENEFITS.map((benefit, idx) => {
          const Icon = benefit.icon;
          return (
            <Reveal key={benefit.title} delayMs={idx * 55}>
              <div className="h-full rounded-2xl border border-[#DDAEAD]/80 bg-white p-5 transition-colors hover:border-[#713B4B]/60 space-y-3">
                <div className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-[#DDAEAD]/70 bg-[#F7EEE5] text-[#713B4B]">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
                <h3 className="font-display text-base font-bold text-[#221216]">
                  {benefit.title}
                </h3>
                <p className="text-xs leading-relaxed text-[#5A3E46]">
                  {benefit.description}
                </p>
              </div>
            </Reveal>
          );
        })}
      </div>
    </section>
  );
}

export function ReliabilityMetricsSection() {
  return (
    <section
      id="reliability"
      className="scroll-mt-24 sm:scroll-mt-20 bg-[#F7EEE5]/45 border-y border-[#DDAEAD]/55"
    >
      <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8 space-y-10">
        <Reveal>
          <SectionHeader
            eyebrow="TESTED. MEASURED. IMPROVED."
            heading="Reliability backed by real testing."
            description="We put BriefReady through everyday checks, tricky AI mistakes, scrambled messages, and 62 real-world sample requests to make sure it stays dependable."
          />
        </Reveal>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {METRICS.map((metric, idx) => (
            <Reveal key={metric.label} delayMs={idx * 55}>
              <div
                className={`h-full rounded-2xl border ${metric.border} bg-white p-6 space-y-2`}
              >
                <p
                  className={`font-display text-3xl sm:text-4xl font-bold tracking-tight ${metric.accent}`}
                >
                  {metric.value}
                </p>
                <p className="text-xs leading-relaxed text-[#5A3E46] font-medium">
                  {metric.label}
                </p>
              </div>
            </Reveal>
          ))}
        </div>

        <p className="max-w-3xl text-xs leading-relaxed text-[#6E5159]">
          Based on our internal December 19, 2026 review. These numbers reflect the version we tested and don&apos;t guarantee perfect results on every real-world message.
        </p>
      </div>
    </section>
  );
}
