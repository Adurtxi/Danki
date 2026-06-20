import { z } from "zod";
import { cardTypeSchema, cardVariantLooseSchema } from "@/shared/types/card";

export const importRowSchema = z.object({
  type: cardTypeSchema,
  rowNumber: z.number().int().positive(),
  category: z.string().trim().min(1, "Categoria obligatoria"),
  subcategories: z.array(z.string().trim().min(1)).optional().default([]),
  lang1Text: z.string().trim().min(1, "Idioma 1 obligatorio"),
  lang2Text: z.string().trim().min(1, "Idioma 2 obligatorio"),
  lang3Text: z.string().trim().optional().default(""),
  tags: z.array(z.string()).default([]),
  notes: z.string().default(""),
  hint: z.string().default(""),
  explanation: z.string().default(""),
  variants: z.array(cardVariantLooseSchema).default([]),
});

export type ImportRow = z.infer<typeof importRowSchema>;

export const importErrorSchema = z.object({
  sheet: z.string(),
  rowNumber: z.number().int().positive(),
  message: z.string(),
});

export type ImportError = z.infer<typeof importErrorSchema>;
