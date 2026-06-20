import { apiGet, apiPatch, apiPost } from "@/shared/api/client";
import { type WordList, type WordListInput, wordListInputSchema, wordListSchema } from "@/shared/types/wordList";

const wordListArraySchema = wordListSchema.array();

export async function listWordLists(): Promise<WordList[]> {
  const data = await apiGet<unknown>("/wordLists");
  return wordListArraySchema.parse(data);
}

export async function createWordList(input: WordListInput): Promise<WordList> {
  const parsed = wordListInputSchema.parse(input);
  const now = new Date().toISOString();

  return apiPost<WordList, WordList>("/wordLists", {
    id: crypto.randomUUID(),
    name: parsed.name,
    cardIds: Array.from(new Set(parsed.cardIds ?? [])),
    createdAt: now,
    updatedAt: now,
  });
}

export async function addCardToWordList(listId: string, cardId: string): Promise<WordList> {
  const current = await apiGet<unknown>(`/wordLists/${listId}`);
  const parsed = wordListSchema.parse(current);

  const cardIds = parsed.cardIds.includes(cardId) ? parsed.cardIds : [...parsed.cardIds, cardId];

  return apiPatch<WordList, Partial<WordList>>(`/wordLists/${listId}`, {
    cardIds,
    updatedAt: new Date().toISOString(),
  });
}

export async function removeCardFromWordList(listId: string, cardId: string): Promise<WordList> {
  const current = await apiGet<unknown>(`/wordLists/${listId}`);
  const parsed = wordListSchema.parse(current);

  return apiPatch<WordList, Partial<WordList>>(`/wordLists/${listId}`, {
    cardIds: parsed.cardIds.filter((id) => id !== cardId),
    updatedAt: new Date().toISOString(),
  });
}
