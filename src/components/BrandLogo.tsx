import { motion } from "motion/react";
import { useReducedMotion } from "@/lib/useReducedMotion";
import { cn } from "@/lib/utils";

type BrandLogoProps = {
  className?: string;
};

const UPPER_LOOP_PATH =
  "M210 124 H292 C338 124 366 150 366 184 C366 206 352 222 332 228 H210 V188 H288 C308 188 318 182 318 173 C318 164 308 158 288 158 H210 V124 Z";

const MAIN_SPINE_PATH =
  "M148 124 H194 V340 H298 C320 340 334 328 334 311 C334 294 320 282 298 282 H210 V242 H304 C350 242 380 270 380 311 C380 356 348 386 300 386 H148 V124 Z";

/**
 * Animated geometric BriefReady B monogram for the app header:
 * 1. On initial mount, vector outlines trace themselves and solid fills slide/lock in.
 * 2. Transitions seamlessly into a continuous subtle loop without flickering.
 * Respects prefers-reduced-motion.
 */
export function BrandLogo({ className }: BrandLogoProps) {
  const reducedMotion = useReducedMotion();

  if (reducedMotion) {
    return (
      <svg
        xmlns="http://www.w3.org/2000/svg"
        viewBox="132 112 264 286"
        aria-hidden="true"
        className={cn("h-7 w-7 shrink-0", className)}
        fill="none"
      >
        <path d={UPPER_LOOP_PATH} fill="#A65F70" />
        <path d={MAIN_SPINE_PATH} fill="#713B4B" />
      </svg>
    );
  }

  return (
    <motion.svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="132 112 264 286"
      aria-hidden="true"
      className={cn("h-7 w-7 shrink-0 overflow-visible", className)}
      fill="none"
      initial={{ scale: 0.85, rotate: -8 }}
      animate={{ scale: [0.85, 1.07, 1], rotate: 0 }}
      transition={{ duration: 0.78, ease: [0.22, 1, 0.36, 1] }}
    >
      {/* Phase 1 (One-time entrance): Crisp vector outline trace */}
      <motion.path
        d={MAIN_SPINE_PATH}
        stroke="#713B4B"
        strokeWidth={12}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0, opacity: 1 }}
        animate={{ pathLength: 1, opacity: [1, 1, 0] }}
        transition={{
          pathLength: { duration: 0.55, ease: "easeInOut" },
          opacity: { duration: 0.78, times: [0, 0.65, 1] },
        }}
      />

      <motion.path
        d={UPPER_LOOP_PATH}
        stroke="#A65F70"
        strokeWidth={12}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={{ pathLength: 0, opacity: 1 }}
        animate={{ pathLength: 1, opacity: [1, 1, 0] }}
        transition={{
          pathLength: { duration: 0.5, delay: 0.12, ease: "easeInOut" },
          opacity: { duration: 0.82, delay: 0.12, times: [0, 0.65, 1] },
        }}
      />

      {/* Phase 2 (One-time slide-in entrance + separate seamless continuous loop) */}
      <motion.g
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.38, delay: 0.44, ease: [0.22, 1, 0.36, 1] }}
      >
        <motion.path
          d={MAIN_SPINE_PATH}
          fill="#713B4B"
          animate={{ opacity: [1, 0.86, 1] }}
          transition={{
            duration: 2.4,
            delay: 0.9,
            repeat: Infinity,
            ease: "easeInOut",
          }}
        />
      </motion.g>

      <motion.g
        initial={{ opacity: 0, x: -24 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.38, delay: 0.52, ease: [0.22, 1, 0.36, 1] }}
      >
        <motion.path
          d={UPPER_LOOP_PATH}
          animate={{
            x: [0, 9, 0],
            fill: ["#A65F70", "#DDAEAD", "#A65F70"],
          }}
          transition={{
            duration: 2.4,
            delay: 0.9,
            repeat: Infinity,
            ease: "easeInOut",
          }}
        />
      </motion.g>
    </motion.svg>
  );
}
