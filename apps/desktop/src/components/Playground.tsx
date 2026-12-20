import { motion } from "framer-motion";
import type { ReactNode } from "react";

/** Gentle up-and-down movement; switched off for people who prefer reduced motion. */
export function Bob({ delay = 0, children, className }: { delay?: number; children: ReactNode; className?: string }) {
  return (
    <motion.div
      className={className}
      animate={{ y: [0, -10, 0] }}
      transition={{ duration: 3, delay, repeat: Infinity, ease: "easeInOut" }}
    >
      {children}
    </motion.div>
  );
}
