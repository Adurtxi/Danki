import { z } from "zod";

export const cardTypeSchema = z.enum(["word", "phrase"]);
export const cardStatusSchema = z.enum(["new", "learning", "review", "mastered"]);

function parseSubcategoriesFromText(raw: string): string[] {
  return raw
    .split(/[;,]/)
    .map((value) => value.trim())
    .filter(Boolean);
}

function normalizeSubcategories(value: unknown): string[] {
  if (Array.isArray(value)) {
    return Array.from(
      new Set(
        value
          .map((item) => String(item).trim())
          .filter(Boolean),
      ),
    );
  }

  if (typeof value === "string") {
    return Array.from(new Set(parseSubcategoriesFromText(value)));
  }

  return [];
}

function parseVariantFromText(raw: string): { text: string; label: string } {
  const trimmed = raw.trim();
  const labelMatch = trimmed.match(/\(([^()]+)\)\s*$/);

  if (!labelMatch) {
    return {
      text: trimmed,
      label: "",
    };
  }

  const label = labelMatch[1]?.trim() ?? "";
  const text = trimmed.slice(0, labelMatch.index).trim();

  return {
    text: text || trimmed,
    label,
  };
}

export const cardVariantSchema = z
  .object({
    text: z.string().trim().min(1),
    label: z.string().optional().default(""),
  })
  .transform((variant) => ({
    text: variant.text.trim(),
    label: (variant.label ?? "").trim(),
  }));

export const cardVariantLooseSchema = z.union([
  cardVariantSchema,
  z.string().trim().min(1).transform((value) => parseVariantFromText(value)),
]);

export function formatCardVariant(variant: { text: string; label?: string }): string {
  const label = (variant.label ?? "").trim();
  return label ? `${variant.text} (${label})` : variant.text;
}

const subcategoriesSchema = z
  .union([z.array(z.string()), z.string(), z.null(), z.undefined()])
  .transform((value) => normalizeSubcategories(value));

export const cardSchema = z.object({
  id: z.string(),
  type: cardTypeSchema,
  lang1Code: z.string().optional().default("es"),
  lang2Code: z.string().optional().default("en"),
  lang3Code: z.string().optional().default("de"),
  lang1Text: z.string().min(1),
  lang2Text: z.string().min(1),
  lang3Text: z.string().optional().default(""),
  categoryId: z.string().trim().min(1).catch("uncategorized"),
  subcategories: subcategoriesSchema.optional().default([]),
  subcategory: z.string().optional().default(""),
  tags: z.array(z.string()),
  status: cardStatusSchema,
  notes: z.string(),
  baseCardId: z.string().nullable().optional().default(null),
  variantLabel: z.string().optional().default(""),
  hint: z.string().optional().default(""),
  explanation: z.string().optional().default(""),
  audioLang1: z.string().optional().default(""),
  audioLang2: z.string().optional().default(""),
  audioLang3: z.string().optional().default(""),
  variants: z.array(cardVariantLooseSchema).optional().default([]),
  linkedCardIds: z.array(z.string()).optional().default([]),
  source: z.enum(["manual", "import"]),
  createdAt: z.string(),
  updatedAt: z.string(),
}).transform(({ subcategory, subcategories, ...rest }) => ({
  ...rest,
  subcategories: subcategories.length > 0 ? subcategories : normalizeSubcategories(subcategory),
}));

export const cardInputSchema = z.object({
  type: cardTypeSchema,
  lang1Code: z.string().optional().default("es"),
  lang2Code: z.string().optional().default("en"),
  lang3Code: z.string().optional().default("de"),
  lang1Text: z.string().trim().min(1, "Idioma 1 es obligatorio"),
  lang2Text: z.string().trim().min(1, "Idioma 2 es obligatorio"),
  lang3Text: z.string().optional().default(""),
  categoryId: z.string().trim().min(1, "Categoria obligatoria"),
  subcategories: subcategoriesSchema.optional().default([]),
  subcategory: z.string().trim().optional().default(""),
  status: cardStatusSchema,
  tags: z.array(z.string()).default([]),
  notes: z.string().optional().default(""),
  baseCardId: z.string().nullable().optional().default(null),
  variantLabel: z.string().optional().default(""),
  hint: z.string().optional().default(""),
  explanation: z.string().optional().default(""),
  audioLang1: z.string().optional(),
  audioLang2: z.string().optional(),
  audioLang3: z.string().optional(),
  variants: z.array(cardVariantLooseSchema).optional().default([]),
  linkedCardIds: z.array(z.string()).optional().default([]),
  source: z.enum(["manual", "import"]).optional().default("manual"),
}).transform(({ subcategory, subcategories, ...rest }) => ({
  ...rest,
  subcategories: subcategories.length > 0 ? subcategories : normalizeSubcategories(subcategory),
}));

export type Card = z.infer<typeof cardSchema>;
export type CardInput = z.infer<typeof cardInputSchema>;
export type CardStatus = z.infer<typeof cardStatusSchema>;
export type CardType = z.infer<typeof cardTypeSchema>;
export type CardVariant = z.infer<typeof cardVariantSchema>;
