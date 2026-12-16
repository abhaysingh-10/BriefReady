import type { Category, Label } from "./types";

export type SampleExpectation = {
  category: Category;
  label: Label;
  quoteSubstr?: string;
};

export type SampleRequest = {
  id: string;
  title: string;
  kind:
    | "vague"
    | "detailed"
    | "hedged"
    | "negated"
    | "relative_date"
    | "non_web"
    | "empty_ish"
    | "nonsense"
    | "contradiction"
    | "check";
  text: string;
  expected: SampleExpectation[];
  forbiddenConfirmedCategories?: Category[];
  expectNoDetailsFound?: boolean;
};

export const SAMPLE_REQUESTS: SampleRequest[] = [
  {
    id: "vague-one-liner",
    title: "Very vague one-liner",
    kind: "vague",
    text: "Build a modern website quickly.",
    expected: [
      { category: "deliverable", label: "confirmed", quoteSubstr: "website" },
      { category: "design", label: "unclear", quoteSubstr: "modern" },
      { category: "deadline", label: "unclear", quoteSubstr: "quickly" },
      { category: "budget", label: "missing" },
      { category: "hosting", label: "missing" },
      { category: "content", label: "missing" },
      { category: "scope", label: "missing" },
    ],
    forbiddenConfirmedCategories: ["design", "deadline", "budget", "scope"],
  },
  {
    id: "hedged-pages-and-blog",
    title: "Hedged scope and feature",
    kind: "hedged",
    text: "Need a website with about 5 pages and maybe a blog.",
    expected: [
      { category: "deliverable", label: "confirmed", quoteSubstr: "website" },
      { category: "scope", label: "unclear", quoteSubstr: "5 pages" },
      { category: "feature", label: "unclear", quoteSubstr: "blog" },
    ],
    forbiddenConfirmedCategories: ["scope", "feature"],
  },
  {
    id: "negated-blog-and-login",
    title: "Explicit exclusions",
    kind: "negated",
    text: "I want a 5-page website with a contact form, no blog and without login.",
    expected: [
      { category: "deliverable", label: "confirmed", quoteSubstr: "website" },
      { category: "scope", label: "confirmed", quoteSubstr: "5-page" },
      { category: "feature", label: "confirmed", quoteSubstr: "contact form" },
      { category: "exclusion", label: "confirmed", quoteSubstr: "no blog" },
      { category: "exclusion", label: "confirmed", quoteSubstr: "without login" },
    ],
  },
  {
    id: "relative-vs-absolute-dates",
    title: "Relative deadline vs absolute deadline",
    kind: "relative_date",
    text: "Can you build a landing page by Friday? Wait, let's target by 20 January instead.",
    expected: [
      { category: "deliverable", label: "confirmed", quoteSubstr: "landing page" },
      { category: "deadline", label: "unclear", quoteSubstr: "by Friday" },
      { category: "deadline", label: "confirmed", quoteSubstr: "by 20 January" },
    ],
  },
  {
    id: "detailed-ecommerce",
    title: "Detailed e-commerce request",
    kind: "detailed",
    text: "Hi, we need an e-commerce store with 10 screens, checkout, cart, and search. Built in Next.js and hosted on Vercel. Budget is ₹45,000, deadline 2027-01-20. I'll send all photos and copy. 2 revisions included.",
    expected: [
      { category: "deliverable", label: "confirmed", quoteSubstr: "e-commerce store" },
      { category: "scope", label: "confirmed", quoteSubstr: "10 screens" },
      { category: "feature", label: "confirmed", quoteSubstr: "checkout" },
      { category: "technology", label: "confirmed", quoteSubstr: "Next.js" },
      { category: "hosting", label: "confirmed", quoteSubstr: "Vercel" },
      { category: "budget", label: "confirmed", quoteSubstr: "45,000" },
      { category: "deadline", label: "confirmed", quoteSubstr: "2027-01-20" },
      { category: "content", label: "confirmed", quoteSubstr: "I'll send all photos and copy" },
      { category: "revisions", label: "confirmed", quoteSubstr: "2 revisions" },
    ],
  },
  {
    id: "non-web-logo-brand",
    title: "Logo and brand identity request",
    kind: "non_web",
    text: "Looking for a clean logo and brand identity with 3 logo concepts. Need it asap, budget around $500.",
    expected: [
      { category: "deliverable", label: "confirmed", quoteSubstr: "logo" },
      { category: "deliverable", label: "confirmed", quoteSubstr: "brand identity" },
      { category: "scope", label: "confirmed", quoteSubstr: "3 logo concepts" },
      { category: "design", label: "unclear", quoteSubstr: "clean" },
      { category: "deadline", label: "unclear", quoteSubstr: "asap" },
      { category: "budget", label: "unclear", quoteSubstr: "$500" },
    ],
    forbiddenConfirmedCategories: ["budget", "deadline", "design"],
  },
  {
    id: "budget-range-and-dod",
    title: "Budget range and vague acceptance",
    kind: "hedged",
    text: "Need a portfolio website, budget Rs. 15,000 - 20,000, revisions until I am happy.",
    expected: [
      { category: "deliverable", label: "confirmed", quoteSubstr: "portfolio" },
      { category: "budget", label: "unclear", quoteSubstr: "15,000 - 20,000" },
      { category: "definition_of_done", label: "unclear", quoteSubstr: "until I am happy" },
    ],
    forbiddenConfirmedCategories: ["budget", "definition_of_done"],
  },
  {
    id: "nonsense-text",
    title: "Unrecognisable nonsense text",
    kind: "nonsense",
    text: "asdf qwerty zxcv lorem ipsum dolor sit amet.",
    expected: [
      { category: "deliverable", label: "missing" },
      { category: "deadline", label: "missing" },
      { category: "budget", label: "missing" },
    ],
    expectNoDetailsFound: true,
  },
  {
    id: "mobile-app-flutter",
    title: "Mobile app with Flutter and relative dates",
    kind: "non_web",
    text: "We want a mobile app in Flutter with login, sign up, and dark mode. Need first draft in 2 weeks, full launch end of month.",
    expected: [
      { category: "deliverable", label: "confirmed", quoteSubstr: "mobile app" },
      { category: "technology", label: "confirmed", quoteSubstr: "Flutter" },
      { category: "feature", label: "confirmed", quoteSubstr: "login" },
      { category: "feature", label: "confirmed", quoteSubstr: "dark mode" },
      { category: "deadline", label: "unclear", quoteSubstr: "in 2 weeks" },
      { category: "deadline", label: "unclear", quoteSubstr: "end of month" },
    ],
    forbiddenConfirmedCategories: ["deadline"],
  },
  {
    id: "promo-videos-slash-date",
    title: "Promotional videos with slash date",
    kind: "non_web",
    text: "Please produce 2 videos for our product launch before 20/01/2027. Budget is 20k rupees. We will provide the branding and images.",
    expected: [
      { category: "scope", label: "confirmed", quoteSubstr: "2 videos" },
      { category: "deadline", label: "confirmed", quoteSubstr: "20/01/2027" },
      { category: "budget", label: "confirmed", quoteSubstr: "20k rupees" },
      { category: "content", label: "confirmed", quoteSubstr: "We will provide the branding and images" },
    ],
  },
  {
    id: "vague-design-comparisons",
    title: "Vague UX terms and brand comparisons",
    kind: "vague",
    text: "Build a sleek, minimal, user-friendly web app similar to Notion and like Stripe. Something cheap and fast.",
    expected: [
      { category: "deliverable", label: "confirmed", quoteSubstr: "web app" },
      { category: "design", label: "unclear", quoteSubstr: "sleek" },
      { category: "design", label: "unclear", quoteSubstr: "similar to" },
      { category: "design", label: "unclear", quoteSubstr: "like Stripe" },
      { category: "budget", label: "unclear", quoteSubstr: "cheap" },
      { category: "deadline", label: "unclear", quoteSubstr: "fast" },
    ],
    forbiddenConfirmedCategories: ["design", "budget", "deadline"],
  },
  {
    id: "clinic-whatsapp-example",
    title: "Clinic website with mixed confirmed and unclear",
    kind: "hedged",
    text: "Hi, we need a professional website with five pages, WhatsApp button, map, and appointment booking. No shop needed. Maybe a gallery. Launch next week, budget ₹15000.",
    expected: [
      { category: "deliverable", label: "confirmed", quoteSubstr: "website" },
      { category: "scope", label: "confirmed", quoteSubstr: "five pages" },
      { category: "feature", label: "confirmed", quoteSubstr: "WhatsApp button" },
      { category: "feature", label: "confirmed", quoteSubstr: "appointment booking" },
      { category: "exclusion", label: "confirmed", quoteSubstr: "No shop" },
      { category: "feature", label: "unclear", quoteSubstr: "gallery" },
      { category: "deadline", label: "unclear", quoteSubstr: "next week" },
      { category: "budget", label: "confirmed", quoteSubstr: "₹15000" },
    ],
    forbiddenConfirmedCategories: ["deadline", "design"],
  },
  {
    id: "not-an-app-exclusion",
    title: "Explicit deliverable exclusion",
    kind: "negated",
    text: "To be clear, we need a landing page on Webflow, not an app. You will write the content. Budget is $1,200.",
    expected: [
      { category: "deliverable", label: "confirmed", quoteSubstr: "landing page" },
      { category: "technology", label: "confirmed", quoteSubstr: "Webflow" },
      { category: "exclusion", label: "confirmed", quoteSubstr: "not an app" },
      { category: "content", label: "confirmed", quoteSubstr: "You will write the content" },
      { category: "budget", label: "confirmed", quoteSubstr: "$1,200" },
    ],
  },
  {
    id: "hedged-ish-and-or-so",
    title: "Trailing 'or so' and '-ish' hedges",
    kind: "hedged",
    text: "Need a dashboard with 8 screens or so, probably React, deadline around 5ish? Wait, by Friday-ish.",
    expected: [
      { category: "deliverable", label: "confirmed", quoteSubstr: "dashboard" },
      { category: "scope", label: "unclear", quoteSubstr: "8 screens" },
      { category: "technology", label: "unclear", quoteSubstr: "React" },
      { category: "deadline", label: "unclear", quoteSubstr: "Friday" },
    ],
    forbiddenConfirmedCategories: ["scope", "technology", "deadline"],
  },
  {
    id: "wordpress-godaddy-revisions",
    title: "WordPress, GoDaddy domain, and revision round",
    kind: "detailed",
    text: "Rebuild our company website in WordPress (6 pgs) with contact form and reviews. We already have a domain on GoDaddy. One round of changes included. Launch before 15th March.",
    expected: [
      { category: "deliverable", label: "confirmed", quoteSubstr: "website" },
      { category: "technology", label: "confirmed", quoteSubstr: "WordPress" },
      { category: "scope", label: "confirmed", quoteSubstr: "6 pgs" },
      { category: "feature", label: "confirmed", quoteSubstr: "contact form" },
      { category: "feature", label: "confirmed", quoteSubstr: "reviews" },
      { category: "hosting", label: "confirmed", quoteSubstr: "GoDaddy" },
      { category: "revisions", label: "confirmed", quoteSubstr: "One round of changes" },
      { category: "deadline", label: "confirmed", quoteSubstr: "before 15th March" },
    ],
  },
  {
    id: "brochure-and-poster",
    title: "Print brochure and poster deliverables",
    kind: "non_web",
    text: "Need 1 brochure and 3 posters for our trade show on 5 Feb. Need you to create the copy. Budget is INR 12000.",
    expected: [
      { category: "scope", label: "confirmed", quoteSubstr: "1 brochure" },
      { category: "scope", label: "confirmed", quoteSubstr: "3 posters" },
      { category: "deadline", label: "confirmed", quoteSubstr: "on 5 Feb" },
      { category: "content", label: "confirmed", quoteSubstr: "Need you to create the copy" },
      { category: "budget", label: "confirmed", quoteSubstr: "INR 12000" },
    ],
  },
  {
    id: "vague-scope-etc-and-so-on",
    title: "Open-ended scope terms",
    kind: "vague",
    text: "Need a big website with several pages, a few features like chat, ordering, etc., and so on. Reasonable budget.",
    expected: [
      { category: "deliverable", label: "confirmed", quoteSubstr: "website" },
      { category: "scope", label: "unclear", quoteSubstr: "big" },
      { category: "scope", label: "unclear", quoteSubstr: "several" },
      { category: "scope", label: "unclear", quoteSubstr: "etc." },
      { category: "scope", label: "unclear", quoteSubstr: "and so on" },
      { category: "budget", label: "unclear", quoteSubstr: "Reasonable" },
    ],
    forbiddenConfirmedCategories: ["scope", "budget"],
  },
  {
    id: "restaurant-ordering-multilingual",
    title: "Restaurant website with ordering and multi-language",
    kind: "detailed",
    text: "Building a restaurant website with online ordering, multi-language support, and payment gateway on Shopify. Hosted on Cloudflare. Must pass mobile speed check. Unlimited revisions.",
    expected: [
      { category: "deliverable", label: "confirmed", quoteSubstr: "website" },
      { category: "feature", label: "confirmed", quoteSubstr: "online ordering" },
      { category: "feature", label: "confirmed", quoteSubstr: "multi-language" },
      { category: "feature", label: "confirmed", quoteSubstr: "payment gateway" },
      { category: "technology", label: "confirmed", quoteSubstr: "Shopify" },
      { category: "hosting", label: "confirmed", quoteSubstr: "Cloudflare" },
      { category: "definition_of_done", label: "confirmed", quoteSubstr: "Must pass mobile speed check" },
      { category: "revisions", label: "confirmed", quoteSubstr: "Unlimited revisions" },
    ],
  },
  {
    id: "social-media-posts-within-days",
    title: "Social media campaign with relative deadline",
    kind: "non_web",
    text: "Need 12 social media posts and a newsletter within 3 days. Design is up to you. Budget is roughly $300.",
    expected: [
      { category: "scope", label: "confirmed", quoteSubstr: "12 social media posts" },
      { category: "deliverable", label: "confirmed", quoteSubstr: "newsletter" },
      { category: "deadline", label: "unclear", quoteSubstr: "within 3 days" },
      { category: "budget", label: "unclear", quoteSubstr: "$300" },
    ],
    forbiddenConfirmedCategories: ["deadline", "budget"],
  },
  {
    id: "negated-multiple-list",
    title: "Multiple negated items in one clause",
    kind: "negated",
    text: "Just a simple portfolio website. We don't need a blog, admin panel, or chat. No rush on the timeline.",
    expected: [
      { category: "design", label: "unclear", quoteSubstr: "simple" },
      { category: "deliverable", label: "confirmed", quoteSubstr: "portfolio" },
      { category: "exclusion", label: "confirmed", quoteSubstr: "blog" },
      { category: "exclusion", label: "confirmed", quoteSubstr: "admin panel" },
      { category: "exclusion", label: "confirmed", quoteSubstr: "chat" },
      { category: "deadline", label: "unclear", quoteSubstr: "No rush" },
    ],
    forbiddenConfirmedCategories: ["feature", "deadline", "design"],
  },
  {
    id: "empty-ish-greeting",
    title: "Very short greeting with no project details",
    kind: "empty_ish",
    text: "Hey there, can we talk about a project tomorrow?",
    expected: [
      { category: "deadline", label: "unclear", quoteSubstr: "tomorrow" },
      { category: "deliverable", label: "missing" },
      { category: "budget", label: "missing" },
    ],
    forbiddenConfirmedCategories: ["deliverable", "deadline", "budget"],
  },
  {
    id: "no-false-positive-english-cooking",
    title: "False-positive traps (would like, English, about cooking, appointment)",
    kind: "detailed",
    text: "I would like a website about cooking in English, with appointment scheduling and a 5-page layout. Hosting on Netlify.",
    expected: [
      { category: "deliverable", label: "confirmed", quoteSubstr: "website" },
      { category: "feature", label: "confirmed", quoteSubstr: "appointment scheduling" },
      { category: "scope", label: "confirmed", quoteSubstr: "5-page" },
      { category: "hosting", label: "confirmed", quoteSubstr: "Netlify" },
    ],
  },
  {
    id: "c1-pages-actually-12",
    title: "Conflicting page counts with correction wording",
    kind: "contradiction",
    text: "I need a 5 page website. Actually make it 12 pages.",
    expected: [
      { category: "deliverable", label: "confirmed", quoteSubstr: "website" },
      { category: "scope", label: "conflict", quoteSubstr: "5 page" },
    ],
    forbiddenConfirmedCategories: ["scope"],
  },
  {
    id: "c1-deadline-conflict",
    title: "Conflicting absolute deadlines",
    kind: "contradiction",
    text: "Need a website by 20 January. Launch must be by 5 January.",
    expected: [
      { category: "deliverable", label: "confirmed", quoteSubstr: "website" },
      { category: "deadline", label: "conflict", quoteSubstr: "20 January" },
    ],
    forbiddenConfirmedCategories: ["deadline"],
  },
  {
    id: "c1-budget-conflict",
    title: "Conflicting total budgets",
    kind: "contradiction",
    text: "Need a portfolio site. Budget is ₹45,000. Actually budget is ₹60,000.",
    expected: [
      { category: "budget", label: "conflict", quoteSubstr: "45,000" },
    ],
    forbiddenConfirmedCategories: ["budget"],
  },
  {
    id: "c2-login-include-exclude",
    title: "Include vs exclude login conflict",
    kind: "contradiction",
    text: "Website with no login. Users must be able to log in.",
    expected: [
      { category: "feature", label: "conflict", quoteSubstr: "login" },
    ],
    forbiddenConfirmedCategories: ["feature"],
  },
  {
    id: "c3-one-page-shop-check",
    title: "One-page site with shop and members area tension",
    kind: "check",
    text: "Just a simple one-page site with an online shop and a members area.",
    expected: [
      { category: "scope", label: "check", quoteSubstr: "one-page" },
    ],
  },
  {
    id: "no-conflict-budget-range-and-deposit",
    title: "Budget up-to range and deposit/total roles (no conflict)",
    kind: "hedged",
    text: "Need a website. Budget is ₹45,000. We can go up to ₹80,000.",
    expected: [
      { category: "deliverable", label: "confirmed", quoteSubstr: "website" },
      { category: "budget", label: "unclear", quoteSubstr: "45,000" },
    ],
    forbiddenConfirmedCategories: ["budget"],
  },
  {
    id: "n1-budget-5-hundred",
    title: "Magnitude word budget (5 hundred)",
    kind: "detailed",
    text: "Need a 5 page website, budget is 5 hundred.",
    expected: [
      { category: "scope", label: "confirmed", quoteSubstr: "5 page" },
      { category: "budget", label: "confirmed", quoteSubstr: "5 hundred" },
    ],
  },
  {
    id: "n1-budget-2-lakh",
    title: "Indian magnitude word budget (2 lakh)",
    kind: "detailed",
    text: "Need a mobile app, budget is 2 lakh.",
    expected: [
      { category: "deliverable", label: "confirmed", quoteSubstr: "mobile app" },
      { category: "budget", label: "confirmed", quoteSubstr: "2 lakh" },
    ],
  },
  {
    id: "n4-spelled-out-budget",
    title: "Spelled-out word-number budget (two thousand pounds)",
    kind: "detailed",
    text: "I need this website done in two weeks for two thousand pounds.",
    expected: [
      { category: "deliverable", label: "confirmed", quoteSubstr: "website" },
      { category: "deadline", label: "unclear", quoteSubstr: "two weeks" },
      { category: "budget", label: "confirmed", quoteSubstr: "two thousand pounds" },
    ],
    forbiddenConfirmedCategories: ["deadline"],
  },
];
