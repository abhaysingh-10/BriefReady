import { describe, expect, it } from "vitest";
import {
  analyze,
  buildBrief,
  buildBriefFallbackSummary,
  buildStructuredBriefFields,
  computeBriefSignature,
  computeRemovedBriefItems,
  updateBriefFieldValue,
  validateAiSummaryResponse,
} from "../index";
import type { BriefField } from "../types";
import {
  buildSummaryUserMessage,
  cleanAndValidateSummaryOutput,
  normalizeSummarizeFields,
} from "../../../api/summarize";

const MARKETING_HYPE_RE =
  /\b(?:cutting-edge|seamless|modern digital solution|elevate|empower|revolutionize|world-class|game-changer)\b/i;

function makeBrief(
  overrides: Partial<Record<BriefField["key"], Partial<BriefField>>>
): BriefField[] {
  const base = buildBrief([]);
  return base.map((field) => ({
    ...field,
    ...(overrides[field.key] ?? {}),
  }));
}

type GeneralizationCase = {
  id: string;
  description: string;
  fields: BriefField[];
  expectedSubstrings: string[];
  forbiddenSubstrings?: string[];
  expectApproximateOrUncertain?: boolean;
  expectConflictMention?: boolean;
};

const TWENTY_PROJECT_CASES: GeneralizationCase[] = [
  {
    id: "01-dental-clinic",
    description: "Dental clinic website with mixed details",
    fields: makeBrief({
      deliverable: { value: "Dental clinic website", isConfirmed: true },
      scope: { value: "Approximately 5 pages", isConfirmed: false },
      feature: { value: "Contact form, appointment booking", isConfirmed: true },
      exclusion: { value: "No blog", isConfirmed: true },
      content: { value: "Client will provide photos and clinic text", isConfirmed: true },
      budget: { value: "Around ₹25,000", isConfirmed: false },
    }),
    expectedSubstrings: ["dental clinic website", "5-page", "contact form", "appointment booking", "excluded", "₹25,000"],
    expectApproximateOrUncertain: true,
  },
  {
    id: "02-bakery-website",
    description: "Local bakery website with menu and WhatsApp",
    fields: makeBrief({
      deliverable: { value: "Bakery website", isConfirmed: true },
      scope: { value: "4 pages", isConfirmed: true },
      feature: { value: "Menu gallery, WhatsApp button", isConfirmed: true },
      deadline: { value: "15 February", isConfirmed: true },
      budget: { value: "₹18,000", isConfirmed: true },
    }),
    expectedSubstrings: ["4-page", "bakery website", "menu gallery", "WhatsApp button", "₹18,000", "15 February"],
  },
  {
    id: "03-ecommerce-website",
    description: "E-commerce website with cart, checkout, and search",
    fields: makeBrief({
      deliverable: { value: "E-commerce store", isConfirmed: true },
      scope: { value: "15 pages", isConfirmed: true },
      feature: { value: "Shopping cart, payment gateway, product search", isConfirmed: true },
      technology: { value: "Shopify", isConfirmed: true },
      content: { value: "Client will supply product photos and descriptions", isConfirmed: true },
      budget: { value: "₹1,50,000", isConfirmed: true },
      deadline: { value: "15 March 2027", isConfirmed: true },
    }),
    expectedSubstrings: ["15-page", "e-commerce store", "Shopify", "shopping cart", "payment gateway", "₹1,50,000"],
  },
  {
    id: "04-mobile-application",
    description: "Cross-platform mobile app",
    fields: makeBrief({
      deliverable: { value: "Mobile app", isConfirmed: true },
      scope: { value: "12 screens", isConfirmed: true },
      technology: { value: "Flutter", isConfirmed: true },
      feature: { value: "User login, push notifications, dark mode", isConfirmed: true },
      budget: { value: "$6,500", isConfirmed: true },
    }),
    expectedSubstrings: ["12-screen", "mobile app", "Flutter", "user login", "push notifications", "$6,500"],
  },
  {
    id: "05-portfolio-website",
    description: "Architect portfolio website",
    fields: makeBrief({
      deliverable: { value: "Portfolio website", isConfirmed: true },
      scope: { value: "6 pages", isConfirmed: true },
      feature: { value: "Project gallery, contact form", isConfirmed: true },
      exclusion: { value: "No e-commerce store", isConfirmed: true },
      revisions: { value: "2 rounds", isConfirmed: true },
    }),
    expectedSubstrings: ["6-page", "portfolio website", "project gallery", "excluded", "2 rounds"],
  },
  {
    id: "06-business-management-system",
    description: "Internal inventory and staff business management system",
    fields: makeBrief({
      deliverable: { value: "Business management system", isConfirmed: true },
      scope: { value: "8 modules", isConfirmed: true },
      feature: { value: "Role-based access, inventory tracking, CSV export", isConfirmed: true },
      technology: { value: "PostgreSQL and React", isConfirmed: true },
      hosting: { value: "AWS", isConfirmed: true },
      budget: { value: "$12,000", isConfirmed: true },
    }),
    expectedSubstrings: ["business management system", "8 modules", "PostgreSQL", "inventory tracking", "AWS", "$12,000"],
  },
  {
    id: "07-landing-page",
    description: "SaaS product launch landing page",
    fields: makeBrief({
      deliverable: { value: "Landing page", isConfirmed: true },
      scope: { value: "5 sections", isConfirmed: true },
      feature: { value: "Waitlist signup form, pricing table", isConfirmed: true },
      technology: { value: "Webflow", isConfirmed: true },
      deadline: { value: "10 April", isConfirmed: true },
    }),
    expectedSubstrings: ["5-section", "landing page", "Webflow", "waitlist signup form", "10 April"],
  },
  {
    id: "08-restaurant-ordering",
    description: "Restaurant online ordering platform",
    fields: makeBrief({
      deliverable: { value: "Restaurant ordering platform", isConfirmed: true },
      feature: { value: "Online ordering, multi-language support, payment gateway", isConfirmed: true },
      hosting: { value: "Cloudflare", isConfirmed: true },
      definition_of_done: { value: "Mobile speed check passed", isConfirmed: true },
      revisions: { value: "Unlimited revisions", isConfirmed: true },
    }),
    expectedSubstrings: ["restaurant ordering platform", "online ordering", "multi-language support", "Cloudflare"],
  },
  {
    id: "09-booking-application",
    description: "Salon appointment booking web application",
    fields: makeBrief({
      deliverable: { value: "Booking web app", isConfirmed: true },
      feature: { value: "Calendar slot selection, SMS reminders, deposit payments", isConfirmed: true },
      budget: { value: "Deposit £500; total £2,500", isConfirmed: true },
      deadline: { value: "30 May", isConfirmed: true },
    }),
    expectedSubstrings: ["booking web app", "calendar slot selection", "deposit £500; total £2,500", "30 May"],
  },
  {
    id: "10-educational-platform",
    description: "Online course and quiz educational platform",
    fields: makeBrief({
      deliverable: { value: "Educational platform", isConfirmed: true },
      scope: { value: "20 screens", isConfirmed: true },
      feature: { value: "Video lessons, student quizzes, progress dashboard", isConfirmed: true },
      content: { value: "Client will provide course videos and quiz questions", isConfirmed: true },
      exclusion: { value: "No live chat", isConfirmed: true },
    }),
    expectedSubstrings: ["20-screen", "educational platform", "video lessons", "student quizzes", "live chat", "excluded"],
  },
  {
    id: "11-multi-feature-website",
    description: "Website with 5 confirmed features",
    fields: makeBrief({
      deliverable: { value: "Website", isConfirmed: true },
      scope: { value: "10 pages", isConfirmed: true },
      feature: {
        value: "Contact form, blog, gallery, reviews, newsletter signup",
        isConfirmed: true,
      },
      budget: { value: "$3,000", isConfirmed: true },
    }),
    expectedSubstrings: ["10-page", "website", "contact form", "blog", "gallery", "reviews", "newsletter signup", "$3,000"],
  },
  {
    id: "12-approximate-budget",
    description: "Project with approximate budget range",
    fields: makeBrief({
      deliverable: { value: "Brand identity", isConfirmed: true },
      scope: { value: "3 logo concepts", isConfirmed: true },
      budget: { value: "Around $800 - $1,000", isConfirmed: false },
    }),
    expectedSubstrings: ["brand identity", "3 logo concepts", "$800 - $1,000"],
    expectApproximateOrUncertain: true,
  },
  {
    id: "13-conditional-requirements",
    description: "Project with conditional optional features and timeframe",
    fields: makeBrief({
      deliverable: { value: "Website", isConfirmed: true },
      feature: { value: "Maybe customer portal if budget allows", isConfirmed: false },
      deadline: { value: "Tentatively Q3", isConfirmed: false },
    }),
    expectedSubstrings: ["website", "customer portal", "Q3"],
    expectApproximateOrUncertain: true,
  },
  {
    id: "14-explicit-exclusions",
    description: "Project highlighting explicit exclusions",
    fields: makeBrief({
      deliverable: { value: "Brochure website", isConfirmed: true },
      feature: { value: "Contact form", isConfirmed: true },
      exclusion: { value: "No login, no blog, no online shop", isConfirmed: true },
    }),
    expectedSubstrings: ["brochure website", "contact form", "login", "blog", "online shop", "excluded"],
  },
  {
    id: "15-conflicting-requirements",
    description: "Project with conflicting scope counts",
    fields: makeBrief({
      deliverable: { value: "Website", isConfirmed: true },
      scope: {
        value: "To be confirmed",
        isConfirmed: false,
        conflictNote: 'Client gave conflicting details: "5 page" and "12 pages"',
      },
      budget: { value: "₹45,000", isConfirmed: true },
    }),
    expectedSubstrings: ["website", "₹45,000", "conflicting"],
    forbiddenSubstrings: ["5 page", "12 pages"],
    expectConflictMention: true,
  },
  {
    id: "16-few-confirmed-details",
    description: "Minimal project with only 3 details",
    fields: makeBrief({
      deliverable: { value: "Logo", isConfirmed: true },
      scope: { value: "2 concepts", isConfirmed: true },
      budget: { value: "$400", isConfirmed: true },
    }),
    expectedSubstrings: ["logo", "2 concepts", "$400"],
  },
  {
    id: "17-many-confirmed-details",
    description: "Comprehensive project with 10 confirmed details",
    fields: makeBrief({
      deliverable: { value: "Web application", isConfirmed: true },
      scope: { value: "14 screens", isConfirmed: true },
      feature: { value: "Authentication, billing, analytics dashboard", isConfirmed: true },
      deadline: { value: "1 August 2027", isConfirmed: true },
      budget: { value: "$15,000", isConfirmed: true },
      content: { value: "Client will provide brand copy and SVG icons", isConfirmed: true },
      design: { value: "Provided Figma file", isConfirmed: true },
      technology: { value: "Next.js and Supabase", isConfirmed: true },
      hosting: { value: "Vercel", isConfirmed: true },
      revisions: { value: "3 revision rounds", isConfirmed: true },
      definition_of_done: { value: "All E2E tests pass in staging", isConfirmed: true },
      exclusion: { value: "No mobile native app", isConfirmed: true },
    }),
    expectedSubstrings: [
      "14-screen",
      "web application",
      "Next.js and Supabase",
      "authentication",
      "Vercel",
      "$15,000",
      "1 August 2027",
      "mobile native app",
    ],
  },
  {
    id: "18-unusual-terminology",
    description: "Non-web HubSpot CRM & HVAC workflow migration",
    fields: makeBrief({
      deliverable: { value: "HubSpot CRM migration", isConfirmed: true },
      scope: { value: "3 automated email workflows", isConfirmed: true },
      feature: { value: "Lead scoring, pipeline tagging", isConfirmed: true },
      deadline: { value: "15 March", isConfirmed: true },
      budget: { value: "$2,500", isConfirmed: true },
    }),
    expectedSubstrings: ["HubSpot CRM migration", "3 automated email workflows", "lead scoring", "pipeline tagging", "$2,500"],
  },
  {
    id: "19-several-unresolved-fields",
    description: "Project with mostly unclear/missing details",
    fields: makeBrief({
      deliverable: { value: "Podcast editing package", isConfirmed: true },
      scope: {
        value: "To be confirmed",
        isConfirmed: false,
        unclearHints: ['Client wrote "around 8 episodes"'],
      },
      deadline: {
        value: "To be confirmed",
        isConfirmed: false,
        unclearHints: ['Client wrote "next month"'],
      },
      budget: { value: "To be confirmed", isConfirmed: false },
    }),
    expectedSubstrings: ["podcast editing package", "8 episodes", "next month", "budget"],
    expectApproximateOrUncertain: true,
  },
  {
    id: "20-edited-after-initial",
    description: "Brief fields edited after initial extraction",
    fields: (() => {
      const initial = buildBrief(
        analyze(
          "Need a 5 page website with contact form and appointment booking. Budget is ₹25,000."
        ).findings
      );
      return initial.map((f) => {
        if (f.key === "scope") return updateBriefFieldValue(f, "12 pages");
        if (f.key === "feature") return updateBriefFieldValue(f, "Contact form");
        if (f.key === "budget") return updateBriefFieldValue(f, "₹40,000");
        return f;
      });
    })(),
    expectedSubstrings: ["12-page", "website", "contact form", "₹40,000"],
    forbiddenSubstrings: ["5-page", "5 page", "appointment booking", "₹25,000"],
  },
];

