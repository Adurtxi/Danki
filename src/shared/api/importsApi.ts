import { apiPost } from "@/shared/api/client";

export type ImportLogInput = {
  fileName: string;
  totalRows: number;
  validRows: number;
  errorRows: number;
};

export async function createImportLog(input: ImportLogInput): Promise<void> {
  await apiPost("/imports", {
    id: crypto.randomUUID(),
    fileName: input.fileName,
    importedAt: new Date().toISOString(),
    totalRows: input.totalRows,
    validRows: input.validRows,
    errorRows: input.errorRows,
  });
}
