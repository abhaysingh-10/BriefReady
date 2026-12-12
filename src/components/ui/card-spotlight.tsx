import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

type CardSpotlightProps = {
  children: ReactNode;
  className?: string;
  selected?: boolean;
};

/**
 * Clean off-white / white card styled in the maroon, mauve, blush, and cream palette.
 */
export function CardSpotlight({
  children,
  className,
  selected = false,
}: CardSpotlightProps) {
  return (
    <div
      className={cn(
        "rounded-xl border bg-white transition-colors duration-150 ease-out",
        selected
          ? "border-[#713B4B] ring-1 ring-[#713B4B]/45 bg-[#F7EEE5]/45"
          : "border-[#DDAEAD]/75 hover:border-[#A65F70]",
        className
      )}
    >
      {children}
    </div>
  );
}
