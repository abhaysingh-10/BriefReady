import { describe, expect, it } from "vitest";
import { analyze } from "../analyze";
import { buildAnalyzeResultFromAi } from "../aiAdapter";
import { buildBrief, buildQuestions } from "../generators";
import { isContradictionFinding, isPresentFinding } from "../types";

describe("Phase C: Rule-Engine Precision & Coverage Hardening", () => {
  describe("C.1: Optionality & priority markers", () => {
    it("marks optional/nice-to-have/phase-2 items Unclear while keeping firm items Confirmed", () => {
      const text =
        "Build a website. Dark mode would be nice. Blog is optional. Ideally React. Phase 2 mobile app. Stretch goal gallery. If budget allows, booking.";
      const res = analyze(text);

      expect(res.findings.find((f) => f.category === "deliverable")?.label).toBe("confirmed");

      const features = res.findings.filter(
        (f) => f.category === "feature" && f.label !== "missing"
      );
      expect(features.length).toBeGreaterThanOrEqual(3);
      for (const feat of features) {
        expect(feat.label).toBe("unclear");
      }

      const tech = res.findings.find((f) => f.category === "technology");
      expect(tech?.label).toBe("unclear");

      // Negative: firm statement stays Confirmed
      const firm = analyze("Build a website with dark mode and booking.");
      expect(
        firm.findings.filter((f) => f.label === "confirmed" && f.category === "feature")
      ).toHaveLength(2);
    });
  });

  describe("C.2: Questions & hypotheticals vs polite requests", () => {
    it("marks exploratory questions/hypotheticals Unclear without breaking polite requests", () => {
      const q = analyze(
        "Is it possible to add payment? Do you also support React? Can it have dark mode? What if users post reviews?"
      );
      expect(q.findings.some((f) => f.label === "confirmed" && f.category === "feature")).toBe(
        false
      );
      expect(q.findings.some((f) => f.label === "confirmed" && f.category === "technology")).toBe(
        false
      );

      // Negative: plain polite request stays Confirmed
      const polite = analyze("Could you build a 5-page website by 20 January?");
      expect(polite.findings.find((f) => f.category === "deliverable")?.label).toBe(
        "confirmed"
      );
      expect(polite.findings.find((f) => f.category === "scope")?.label).toBe("confirmed");
      expect(polite.findings.find((f) => f.category === "deadline")?.label).toBe(
        "confirmed"
      );
    });
  });

  describe("C.3: Existing-state & third-party context", () => {
    it("does not emit Confirmed technology or features from old-site or competitor descriptions", () => {
      const res = analyze(
        "Our old site was on WordPress. Currently we use Shopify. My previous developer built a blog. Competitor has booking."
      );
      expect(res.findings.filter((f) => f.label === "confirmed")).toHaveLength(0);

      // Negative: positive project request confirms technology
      const active = analyze("Build a website using WordPress with booking.");
      expect(active.findings.find((f) => f.category === "technology")?.label).toBe("confirmed");
    });
  });

  describe("C.4 & C.5: Postfix negation & NON_EXCLUSION safety", () => {
    it("flips postfix and extended negations to exclusion", () => {
      const res = analyze(
        "Build a website. Login is not required. Blog is out of scope. Leave out gallery. Forget hosting. We won't need chat."
      );
      expect(
        res.findings.some((f) => f.label === "confirmed" && f.category === "feature")
      ).toBe(false);
      expect(res.findings.some((f) => f.category === "exclusion")).toBe(true);
    });

    it("never treats 'no later than', 'not only ... but also', 'no more than', or 'no need to worry' as exclusions", () => {
      const res = analyze(
        "Website with not only a blog but also a contact form, no later than 20 January, no more than 5 pages, no need to worry."
      );
      expect(res.findings.filter((f) => f.category === "exclusion")).toHaveLength(0);
      expect(res.findings.find((f) => f.category === "deadline")?.label).toBe("confirmed");
      expect(
        res.findings.filter((f) => f.label === "confirmed" && f.category === "feature").length
      ).toBeGreaterThanOrEqual(2);
      expect(res.findings.find((f) => f.category === "scope")?.label).toBe("unclear");
    });
  });

  describe("C.6 & C.7: Scope/number/date/budget formats & rates", () => {
    it("extracts -pager, multi-page, >20 number words, Indian/compact budgets, and dates", () => {
      const scopeRes = analyze("Need a five-pager and a twenty five screens dashboard, not multi-page.");
      expect(
        scopeRes.findings.some((f) => f.category === "scope" && f.label === "confirmed" && f.value === "5 pages")
      ).toBe(true);
      expect(
        scopeRes.findings.some((f) => f.category === "scope" && f.label === "confirmed" && f.value === "25 screens")
      ).toBe(true);
      expect(
        scopeRes.findings.some(
          (f) => f.category === "scope" && f.label === "unclear" && isPresentFinding(f) && /multi-page/i.test(f.quote)
        )
      ).toBe(true);

      expect(analyze("Budget is ₹15,000/-.").findings.find((f) => f.category === "budget")?.label).toBe("confirmed");
      expect(analyze("Budget is Rs15000.").findings.find((f) => f.category === "budget")?.label).toBe("confirmed");
      const lakhShort = analyze("Budget is 1.5L.").findings.find((f) => f.category === "budget");
      expect(lakhShort?.label).toBe("confirmed");
      expect(lakhShort && isPresentFinding(lakhShort) ? lakhShort.value : undefined).toBe("1.5 lakh");
      expect(analyze("Budget is Rs 2 lacs.").findings.find((f) => f.category === "budget")?.label).toBe("confirmed");
      expect(analyze("Budget is 15K INR.").findings.find((f) => f.category === "budget")?.label).toBe("confirmed");

      expect(analyze("Due 20th Jan'27.").findings.find((f) => f.category === "deadline")?.label).toBe("confirmed");
      expect(analyze("Due Jan-20.").findings.find((f) => f.category === "deadline")?.label).toBe("confirmed");
      expect(analyze("Due 1st of March.").findings.find((f) => f.category === "deadline")?.label).toBe("confirmed");
      expect(analyze("Due 05/06/2027.").findings.find((f) => f.category === "deadline")?.label).toBe("unclear");
      expect(analyze("Due 05/05/2027.").findings.find((f) => f.category === "deadline")?.label).toBe("confirmed");
    });

    it("tags hourly/per-unit rates and percentage advances so they never conflict with total budget", () => {
      const rateRes = analyze("Hourly rate ₹500/hour, ₹1,000 per page, 50% advance, total budget ₹30,000.");
      expect(rateRes.findings.filter(isContradictionFinding)).toHaveLength(0);
      const budgets = rateRes.findings.filter(
        (f) => f.label === "confirmed" && f.category === "budget"
      );
      expect(budgets.length).toBeGreaterThanOrEqual(3);
    });
  });

  describe("C.8, C.9, C.10: Non-project masking, typos, and intent phrasing", () => {
    it("ignores numbers/quotes inside email headers, quoted replies, signatures, phones, URLs, pins, and order IDs", () => {
      const noisy = [
        "From: alice@example.com",
        "Sent: 2027-01-05",
        "> Old budget was $999 and 10 pages.",
        "Hi team, build a 5-page website by 20 January. Call +91 98765-43210, Pin: 560001, Order #9981, ref INV-2027-01, see https://example.com/12-pages/$500.",
        "--",
        "Regards,",
        "Alice (+1 (555) 123-4567, ₹2000 test)",
      ].join("\n");

      const res = analyze(noisy);
      expect(res.guard.dropped).toHaveLength(0);
      expect(res.findings.filter(isContradictionFinding)).toHaveLength(0);
      expect(res.findings.find((f) => f.category === "scope")?.label).toBe("confirmed");
      expect(res.findings.find((f) => f.category === "budget")?.label).toBe("missing");

      for (const f of res.findings) {
        if (isPresentFinding(f)) {
          expect(noisy.slice(f.start, f.end)).toBe(f.quote);
        }
      }
    });

    it("detects light typos cleanly while preserving exact verbatim spans", () => {
      const text = "Need a webiste and landin page on shopyfy with e commerce.";
      const res = analyze(text);
      expect(res.guard.dropped).toHaveLength(0);
      expect(
        res.findings.some(
          (f) => f.label === "confirmed" && f.category === "deliverable" && f.quote === "webiste"
        )
      ).toBe(true);
      expect(
        res.findings.some(
          (f) => f.label === "confirmed" && f.category === "technology" && f.quote === "shopyfy"
        )
      ).toBe(true);
    });

    it("extracts feature intent phrasing and respects hedges", () => {
      const res = analyze(
        "Customers should be able to pay online. Let people book appointments. Users can sign in. Shoppers can add items to cart."
      );
      const confirmedFeatures = res.findings.filter(
        (f) => f.label === "confirmed" && f.category === "feature"
      );
      expect(confirmedFeatures).toHaveLength(4);

      const hedged = analyze("Maybe customers can pay online.");
      expect(hedged.findings.find((f) => f.category === "feature")?.label).toBe("unclear");
    });
  });

  describe("F2: Adjacent-scope 'later', 'phase 2', 'eventually'", () => {
    it("keeps confirmed budget and non-adjacent items intact while downgrading nearest deferred item", () => {
      const budgetRes = analyze("Budget ₹20,000, we can discuss payment terms later");
      expect(
        budgetRes.findings.find((f) => f.category === "budget")?.label
      ).toBe("confirmed");

      const splitRes = analyze("5 pages now, blog later");
      expect(splitRes.findings.find((f) => f.category === "scope")?.label).toBe("confirmed");
      expect(
        splitRes.findings.find((f) => isPresentFinding(f) && f.quote === "blog")?.label
      ).toBe("unclear");

      const contentRes = analyze("I'll send the photos later");
      const contentFinding = contentRes.findings.find((f) => f.category === "content");
      expect(contentFinding?.label).toBe("confirmed");
      if (contentFinding && isPresentFinding(contentFinding)) {
        expect(contentFinding.value).toMatch(/^Client\b/);
      }
    });

    it("detects scope conflicts in both phrasing variants across rule and mocked AI modes", () => {
      for (const text of [
        "Need 5 pages. Also the site needs 12 pages.",
        "Need 5 pages. Actually make it 12 pages.",
      ]) {
        const ruleRes = analyze(text);
        expect(
          ruleRes.findings.some((f) => isContradictionFinding(f) && f.category === "scope")
        ).toBe(true);

        const aiRes = buildAnalyzeResultFromAi(text, {
          findings: [
            { commitment: "firm", category: "scope", quote: "5 pages", value: "5 pages" },
            { commitment: "firm", category: "scope", quote: "12 pages", value: "12 pages" },
          ],
          conflicts: [],
        });
        expect(
          aiRes.findings.some((f) => isContradictionFinding(f) && f.category === "scope")
        ).toBe(true);
      }
    });
  });

  describe("F3: Optionality phrases beat vague 'nice'", () => {
    it("does not emit a design finding for 'would be nice', 'nice to have', or 'nice if'", () => {
      for (const text of [
        "Login would be nice but not mandatory",
        "Blog is nice to have",
        "Gallery would be nice if possible",
      ]) {
        const res = analyze(text);
        expect(res.findings.filter((f) => f.category === "design" && f.label !== "missing")).toHaveLength(0);
        expect(res.findings.some((f) => isPresentFinding(f) && f.label === "unclear")).toBe(true);
      }
    });

    it("still treats genuine style usage like 'a nice clean website' as design Unclear", () => {
      const res = analyze("a nice clean website");
      expect(
        res.findings.some((f) => f.label === "unclear" && f.category === "design")
      ).toBe(true);
    });
  });

  describe("F4: Compound deliverables ('app store' / 'play store')", () => {
    it("does not emit Confirmed 'App' for 'app store', flags vague vendor clause as unmatched, and keeps real 'the app'", () => {
      const appStoreRes = analyze("Please also handle the thing with the app store");
      expect(
        appStoreRes.findings.some(
          (f) => f.label === "confirmed" && f.category === "deliverable"
        )
      ).toBe(false);
      expect(appStoreRes.unmatchedClauses?.length).toBeGreaterThanOrEqual(1);

      const vendorRes = analyze("Please also handle the thing with the vendor");
      expect(vendorRes.unmatchedClauses?.map((u) => u.quote)).toContain(
        "Please also handle the thing with the vendor"
      );
      const questions = buildQuestions(vendorRes.findings, vendorRes.unmatchedClauses);
      expect(questions.some((q) => q.id.startsWith("q-unmatched-") && q.text.includes("vendor"))).toBe(
        true
      );
      const brief = buildBrief(vendorRes.findings);
      expect(brief.every((b) => b.value === "To be confirmed" && !b.isConfirmed)).toBe(true);

      const realAppRes = analyze("the app should have login");
      expect(
        realAppRes.findings.some(
          (f) => f.label === "confirmed" && f.category === "deliverable" && isPresentFinding(f) && f.value === "App"
        )
      ).toBe(true);
      expect(
        realAppRes.findings.some(
          (f) => f.label === "confirmed" && f.category === "feature" && isPresentFinding(f) && f.value === "Login"
        )
      ).toBe(true);
    });
  });

  describe("F6: Ambiguous bare 'store'/'shop' and '1.5L'/'20L' shorthand", () => {
    it("extracts bare 'store'/'shop' as deliverable Unclear cleanly and preserves 'blog' + 'store' in 'Not only ... but also ...'", () => {
      const res = analyze("Not only a blog but also a store");
      expect(res.findings.filter((f) => f.category === "exclusion")).toHaveLength(0);
      expect(
        res.findings.some(
          (f) => f.category === "deliverable" && f.label === "confirmed" && isPresentFinding(f) && f.quote === "blog"
        )
      ).toBe(true);
      expect(
        res.findings.some(
          (f) => f.category === "deliverable" && f.label === "unclear" && isPresentFinding(f) && f.quote === "store"
        )
      ).toBe(true);
    });

    it("H3: treats '1.5L'/'20L' with cost cue and no volume cue as Confirmed lakh budget (with role logic), leaving bare/volume uses out of budget", () => {
      for (const [costPhrase, expectedVal] of [
        ["budget 1.5L", "1.5 lakh"],
        ["cost is 20L", "20 lakh"],
        ["price ₹1.5L", "₹1.5 lakh"],
        ["deposit ₹1.5L for website", "Deposit ₹1.5 lakh"],
        ["total budget 2L", "Total 2 lakh"],
      ] as const) {
        const res = analyze(costPhrase);
        const budget = res.findings.find((f) => f.category === "budget");
        expect(budget?.label).toBe("confirmed");
        expect(budget && isPresentFinding(budget) ? budget.value : undefined).toBe(expectedVal);
      }

      const bottle = analyze("1.5L bottle");
      expect(bottle.findings.find((f) => f.category === "budget")?.label).toBe("missing");
      expect(bottle.unmatchedClauses?.some((u) => u.quote.includes("1.5L"))).toBe(true);

      const volumeCost = analyze("cost of 1.5L bottle");
      expect(volumeCost.findings.find((f) => f.category === "budget")?.label).toBe("missing");

      const bareUnmatched = analyze("Need 1.5L");
      expect(bareUnmatched.findings.find((f) => f.category === "budget")?.label).toBe("missing");
      expect(bareUnmatched.unmatchedClauses?.some((u) => u.quote.includes("1.5L"))).toBe(true);
    });
  });

  describe("F9: Bounded hedge scope for run-on messages", () => {
    it("confirms website and contact form in heldout-whatsapp-emoji-burst while keeping hedged items Unclear", () => {
      const msg =
        "hey bro need website asap 👍 maybe 5 pages contact form n gallery budget around 15k";
      const res = analyze(msg);

      expect(
        res.findings.find(
          (f) => f.category === "deliverable" && isPresentFinding(f) && f.quote === "website"
        )?.label
      ).toBe("confirmed");
      expect(
        res.findings.find(
          (f) => f.category === "feature" && isPresentFinding(f) && f.quote === "contact form"
        )?.label
      ).toBe("confirmed");
      expect(res.findings.find((f) => f.category === "deadline")?.label).toBe("unclear");
      expect(res.findings.find((f) => f.category === "scope")?.label).toBe("unclear");
      expect(res.findings.find((f) => f.category === "budget")?.label).not.toBe("confirmed");
    });

    it("still downgrades both items in 'Maybe 5 pages and a blog' (single attached list)", () => {
      const res = analyze("Maybe 5 pages and a blog");
      expect(res.findings.filter((f) => f.label === "confirmed")).toHaveLength(0);
      expect(res.findings.find((f) => f.category === "scope")?.label).toBe("unclear");
      expect(res.findings.find((f) => f.category === "deliverable")?.label).toBe("unclear");
    });
  });

  describe("H1: Non-request usage audit across feature, deliverable, and technology lexicons", () => {
    it("ignores commercial payment terms, conversational verbs, and freelancer-work / attached-asset mentions (must-not-flag)", () => {
      const noPayment = analyze("Budget ₹20,000, we can discuss payment terms, payment schedule, payment plan, payment milestones, and payment mode later.");
      expect(noPayment.findings.some((f) => f.category === "feature" && f.label !== "missing")).toBe(false);
      expect(noPayment.findings.find((f) => f.category === "budget")?.label).toBe("confirmed");

      // Feature lexicon ambiguous-word sweep (one must-not-flag sentence per ambiguous word)
      const nonFeatureCases: string[] = [
        "Let us chat tomorrow about the brief.",
        "Let's chat on Zoom later.",
        "Please review the draft and team reviews the draft before Friday.",
        "Let's map out the plan and mind map this week.",
        "I am in search for a designer right now.",
        "We are booking a call and booking a meeting next week.",
        "Wait, I am still ordering my thoughts.",
        "Let's have a quick appointment to discuss timelines.",
        "Here are my login details for the old site.",
        "Please register a domain first and handle the cash register.",
        "Website for our art gallery in Mumbai.",
        "Message me on WhatsApp group tomorrow.",
        "Please checkout our link before the meeting.",
      ];
      for (const sentence of nonFeatureCases) {
        const res = analyze(sentence);
        expect(
          res.findings.filter((f) => f.category === "feature" && f.label === "confirmed"),
          `False Confirmed feature in "${sentence}"`
        ).toHaveLength(0);
      }

      // Deliverable lexicon ambiguous-word sweep + freelancer reference & attached assets
      const sawPortfolio = analyze("I saw your portfolio, website, brochure and video. Love your logo.");
      expect(
        sawPortfolio.findings.filter((f) => f.category === "deliverable" && f.label !== "missing")
      ).toHaveLength(0);

      const nonDeliverableCases: string[] = [
        "Let's jump on a video call tomorrow.",
        "I manage an investment portfolio.",
        "We need to store data safely on the server.",
        "Can you check our old app in the app store?",
      ];
      for (const sentence of nonDeliverableCases) {
        const res = analyze(sentence);
        expect(
          res.findings.filter((f) => f.category === "deliverable" && f.label === "confirmed"),
          `False Confirmed deliverable in "${sentence}"`
        ).toHaveLength(0);
      }

      // Client's current/existing system never yields Confirmed deliverable
      const currentSite = analyze("Our current website is slow.");
      expect(
        currentSite.findings.filter((f) => f.category === "deliverable" && f.label === "confirmed")
      ).toHaveLength(0);

      // Attached assets stay valid Confirmed content ownership without becoming Confirmed deliverables
      const attachedAssets = analyze("Attached logo and photos for the website.");
      expect(
        attachedAssets.findings.some(
          (f) => f.category === "deliverable" && f.label === "confirmed" && isPresentFinding(f) && /logo/i.test(f.quote)
        )
      ).toBe(false);
      expect(attachedAssets.findings.find((f) => f.category === "content")?.label).toBe("confirmed");
      expect(attachedAssets.findings.find((f) => f.category === "deliverable")?.label).toBe("confirmed");

      // Technology lexicon ambiguous-word sweep
      const nonTechCases: string[] = [
        "How users react to the new layout matters most.",
        "Each node in the graph connects cleanly.",
        "We want a sharp angular design with clean corners.",
        "From my point of vue that looks reasonable.",
      ];
      for (const sentence of nonTechCases) {
        const res = analyze(sentence);
        expect(
          res.findings.filter((f) => f.category === "technology" && f.label === "confirmed"),
          `False Confirmed technology in "${sentence}"`
        ).toHaveLength(0);
      }
    });

    it("keeps genuine feature, deliverable, technology, and content requests Confirmed (positive controls)", () => {
      const res = analyze(
        "I saw your portfolio and now we need a website built in React with live chat, payment gateway, online ordering, map, search, appointment booking, login, gallery, and reviews. I've attached photos and copy."
      );
      expect(res.findings.find((f) => f.category === "deliverable")?.label).toBe("confirmed");
      expect(res.findings.find((f) => f.category === "technology")?.label).toBe("confirmed");
      expect(res.findings.find((f) => f.category === "content")?.label).toBe("confirmed");
      const featVals = res.findings
        .filter(isPresentFinding)
        .filter((f) => f.category === "feature" && f.label === "confirmed")
        .map((f) => f.value);
      expect(featVals).toEqual(
        expect.arrayContaining([
          "Chat",
          "Payment",
          "Ordering",
          "Map",
          "Search",
          "Appointment booking",
          "Login",
          "Gallery",
          "Reviews",
        ])
      );
    });
  });

  describe("H4: Provider + hosting/domain longest-span consolidation", () => {
    it("merges 'Vercel hosting' and 'GoDaddy domain' into one Confirmed hosting finding and asks no hosting question", () => {
      const vercel = analyze("Need a website with Vercel hosting.");
      const hostingFindings = vercel.findings
        .filter(isPresentFinding)
        .filter((f) => f.category === "hosting");
      expect(hostingFindings).toHaveLength(1);
      expect(hostingFindings[0].label).toBe("confirmed");
      expect(hostingFindings[0].quote).toBe("Vercel hosting");
      expect(hostingFindings[0].value).toBe("Vercel");

      const qs = buildQuestions(vercel.findings, vercel.unmatchedClauses);
      expect(qs.some((q) => q.category === "hosting")).toBe(false);

      const godaddy = analyze("Website using GoDaddy domain.");
      const gdHosting = godaddy.findings
        .filter(isPresentFinding)
        .filter((f) => f.category === "hosting");
      expect(gdHosting).toHaveLength(1);
      expect(gdHosting[0].label).toBe("confirmed");
      expect(gdHosting[0].quote).toBe("GoDaddy domain");
      expect(gdHosting[0].value).toBe("GoDaddy");
      expect(
        buildQuestions(godaddy.findings, godaddy.unmatchedClauses).some((q) => q.category === "hosting")
      ).toBe(false);

      // Bare hosting without provider still produces Unclear hosting and asks a hosting question
      const bareHosting = analyze("Need a website and hosting.");
      expect(bareHosting.findings.find((f) => f.category === "hosting")?.label).toBe("unclear");
      expect(
        buildQuestions(bareHosting.findings, bareHosting.unmatchedClauses).some(
          (q) => q.category === "hosting"
        )
      ).toBe(true);
    });
  });
});