describe("Generalized Dynamic Project Summary (20+ Project Scenarios)", () => {
  it.each(TWENTY_PROJECT_CASES)(
    "generates accurate, non-marketing, Brief-faithful overview for $id ($description)",
    (tc) => {
      const structured = buildStructuredBriefFields(tc.fields);
      const summary = buildBriefFallbackSummary(structured);

      expect(summary.length).toBeGreaterThan(20);
      expect(MARKETING_HYPE_RE.test(summary)).toBe(false);
      expect(summary).not.toContain("Confirmed so far:");

      const lower = summary.toLowerCase();
      for (const expected of tc.expectedSubstrings) {
        expect(lower, `Expected "${expected}" in summary: ${summary}`).toContain(
          expected.toLowerCase()
        );
      }

      for (const forbidden of tc.forbiddenSubstrings ?? []) {
        expect(lower, `Did not expect "${forbidden}" in summary: ${summary}`).not.toContain(
          forbidden.toLowerCase()
        );
      }

      if (tc.expectApproximateOrUncertain) {
        expect(
          /\b(?:approx|around|estimated|tentative|confirmation|clarification|maybe|if\b)/i.test(
            summary
          ),
          `Expected uncertainty wording in summary: ${summary}`
        ).toBe(true);
      }

      if (tc.expectConflictMention) {
        expect(
          /\bconflicting\b/i.test(summary),
          `Expected conflict mention in summary: ${summary}`
        ).toBe(true);
      }
    }
  );

  it("adapts summary length naturally to available information (sparse vs detailed)", () => {
    const sparse = buildBriefFallbackSummary(
      buildStructuredBriefFields(TWENTY_PROJECT_CASES[15].fields)
    );
    const detailed = buildBriefFallbackSummary(
      buildStructuredBriefFields(TWENTY_PROJECT_CASES[16].fields)
    );
    expect(sparse.length).toBeLessThan(detailed.length);
  });

  it("handles completely empty / unconfirmed brief cleanly", () => {
    const emptyBrief = buildBrief([]);
    const summary = buildBriefFallbackSummary(buildStructuredBriefFields(emptyBrief));
    expect(summary).toContain("No project details have been confirmed yet");
  });
});

