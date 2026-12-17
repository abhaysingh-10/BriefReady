import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useReducedMotion } from "@/lib/useReducedMotion";

const SCROLL_THRESHOLD_PX = 120;

function getScrollTop(): number {
  return Math.max(
    window.scrollY || 0,
    document.documentElement.scrollTop || 0,
    document.body.scrollTop || 0
  );
}

/**
 * Floating circular back-to-top button that appears after scrolling down
 * and returns the user to the top while respecting prefers-reduced-motion.
 */
export function BackToTopButton() {
  const [visible, setVisible] = useState(false);
  const reducedMotion = useReducedMotion();

  useEffect(() => {
    const onScroll = () => {
      setVisible(getScrollTop() > SCROLL_THRESHOLD_PX);
    };

    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <AnimatePresence>
      {visible && (
        <motion.button
          type="button"
          onClick={() =>
            window.scrollTo({
              top: 0,
              behavior: reducedMotion ? "auto" : "smooth",
            })
          }
          aria-label="Back to top"
          title="Back to top"
          initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 8, scale: 0.92 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.92 }}
          transition={{ duration: reducedMotion ? 0 : 0.18, ease: "easeOut" }}
          className="fixed bottom-5 right-5 z-50 inline-flex h-11 w-11 items-center justify-center rounded-full border border-[#DDAEAD]/35 bg-[#713B4B] text-[#FAF8F6] shadow-[0_8px_24px_-4px_rgba(34,18,22,0.28)] transition-[background-color,transform,box-shadow] duration-200 ease-out hover:-translate-y-0.5 hover:bg-[#5B2D3B] hover:shadow-[0_12px_28px_-4px_rgba(34,18,22,0.34)] active:translate-y-0 active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#713B4B] focus-visible:ring-offset-2"
        >
          <ArrowUp className="h-[18px] w-[18px] stroke-[2.25]" aria-hidden="true" />
        </motion.button>
      )}
    </AnimatePresence>
  );
}
