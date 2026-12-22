import type { VocabularyItem } from "./types";

/** Simplified SM-2 spaced repetition. Returns updated scheduling fields. */
export function scheduleReview(
  item: Pick<VocabularyItem, "ease" | "intervalDays" | "repetitions">,
  quality: number,
): { ease: number; intervalDays: number; repetitions: number; dueAt: number } {
  const q = Math.max(0, Math.min(5, quality));
  let ease = item.ease;
  let repetitions = item.repetitions;
  let intervalDays = item.intervalDays;

  if (q < 3) {
    // "Again" should keep the card due immediately for relearning today.
    repetitions = 0;
    intervalDays = 0;
  } else {
    repetitions += 1;
    if (repetitions === 1) intervalDays = 1;
    else if (repetitions === 2) intervalDays = 6;
    else intervalDays = Math.round(intervalDays * ease);
  }

  ease = Math.max(1.3, ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));

  return {
    ease: Number(ease.toFixed(2)),
    intervalDays,
    repetitions,
    dueAt: Date.now() + intervalDays * 24 * 60 * 60 * 1000,
  };
}

export function newVocabularyScheduling() {
  return {
    ease: 2.5,
    intervalDays: 0,
    repetitions: 0,
    dueAt: Date.now(),
  };
}