describe("Dynamic Brief Field Edits & Status Transitions", () => {
  it("updates isConfirmed when answering, editing, clearing, or making fields uncertain/conflicting", () => {
    const initial = buildBrief(
      analyze("I need a website with contact form and appointment booking.").findings
    );

    const budgetField = initial.find((f) => f.key === "budget")!;
    expect(budgetField.isConfirmed).toBe(false);

    // 1. Answer previously unanswered field
    const answeredBudget = updateBriefFieldValue(budgetField, "₹25,000");
    expect(answeredBudget.isConfirmed).toBe(true);

    // 2. Change confirmed field to approximate/unclear
    const approxBudget = updateBriefFieldValue(answeredBudget, "Around ₹25,000");
    expect(approxBudget.isConfirmed).toBe(false);

    // 3. Change field to conflict
    const conflictBudget = updateBriefFieldValue(
      answeredBudget,
      "₹25,000 vs ₹50,000 conflict"
    );
    expect(conflictBudget.isConfirmed).toBe(false);

    // 4. Resolve conflict back to confirmed
    const resolvedBudget = updateBriefFieldValue(conflictBudget, "₹35,000");
    expect(resolvedBudget.isConfirmed).toBe(true);

    // 5. Remove/clear field
    const clearedBudget = updateBriefFieldValue(resolvedBudget, "");
    expect(clearedBudget.isConfirmed).toBe(false);
  });

  it("removes deleted features immediately and records them in removedItems", () => {
    const initial = buildBrief(
      analyze(
        "Need a 5 page website with contact form and appointment booking. Budget is ₹25,000."
      ).findings
    );
    const editedKeys = new Set<BriefField["key"]>(["feature"]);
    const updated = initial.map((f) =>
      f.key === "feature" ? updateBriefFieldValue(f, "Contact form") : f
    );

    const removed = computeRemovedBriefItems(initial, updated);
    expect(removed).toContain("Appointment booking");

    const structured = buildStructuredBriefFields(updated, { editedKeys });
    const summary = buildBriefFallbackSummary(structured);
    expect(summary.toLowerCase()).toContain("contact form");
    expect(summary.toLowerCase()).not.toContain("appointment booking");
  });

  it("resolves a conflicted Brief field and includes the resolved value in summary", () => {
    const res = analyze("I need a 5 page website. Actually make it 12 pages.");
    const initial = buildBrief(res.findings);

    const initialStructured = buildStructuredBriefFields(initial, {
      findings: res.findings,
    });
    const initialSummary = buildBriefFallbackSummary(initialStructured);
    expect(initialSummary.toLowerCase()).toContain("conflicting");
    expect(initialSummary).not.toContain("12-page");

    const editedKeys = new Set<BriefField["key"]>(["scope"]);
    const resolved = initial.map((f) =>
      f.key === "scope" ? updateBriefFieldValue(f, "12 pages") : f
    );

    const resolvedStructured = buildStructuredBriefFields(resolved, {
      findings: res.findings,
      editedKeys,
    });
    const resolvedSummary = buildBriefFallbackSummary(resolvedStructured);
    expect(resolvedSummary).toContain("12-page website");
    expect(resolvedSummary.toLowerCase()).not.toContain("conflicting");
  });

  it("treats identical Brief states as identical signatures (prevents redundant regeneration)", () => {
    const brief = buildBrief(analyze("Need a 5 page website.").findings);
    const s1 = computeBriefSignature(buildStructuredBriefFields(brief));
    const s2 = computeBriefSignature(
      buildStructuredBriefFields(
        brief.map((f) => (f.key === "scope" ? { ...f, value: " 5 pages " } : f))
      )
    );
    expect(s1).toBe(s2);
  });
});

