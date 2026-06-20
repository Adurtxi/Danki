import { apiDelete, apiGet, apiPatch, apiPost } from "@/shared/api/client";
import { categoryInputSchema, categorySchema, type Category, type CategoryInput } from "@/shared/types/category";

function normalizeCategory(record: unknown): Category | null {
  const parsed = categorySchema.safeParse(record);
  if (parsed.success) {
    return parsed.data;
  }

  if (!record || typeof record !== "object") {
    return null;
  }

  const raw = record as Record<string, unknown>;
  const fallback = categorySchema.safeParse({
    id: String(raw.id ?? crypto.randomUUID()),
    name: String(raw.name ?? "").trim(),
    color: String(raw.color ?? "#1E88E5"),
    description: String(raw.description ?? ""),
    createdAt: String(raw.createdAt ?? new Date().toISOString()),
  });

  return fallback.success ? fallback.data : null;
}

export async function listCategories(): Promise<Category[]> {
  const data = await apiGet<unknown>("/categories");

  if (!Array.isArray(data)) {
    return [];
  }

  return data
    .map(normalizeCategory)
    .filter((category): category is Category => category !== null)
    .sort((a, b) => a.name.localeCompare(b.name, "es", { sensitivity: "base" }));
}

export async function createCategory(input: CategoryInput): Promise<Category> {
  const parsed = categoryInputSchema.parse(input);

  return apiPost<Category, Category>("/categories", {
    id: crypto.randomUUID(),
    name: parsed.name,
    color: parsed.color,
    description: parsed.description ?? "",
    createdAt: new Date().toISOString(),
  });
}

export async function updateCategory(id: string, input: CategoryInput): Promise<Category> {
  const parsed = categoryInputSchema.parse(input);

  return apiPatch<Category, Partial<Category>>(`/categories/${id}`, {
    name: parsed.name,
    color: parsed.color,
    description: parsed.description ?? "",
  });
}

export async function deleteCategory(id: string): Promise<void> {
  await apiDelete(`/categories/${id}`);
}
