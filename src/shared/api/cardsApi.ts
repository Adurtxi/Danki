import { apiDelete, apiGet, apiPatch, apiPost } from "@/shared/api/client";
import { cardInputSchema, cardSchema, type Card, type CardInput } from "@/shared/types/card";
import type { Category } from "@/shared/types/category";
import { categorySchema } from "@/shared/types/category";
import { z } from "zod";

const cardWithCategorySchema = cardSchema.and(
  z.object({
    category: categorySchema.optional(),
  }),
);

const cardWithCategoryArraySchema = cardWithCategorySchema.array();
const cardArraySchema = cardSchema.array();
const categoryArraySchema = categorySchema.array();

export type CardWithCategory = Card & {
  category?: Category;
};

export async function listCards(): Promise<CardWithCategory[]> {
  const [cardsRaw, categoriesRaw] = await Promise.all([apiGet<unknown>("/cards"), apiGet<unknown>("/categories")]);

  const cards = cardArraySchema.parse(cardsRaw);
  const categories = categoryArraySchema.parse(categoriesRaw);
  const categoryById = new Map(categories.map((category) => [category.id, category]));

  const joined = cards.map((card) => ({
    ...card,
    category: categoryById.get(card.categoryId),
  }));

  return cardWithCategoryArraySchema
    .parse(joined)
    .sort((a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime());
}

export async function createCard(input: CardInput): Promise<Card> {
  const parsed = cardInputSchema.parse(input);
  const now = new Date().toISOString();

  return apiPost<Card, Card>("/cards", {
    id: crypto.randomUUID(),
    type: parsed.type,
    lang1Code: parsed.lang1Code,
    lang2Code: parsed.lang2Code,
    lang3Code: parsed.lang3Code,
    lang1Text: parsed.lang1Text,
    lang2Text: parsed.lang2Text,
    lang3Text: parsed.lang3Text ?? "",
    categoryId: parsed.categoryId,
    subcategories: parsed.subcategories ?? [],
    tags: parsed.tags,
    status: parsed.status,
    notes: parsed.notes ?? "",
    baseCardId: parsed.baseCardId ?? null,
    variantLabel: parsed.variantLabel ?? "",
    hint: parsed.hint ?? "",
    explanation: parsed.explanation ?? "",
    audioLang1: parsed.audioLang1 ?? "",
    audioLang2: parsed.audioLang2 ?? "",
    audioLang3: parsed.audioLang3 ?? "",
    variants: parsed.variants ?? [],
    linkedCardIds: parsed.linkedCardIds ?? [],
    source: parsed.source ?? "manual",
    createdAt: now,
    updatedAt: now,
  });
}

export async function updateCard(id: string, input: CardInput): Promise<Card> {
  const parsed = cardInputSchema.parse(input);

  return apiPatch<Card, Partial<Card>>(`/cards/${id}`, {
    type: parsed.type,
    lang1Code: parsed.lang1Code,
    lang2Code: parsed.lang2Code,
    lang3Code: parsed.lang3Code,
    lang1Text: parsed.lang1Text,
    lang2Text: parsed.lang2Text,
    lang3Text: parsed.lang3Text ?? "",
    categoryId: parsed.categoryId,
    subcategories: parsed.subcategories ?? [],
    tags: parsed.tags,
    status: parsed.status,
    notes: parsed.notes ?? "",
    baseCardId: parsed.baseCardId ?? null,
    variantLabel: parsed.variantLabel ?? "",
    hint: parsed.hint ?? "",
    explanation: parsed.explanation ?? "",
    audioLang1: parsed.audioLang1,
    audioLang2: parsed.audioLang2,
    audioLang3: parsed.audioLang3,
    variants: parsed.variants ?? [],
    linkedCardIds: parsed.linkedCardIds ?? [],
    updatedAt: new Date().toISOString(),
  });
}

export async function deleteCard(id: string): Promise<void> {
  await apiDelete(`/cards/${id}`);
}
