import { cn } from "@/lib/utils";

type SectionHeaderProps = {
  eyebrow: string;
  heading: string;
  description?: string;
  align?: "left" | "center";
  tone?: "light" | "dark";
  className?: string;
};

export function SectionHeader({
  eyebrow,
  heading,
  description,
  align = "left",
  tone = "light",
  className,
}: SectionHeaderProps) {
  const isCenter = align === "center";
  const isDark = tone === "dark";

  return (
    <div
      className={cn(
        "space-y-2.5",
        isCenter ? "mx-auto max-w-2xl text-center" : "max-w-2xl",
        className
      )}
    >
      <p
        className={cn(
          "font-mono text-[11px] font-semibold uppercase tracking-[0.12em]",
          isDark ? "text-[#DDAEAD]" : "text-[#713B4B]"
        )}
      >
        {eyebrow}
      </p>
      <h2
        className={cn(
          "font-display text-2xl sm:text-3xl lg:text-[34px] font-bold tracking-[-0.02em] leading-[1.15]",
          isDark ? "text-white" : "text-[#221216]"
        )}
      >
        {heading}
      </h2>
      {description && (
        <p
          className={cn(
            "text-sm sm:text-[15px] leading-relaxed",
            isDark ? "text-[#F7EEE5]/90" : "text-[#5A3E46]"
          )}
        >
          {description}
        </p>
      )}
    </div>
  );
}
