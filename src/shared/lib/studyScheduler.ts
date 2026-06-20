import type { CardStatus } from "@/shared/types/card";
import type { ReviewResult, Schedule } from "@/shared/types/study";

type ScheduleInput = Pick<Schedule, "intervalDays" | "easeFactor" | "repetition" | "lapses">;

type NextScheduleResult = {
  schedule: ScheduleInput & { dueAt: string; lastReviewedAt: string };
  nextStatus: CardStatus;
};

function plusDaysIso(days: number): string {
  const now = new Date();
  now.setDate(now.getDate() + days);
  return now.toISOString();
}

function clampEase(ease: number): number {
  return Math.max(1.3, Number(ease.toFixed(2)));
}

export function computeNextSchedule(current: ScheduleInput, result: ReviewResult): NextScheduleResult {
  const lastReviewedAt = new Date().toISOString();
  let intervalDays = current.intervalDays;
  let easeFactor = current.easeFactor;
  let repetition = current.repetition;
  let lapses = current.lapses;

  if (result === "again") {
    intervalDays = 1;
    easeFactor = clampEase(easeFactor - 0.2);
    repetition = 0;
    lapses += 1;
    return {
      schedule: {
        intervalDays,
        easeFactor,
        repetition,
        lapses,
        dueAt: plusDaysIso(intervalDays),
        lastReviewedAt,
      },
      nextStatus: "learning",
    };
  }

  if (result === "hard") {
    intervalDays = repetition < 2 ? Math.max(1, intervalDays + 1) : Math.max(2, Math.round(intervalDays * 1.2));
    easeFactor = clampEase(easeFactor - 0.15);
    repetition += 1;
    return {
      schedule: {
        intervalDays,
        easeFactor,
        repetition,
        lapses,
        dueAt: plusDaysIso(intervalDays),
        lastReviewedAt,
      },
      nextStatus: intervalDays >= 30 ? "mastered" : "review",
    };
  }

  if (result === "good") {
    if (repetition === 0) {
      intervalDays = 1;
    } else if (repetition === 1) {
      intervalDays = 3;
    } else {
      intervalDays = Math.max(2, Math.round(intervalDays * easeFactor));
    }
    repetition += 1;
    return {
      schedule: {
        intervalDays,
        easeFactor,
        repetition,
        lapses,
        dueAt: plusDaysIso(intervalDays),
        lastReviewedAt,
      },
      nextStatus: intervalDays >= 30 ? "mastered" : "review",
    };
  }

  if (repetition === 0) {
    intervalDays = 3;
  } else if (repetition === 1) {
    intervalDays = 5;
  } else {
    intervalDays = Math.max(3, Math.round(intervalDays * (easeFactor + 0.15)));
  }
  easeFactor = clampEase(easeFactor + 0.15);
  repetition += 1;

  return {
    schedule: {
      intervalDays,
      easeFactor,
      repetition,
      lapses,
      dueAt: plusDaysIso(intervalDays),
      lastReviewedAt,
    },
    nextStatus: intervalDays >= 30 ? "mastered" : "review",
  };
}

export const defaultScheduleSeed: ScheduleInput = {
  intervalDays: 0,
  easeFactor: 2.5,
  repetition: 0,
  lapses: 0,
};
