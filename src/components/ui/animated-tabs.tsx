import { useRef, type KeyboardEvent } from "react";
import { motion } from "motion/react";
import { cn } from "@/lib/utils";
import { useReducedMotion } from "@/lib/useReducedMotion";

export type TabItem<T extends string> = {
  id: T;
  label: string;
  badge?: string | number;
};

type AnimatedTabsProps<T extends string> = {
  tabs: TabItem<T>[];
  activeTab: T;
  onChange: (id: T) => void;
  ariaLabel?: string;
};

/**
 * Crisp underline ARIA tabs with smooth maroon indicator.
 */
export function AnimatedTabs<T extends string>({
  tabs,
  activeTab,
  onChange,
  ariaLabel = "Results sections",
}: AnimatedTabsProps<T>) {
  const reducedMotion = useReducedMotion();
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;
    if (e.key === "ArrowRight") {
      nextIndex = (index + 1) % tabs.length;
    } else if (e.key === "ArrowLeft") {
      nextIndex = (index - 1 + tabs.length) % tabs.length;
    } else if (e.key === "Home") {
      nextIndex = 0;
    } else if (e.key === "End") {
      nextIndex = tabs.length - 1;
    }

    if (nextIndex !== null) {
      e.preventDefault();
      onChange(tabs[nextIndex].id);
      tabRefs.current[nextIndex]?.focus();
    }
  };

  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="flex items-center gap-4 sm:gap-6 overflow-x-auto border-b border-[#DDAEAD]/70 no-scrollbar"
    >
      {tabs.map((tab, idx) => {
        const isActive = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            ref={(el) => {
              tabRefs.current[idx] = el;
            }}
            id={`tab-${tab.id}`}
            role="tab"
            type="button"
            aria-selected={isActive}
            aria-controls={`tabpanel-${tab.id}`}
            tabIndex={isActive ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(e) => handleKeyDown(e, idx)}
            className={cn(
              "relative shrink-0 inline-flex items-baseline gap-2 pb-3 text-sm font-semibold transition-colors duration-150 ease-out cursor-pointer",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B] rounded-t",
              isActive
                ? "text-[#713B4B]"
                : "text-[#5A3E46] hover:text-[#221216]"
            )}
          >
            <span>{tab.label}</span>
            {tab.badge !== undefined && (
              <span className="font-mono text-xs text-[#8D4B5C]">
                {tab.badge}
              </span>
            )}
            {isActive && (
              <motion.span
                layoutId={reducedMotion ? undefined : "briefready-active-underline"}
                transition={
                  reducedMotion
                    ? { duration: 0 }
                    : { duration: 0.18, ease: "easeOut" }
                }
                className="absolute left-0 right-0 bottom-0 h-[2px] bg-[#713B4B]"
                aria-hidden="true"
              />
            )}
          </button>
        );
      })}
    </div>
  );
}