describe("AI Summarize Contract, Prompt Builder & Response Validation", () => {
  it("passes structured Brief fields with statuses/qualifiers and forbids removed items", () => {
    const fields = makeBrief({
      deliverable: { value: "Bakery website", isConfirmed: true },
      scope: { value: "Approximately 6 pages", isConfirmed: false },
      budget: {
        value: "To be confirmed",
        isConfirmed: false,
        conflictNote: 'Client gave conflicting details: "₹20,000" and "₹50,000"',
      },
    });
    const structured = buildStructuredBriefFields(fields);
    const { hasMeaningfulInput, userMessage } = buildSummaryUserMessage({
      fields: structured,
      removedItems: ["Appointment booking"],
      supportingContext: "Hi, we run a neighborhood bakery in Pune.",
    });

    expect(hasMeaningfulInput).toBe(true);
    expect(userMessage).toContain("CURRENT_BRIEF_FIELDS");
    expect(userMessage).toContain("Bakery website");
    expect(userMessage).toContain('"isApproximate": true');
    expect(userMessage).toContain('"status": "conflict"');
    expect(userMessage).toContain("REMOVED_OR_SUPERSEDED_ITEMS");
    expect(userMessage).toContain("Appointment booking");
    expect(userMessage).toContain("SUPPORTING_CLIENT_MESSAGE");
  });

  it("normalizes legacy { label, value, isConfirmed } requests cleanly", () => {
    const normalized = normalizeSummarizeFields([
      { label: "Deliverable", value: "Mobile app", isConfirmed: true },
      { label: "Budget", value: "To be confirmed", isConfirmed: false },
    ]);
    expect(normalized[0].status).toBe("confirmed");
    expect(normalized[0].answered).toBe(true);
    expect(normalized[1].status).toBe("missing");
    expect(normalized[1].answered).toBe(false);
  });

  it("validates AI output and rejects reintroduced removed items or invalid formatting", () => {
    const payload = {
      fields: buildStructuredBriefFields(
        makeBrief({
          deliverable: { value: "Website", isConfirmed: true },
          feature: { value: "Contact form", isConfirmed: true },
        })
      ),
      removedItems: ["Appointment booking"],
    };

    const ok = validateAiSummaryResponse(
      '"Project summary: The project involves developing a website featuring a contact form."',
      payload
    );
    expect(ok.valid).toBe(true);
    expect(ok.cleaned).toBe(
      "The project involves developing a website featuring a contact form."
    );

    const leaked = validateAiSummaryResponse(
      "The project involves developing a website with a contact form and appointment booking.",
      payload
    );
    expect(leaked.valid).toBe(false);

    expect(() =>
      cleanAndValidateSummaryOutput("- Website\n- Contact form", [])
    ).toThrow();
  });
});
