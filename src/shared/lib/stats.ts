import type { StatsDataset } from "@/shared/api/statsApi";

type DayPoint = {
  day: string;
  total: number;
};

type StatusPoint = {
  status: string;
  value: number;
};

type CategoryPoint = {
  category: string;
  total: number;
  progressed: number;
  mastered: number;
};

type RepeatReasonPoint = {
  reason: string;
  value: number;
};

export type StatsModel = {
  kpis: {
    dueToday: number;
    reviewedToday: number;
    newToday: number;
    accuracy: number;
  };
  reviewsByDay: DayPoint[];
  statusDistribution: StatusPoint[];
  progressByCategory: CategoryPoint[];
  repeatReasons: RepeatReasonPoint[];
};

function toDayKey(dateValue: string | Date): string {
  const date = typeof dateValue === "string" ? new Date(dateValue) : dateValue;
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function addDays(date: Date, amount: number): Date {
  const next = new Date(date);
  next.setDate(next.getDate() + amount);
  return next;
}

function percent(value: number): number {
  return Number((value * 100).toFixed(1));
}

export function buildStatsModel(dataset: StatsDataset, days: 7 | 30): StatsModel {
  const now = new Date();
  const todayKey = toDayKey(now);
  const rangeStart = addDays(now, -(days - 1));

  const dayKeys: string[] = [];
  for (let index = 0; index < days; index += 1) {
    dayKeys.push(toDayKey(addDays(rangeStart, index)));
  }

  const rangeDaySet = new Set(dayKeys);

  const reviewsInRange = dataset.reviews.filter((review) => rangeDaySet.has(toDayKey(review.reviewedAt)));
  const reviewedToday = dataset.reviews.filter((review) => toDayKey(review.reviewedAt) === todayKey).length;
  const newToday = dataset.cards.filter((card) => toDayKey(card.createdAt) === todayKey).length;
  const dueToday = dataset.schedules.filter((schedule) => toDayKey(schedule.dueAt) <= todayKey).length;

  const goodOrEasy = reviewsInRange.filter((review) => review.result === "good" || review.result === "easy").length;
  const accuracy = reviewsInRange.length ? percent(goodOrEasy / reviewsInRange.length) : 0;

  const reviewsByDayMap = new Map<string, number>();
  dayKeys.forEach((key) => reviewsByDayMap.set(key, 0));
  reviewsInRange.forEach((review) => {
    const key = toDayKey(review.reviewedAt);
    reviewsByDayMap.set(key, (reviewsByDayMap.get(key) ?? 0) + 1);
  });

  const statusMap = new Map<string, number>([
    ["new", 0],
    ["learning", 0],
    ["review", 0],
    ["mastered", 0],
  ]);
  dataset.cards.forEach((card) => {
    statusMap.set(card.status, (statusMap.get(card.status) ?? 0) + 1);
  });

  const categoryNameById = new Map(dataset.categories.map((category) => [category.id, category.name]));
  const categoryMap = new Map<string, CategoryPoint>();
  const repeatReasonMap = new Map<string, number>([
    ["La escribi mal", 0],
    ["La confundi con otra", 0],
    ["No tenia ni idea", 0],
    ["Sin motivo", 0],
  ]);

  reviewsInRange
    .filter((review) => review.result === "again")
    .forEach((review) => {
      const label =
        review.reason === "typedWrong"
          ? "La escribi mal"
          : review.reason === "confused"
            ? "La confundi con otra"
            : review.reason === "noIdea"
              ? "No tenia ni idea"
              : "Sin motivo";

      repeatReasonMap.set(label, (repeatReasonMap.get(label) ?? 0) + 1);
    });

  dataset.cards.forEach((card) => {
    const categoryName = categoryNameById.get(card.categoryId) ?? "Sin categoria";
    const current = categoryMap.get(categoryName) ?? {
      category: categoryName,
      total: 0,
      progressed: 0,
      mastered: 0,
    };

    current.total += 1;
    if (card.status === "review" || card.status === "mastered") {
      current.progressed += 1;
    }
    if (card.status === "mastered") {
      current.mastered += 1;
    }

    categoryMap.set(categoryName, current);
  });

  return {
    kpis: {
      dueToday,
      reviewedToday,
      newToday,
      accuracy,
    },
    reviewsByDay: dayKeys.map((key) => ({
      day: key.slice(5),
      total: reviewsByDayMap.get(key) ?? 0,
    })),
    statusDistribution: Array.from(statusMap.entries()).map(([status, value]) => ({
      status,
      value,
    })),
    progressByCategory: Array.from(categoryMap.values()).sort((a, b) => b.total - a.total),
    repeatReasons: Array.from(repeatReasonMap.entries()).map(([reason, value]) => ({
      reason,
      value,
    })),
  };
}
