import { apiGet, apiPatch, apiPost } from "@/shared/api/client";
import { cardSchema, type Card, type CardStatus } from "@/shared/types/card";
import {
  reviewSchema,
  reviewResultSchema,
  scheduleSchema,
  scheduleWithCardSchema,
  type Review,
  type ReviewReason,
  type ReviewResult,
  type Schedule,
  type ScheduleWithCard,
} from "@/shared/types/study";

const scheduleWithCardArraySchema = scheduleWithCardSchema.array();
const cardArraySchema = cardSchema.array();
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

export async function listDueSchedules(nowIso: string): Promise<ScheduleWithCard[]> {
  const [schedulesRaw, cardsRaw] = await Promise.all([
    apiGet<unknown>(`/schedules?dueAt_lte=${encodeURIComponent(nowIso)}`),
    apiGet<unknown>("/cards"),
  ]);

  const schedules = parseValidSchedules(schedulesRaw).sort(
    (a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime(),
  );
  const cards = cardArraySchema.parse(cardsRaw);
  const cardById = new Map(cards.map((card) => [card.id, card]));

  return scheduleWithCardArraySchema.parse(
    schedules.map((schedule) => ({
      ...schedule,
      card: cardById.get(schedule.cardId),
    })),
  );
}

export async function listNewCards(): Promise<Card[]> {
  const data = await apiGet<unknown>("/cards");
  return cardArraySchema
    .parse(data)
    .filter((card) => card.status === "new")
    .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
}

export async function listAllCards(): Promise<Card[]> {
  const data = await apiGet<unknown>("/cards");
  return cardArraySchema.parse(data);
}

export async function listAllSchedules(): Promise<Schedule[]> {
  const data = await apiGet<unknown>("/schedules");
  return parseValidSchedules(data);
}

export async function listReviewsFrom(startIso: string): Promise<Review[]> {
  const data = await apiGet<unknown>(`/reviews?reviewedAt_gte=${encodeURIComponent(startIso)}`);
  return reviewArraySchema.parse(data);
}

export async function findScheduleByCardId(cardId: string): Promise<Schedule | null> {
  const data = await apiGet<unknown>(`/schedules?cardId=${encodeURIComponent(cardId)}`);
  const parsed = parseValidSchedules(data);
  return parsed[0] ?? null;
}

type SchedulePatchInput = Pick<
  Schedule,
  "dueAt" | "intervalDays" | "easeFactor" | "repetition" | "lapses" | "lastReviewedAt"
>;

export async function upsertSchedule(cardId: string, input: SchedulePatchInput): Promise<Schedule> {
  const existing = await findScheduleByCardId(cardId);

  if (existing) {
    return apiPatch<Schedule, SchedulePatchInput>(`/schedules/${existing.id}`, input);
  }

  return apiPost<Schedule, Schedule>("/schedules", {
    id: crypto.randomUUID(),
    cardId,
    ...input,
  });
}

export async function createReview(
  cardId: string,
  result: ReviewResult,
  responseTimeMs: number,
  reason?: ReviewReason,
): Promise<Review> {
  const parsedResult = reviewResultSchema.parse(result);

  return apiPost<Review, Review>("/reviews", {
    id: crypto.randomUUID(),
    cardId,
    result: parsedResult,
    reason,
    responseTimeMs: Math.max(0, Math.round(responseTimeMs)),
    reviewedAt: new Date().toISOString(),
  });
}

export async function patchCardStatus(cardId: string, status: CardStatus): Promise<Card> {
  return apiPatch<Card, Pick<Card, "status" | "updatedAt">>(`/cards/${cardId}`, {
    status,
    updatedAt: new Date().toISOString(),
  });
}

export function pickStudyQueue(input: {
  dueSchedules: ScheduleWithCard[];
  newCards: Card[];
  dailyReviewLimit: number;
  dailyNewLimit: number;
  studyOrder: "dueFirst" | "mixed";
}): Array<{ card: Card; schedule: Schedule | null }> {
  const due = input.dueSchedules
    .filter((item) => item.card)
    .slice(0, input.dailyReviewLimit)
    .map((item) => ({
      card: item.card as Card,
      schedule: {
        id: item.id,
        cardId: item.cardId,
        dueAt: item.dueAt,
        intervalDays: item.intervalDays,
        easeFactor: item.easeFactor,
        repetition: item.repetition,
        lapses: item.lapses,
        lastReviewedAt: item.lastReviewedAt,
      } satisfies Schedule,
    }));

  const dueCardIds = new Set(due.map((item) => item.card.id));
  const fresh = input.newCards
    .filter((card) => !dueCardIds.has(card.id))
    .slice(0, input.dailyNewLimit)
    .map((card) => ({ card, schedule: null }));

  if (input.studyOrder === "dueFirst") {
    return [...due, ...fresh];
  }

  const maxLength = Math.max(due.length, fresh.length);
  const mixed: Array<{ card: Card; schedule: Schedule | null }> = [];

  for (let index = 0; index < maxLength; index += 1) {
    if (due[index]) {
      mixed.push(due[index]);
    }
    if (fresh[index]) {
      mixed.push(fresh[index]);
    }
  }

  return mixed;
}
