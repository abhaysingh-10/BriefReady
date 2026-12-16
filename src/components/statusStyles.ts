import type { Category, Label } from "@/engine/types";

export const CATEGORY_DISPLAY_NAMES: Record<Category, string> = {
  deliverable: "Deliverable",
  scope: "Size and scope",
  feature: "Feature",
  deadline: "Deadline",
  budget: "Budget",
  content: "Content",
  design: "Design",
  technology: "Technology",
  hosting: "Hosting and domain",
  revisions: "Revisions",
  definition_of_done: "Definition of done",
  exclusion: "Not included",
};

export const STATUS_CONFIG: Record<
  Label,
  {
    label: string;
    pillClass: string;
    accentBorderClass: string;
    markClass: string;
  }
> = {
  confirmed: {
    label: "Confirmed",
    pillClass: "bg-[#E6F1E9] text-[#1D472B] border-[#A7CBB2]",
    accentBorderClass: "border-[#3B6B4A]",
    markClass:
      "bg-[#EAF4ED] text-[#163621] border-b-2 border-[#3B6B4A] hover:bg-[#D7E9DC]",
  },
  unclear: {
    label: "Unclear",
    pillClass: "bg-[#FBF0E1] text-[#6B4214] border-[#E0BE90]",
    accentBorderClass: "border-[#A86D28]",
    markClass:
      "bg-[#FDF3E5] text-[#4E2F0C] border-b-2 border-dashed border-[#A86D28] hover:bg-[#F7E5CC]",
  },
  missing: {
    label: "Missing",
    pillClass: "bg-[#F7EEE5] text-[#713B4B] border-[#DDAEAD]",
    accentBorderClass: "border-[#A65F70]",
    markClass: "",
  },
  conflict: {
    label: "Conflict",
    pillClass: "bg-conflict-subtle text-conflict border-conflict-border",
    accentBorderClass: "border-conflict-border",
    markClass:
      "bg-conflict-subtle text-[#331461] underline decoration-conflict decoration-double decoration-2 underline-offset-4 hover:bg-[#E5D7FA]",
  },
  check: {
    label: "Check this",
    pillClass: "bg-warning-subtle text-warning border-warning-border border-dashed",
    accentBorderClass: "border-warning-border",
    markClass:
      "bg-warning-subtle text-[#4E2F0C] border-b-2 border-dashed border-warning hover:bg-[#FFE3AA]",
  },
};
