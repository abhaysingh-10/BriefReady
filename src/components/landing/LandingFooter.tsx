import { useState } from "react";
import { BrandLogo } from "@/components/BrandLogo";
import { useReducedMotion } from "@/lib/useReducedMotion";
import { PrivacyPolicyModal } from "./PrivacyPolicyModal";

const PRODUCT_LINKS = [
  { label: "Analyze a message", href: "#analyzer" },
  { label: "The Problem", href: "#problem" },
  { label: "How It Works", href: "#how-it-works" },
  { label: "Classification", href: "#labels" },
] as const;

const TRUST_LINKS = [
  { label: "Evidence Guard", href: "#guard" },
  { label: "Reliability", href: "#reliability" },
  { label: "Privacy", href: "#privacy" },
] as const;

export function LandingFooter() {
  const reducedMotion = useReducedMotion();
  const [policyOpen, setPolicyOpen] = useState(false);
  const year = new Date().getFullYear();

  const handleScrollTop = () => {
    window.scrollTo({
      top: 0,
      behavior: reducedMotion ? "auto" : "smooth",
    });
  };

  return (
    <footer className="border-t border-[#A65F70]/45 bg-[#F7EEE5] text-[#221216]">
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          {/* Brand */}
          <div className="md:col-span-6 space-y-3">
            <a
              href="#analyzer"
              onClick={(e) => {
                e.preventDefault();
                handleScrollTop();
              }}
              className="inline-flex items-center gap-2.5 font-display text-lg font-bold tracking-tight text-[#713B4B] rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]"
            >
              <BrandLogo />
              <span>BriefReady</span>
            </a>
            <p className="max-w-sm text-xs leading-relaxed text-[#221216]/90">
              Turn messy client conversations into verified project briefs, clear checklists, and focused follow-up questions.
            </p>
            <p className="max-w-sm text-[11px] leading-relaxed text-[#4A2B34]">
              Document parsing runs in your browser. When AI analysis is used, message text is routed securely through our server to Groq.
            </p>
          </div>

          {/* Product links */}
          <nav
            aria-label="Footer product links"
            className="md:col-span-3 space-y-3"
          >
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-[#713B4B]">
              Product
            </h3>
            <ul className="space-y-2 text-xs font-medium">
              {PRODUCT_LINKS.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    className="text-[#221216] hover:text-[#713B4B] hover:underline transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </nav>

          {/* Trust links */}
          <nav
            aria-label="Footer trust links"
            className="md:col-span-3 space-y-3"
          >
            <h3 className="font-mono text-[11px] font-semibold uppercase tracking-[0.1em] text-[#713B4B]">
              Trust &amp; Safety
            </h3>
            <ul className="space-y-2 text-xs font-medium">
              {TRUST_LINKS.map((link) => (
                <li key={link.href}>
                  <a
                    href={link.href}
                    className="text-[#221216] hover:text-[#713B4B] hover:underline transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]"
                  >
                    {link.label}
                  </a>
                </li>
              ))}
              <li>
                <button
                  type="button"
                  onClick={() => setPolicyOpen(true)}
                  className="text-[#221216] hover:text-[#713B4B] hover:underline transition-colors cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B]"
                >
                  Privacy Policy
                </button>
              </li>
            </ul>
          </nav>
        </div>

        {/* Bottom copyright bar */}
        <div className="mt-10 flex flex-col gap-1.5 border-t border-[#A65F70]/35 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs font-semibold text-[#221216]">
            &copy; {year} BriefReady. All rights reserved.
          </p>
          <p className="text-[11px] text-[#4A2B34]">
            Labels are suggestions &mdash; please review generated briefs and questions against the original client message.
          </p>
        </div>
      </div>

      <PrivacyPolicyModal
        open={policyOpen}
        onClose={() => setPolicyOpen(false)}
      />
    </footer>
  );
}
