import { z } from "zod";

export const wordListSchema = z.object({
  id: z.string(),
  name: z.string().trim().min(1, "Nombre obligatorio"),
  cardIds: z.array(z.string()).default([]),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const wordListInputSchema = z.object({
  name: z.string().trim().min(1, "Nombre obligatorio"),
  cardIds: z.array(z.string()).optional().default([]),
});

export type WordList = z.infer<typeof wordListSchema>;
export type WordListInput = z.infer<typeof wordListInputSchema>;
