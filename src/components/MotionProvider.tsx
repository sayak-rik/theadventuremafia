"use client";

import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";

/**
 * Site-wide switch for every Motion animation (Reveal, etc.) to honor the
 * visitor's OS-level prefers-reduced-motion setting. Motion does NOT do this
 * on its own — without this provider, reduced-motion is ignored entirely.
 */
export function MotionProvider({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
