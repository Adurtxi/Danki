import { z } from "zod";

export const categorySchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  description: z.string(),
  createdAt: z.string(),
});

export const categoryInputSchema = z.object({
  name: z.string().trim().min(1, "El nombre es obligatorio").max(60, "Maximo 60 caracteres"),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Color hex invalido"),
  description: z.string().max(200, "Maximo 200 caracteres").optional().default(""),
});

export type Category = z.infer<typeof categorySchema>;
export type CategoryInput = z.infer<typeof categoryInputSchema>;
