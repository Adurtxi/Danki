import { z } from "zod";

export const settingsSchema = z.object({
  id: z.string(),
  dailyNewLimit: z.number().int().nonnegative(),
  dailyReviewLimit: z.number().int().nonnegative(),
  studyQueueMode: z.enum(["dailyLimit", "all"]).optional().default("dailyLimit"),
  studyOrder: z.enum(["dueFirst", "mixed"]),
  defaultDirection: z.enum(["lang1ToLang2", "lang2ToLang1", "mixed"]),
  language1Code: z.string().optional().default("es"),
  language2Code: z.string().optional().default("en"),
  language3Code: z.string().optional().default("de"),
});

export type Settings = z.infer<typeof settingsSchema>;
