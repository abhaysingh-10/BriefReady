import { motion } from "motion/react";
import { cn } from "@/lib/utils";
import { useReducedMotion } from "@/lib/useReducedMotion";

type TextGenerateEffectProps = {
  words: string;
  className?: string;
};

/**
 * Restrained word fade-in on mount (180ms ease-out).
 */
export function TextGenerateEffect({ words, className }: TextGenerateEffectProps) {
  const reducedMotion = useReducedMotion();

  if (reducedMotion) {
    return <p className={cn("text-[#5A3E46]", className)}>{words}</p>;
  }

  const wordList = words.split(" ");

  return (
    <p className={cn("text-[#5A3E46]", className)}>
      {wordList.map((word, idx) => (
        <motion.span
          key={`${word}-${idx}`}
          initial={{ opacity: 0, y: 2 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: 0.18,
            ease: "easeOut",
            delay: Math.min(idx * 0.012, 0.2),
          }}
          className="inline-block mr-[0.28em]"
        >
          {word}
        </motion.span>
      ))}
    </p>
  );
}
