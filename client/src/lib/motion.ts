import type { Transition, Variants } from "framer-motion";

export const motionTiming = {
  ease: "easeOut" as const,
  duration: {
    fast: 0.25,
    base: 0.35,
    slow: 0.5,
  },
  stagger: {
    tight: 0.02,
    base: 0.06,
    wide: 0.1,
  },
};

export const pageViewport = {
  once: true,
  amount: 0.15,
} as const;

export const sectionViewport = {
  once: true,
  amount: 0.2,
} as const;

export const transitions = {
  fast: {
    duration: motionTiming.duration.fast,
    ease: motionTiming.ease,
  } satisfies Transition,
  base: {
    duration: motionTiming.duration.base,
    ease: motionTiming.ease,
  } satisfies Transition,
  slow: {
    duration: motionTiming.duration.slow,
    ease: motionTiming.ease,
  } satisfies Transition,
};

export function buildContainerVariants(staggerChildren = motionTiming.stagger.base): Variants {
  return {
    hidden: { opacity: 0, y: 16 },
    show: {
      opacity: 1,
      y: 0,
      transition: {
        ...transitions.base,
        staggerChildren,
      },
    },
  };
}

export function buildItemVariants(options?: {
  y?: number;
  scale?: number;
  duration?: number;
}): Variants {
  const y = options?.y ?? 18;
  const scale = options?.scale ?? 0.99;
  const duration = options?.duration ?? motionTiming.duration.base;

  return {
    hidden: { opacity: 0, y, scale },
    show: {
      opacity: 1,
      y: 0,
      scale: 1,
      transition: {
        duration,
        ease: motionTiming.ease,
      },
    },
  };
}
