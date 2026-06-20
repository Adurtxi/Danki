import { apiGet } from "@/shared/api/client";
import { cardSchema, type Card } from "@/shared/types/card";
import { categorySchema, type Category } from "@/shared/types/category";
import { reviewSchema, scheduleSchema, type Review, type Schedule } from "@/shared/types/study";

const cardArraySchema = cardSchema.array();
const categoryArraySchema = categorySchema.array();
const reviewArraySchema = reviewSchema.array();

function parseValidSchedules(data: unknown): Schedule[] {
  if (!Array.isArray(data)) {
    return [];
  }

  return data
    .map((item) => scheduleSchema.safeParse(item))
    .filter((result): result is { success: true; data: Schedule } => result.success)
    .map((result) => result.data);
}

export type StatsDataset = {
  cards: Card[];
  categories: Category[];
  reviews: Review[];
  schedules: Schedule[];
};

export async function fetchStatsDataset(): Promise<StatsDataset> {
  const [cardsRaw, categoriesRaw, reviewsRaw, schedulesRaw] = await Promise.all([
    apiGet<unknown>("/cards"),
    apiGet<unknown>("/categories"),
    apiGet<unknown>("/reviews"),
    apiGet<unknown>("/schedules"),
  ]);

  return {
    cards: cardArraySchema.parse(cardsRaw),
    categories: categoryArraySchema.parse(categoriesRaw),
    reviews: reviewArraySchema.parse(reviewsRaw),
    schedules: parseValidSchedules(schedulesRaw),
  };
}
