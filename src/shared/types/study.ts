import { z } from "zod";
import { cardSchema } from "@/shared/types/card";

export const reviewResultSchema = z.enum(["again", "hard", "good", "easy"]);
export const reviewReasonSchema = z.enum(["typedWrong", "confused", "noIdea"]);

export const scheduleSchema = z.object({
  id: z.string(),
  cardId: z.string(),
  dueAt: z.string(),
  intervalDays: z.number().int().nonnegative(),
  easeFactor: z.number().min(1.3),
  repetition: z.number().int().nonnegative(),
  lapses: z.number().int().nonnegative(),
  lastReviewedAt: z.string().nullable(),
});

export const scheduleWithCardSchema = scheduleSchema.extend({
  card: cardSchema.optional(),
});

export const reviewSchema = z.object({
  id: z.string(),
  cardId: z.string(),
  result: reviewResultSchema,
  reason: reviewReasonSchema.optional(),
  responseTimeMs: z.number().int().nonnegative(),
  reviewedAt: z.string(),
});

export type ReviewResult = z.infer<typeof reviewResultSchema>;
export type ReviewReason = z.infer<typeof reviewReasonSchema>;
export type Schedule = z.infer<typeof scheduleSchema>;
export type ScheduleWithCard = z.infer<typeof scheduleWithCardSchema>;
export type Review = z.infer<typeof reviewSchema>;
