import * as XLSX from "xlsx";
import { importRowSchema, type ImportError, type ImportRow } from "@/shared/types/import";
import type { CardType } from "@/shared/types/card";

type ParseResult = {
  validRows: ImportRow[];
  errors: ImportError[];
};

function normalizeHeader(input: string): string {
  return input.trim().toLowerCase().replace(/\s+/g, "").replace(/[_-]/g, "");
}

function pickValue(record: Record<string, unknown>, keys: string[]): string {
  for (const key of keys) {
    if (record[key] !== undefined && record[key] !== null) {
      return String(record[key]).trim();
    }
  }
  return "";
}

function parseTags(tagsRaw: string): string[] {
  if (!tagsRaw) {
    return [];
  }

  return tagsRaw
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function parseVariants(variantsRaw: string): string[] {
  if (!variantsRaw) {
    return [];
  }

  return variantsRaw
    .split(/[;,]/)
    .map((variant) => variant.trim())
    .filter(Boolean);
}

function parseSubcategories(subcategoriesRaw: string): string[] {
  if (!subcategoriesRaw) {
    return [];
  }

  return subcategoriesRaw
    .split(/[;,]/)
    .map((value) => value.trim())
    .filter(Boolean);
}

function parseSheetRows(workbook: XLSX.WorkBook, sheetName: string, type: CardType): ParseResult {
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) {
    return { validRows: [], errors: [] };
  }

  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: "",
    raw: false,
  });

  const errors: ImportError[] = [];
  const validRows: ImportRow[] = [];

  rows.forEach((rawRow, index) => {
    const normalizedRecord: Record<string, unknown> = {};

    Object.entries(rawRow).forEach(([key, value]) => {
      normalizedRecord[normalizeHeader(key)] = value;
    });

    const rowNumber = index + 2;

    const candidate = {
      type,
      rowNumber,
      category: pickValue(normalizedRecord, ["category", "categoria"]),
      subcategories: parseSubcategories(pickValue(normalizedRecord, ["subcategory", "subcategoria", "subcategories", "subcategorias"])),
      lang1Text: pickValue(normalizedRecord, ["lang1", "idioma1", "word1", "texto1", "source"]),
      lang2Text: pickValue(normalizedRecord, ["lang2", "idioma2", "word2", "texto2", "target"]),
      lang3Text: pickValue(normalizedRecord, ["lang3", "idioma3", "word3", "texto3"]),
      tags: parseTags(pickValue(normalizedRecord, ["tags", "etiquetas"])),
      notes: pickValue(normalizedRecord, ["notes", "nota", "notas"]),
      hint: pickValue(normalizedRecord, ["hint", "ayuda", "descripcioncorta", "shortdescription"]),
      explanation: pickValue(normalizedRecord, ["explanation", "explicacion", "descripcionlarga", "longdescription"]),
      variants: parseVariants(pickValue(normalizedRecord, ["variants", "variantes"])),
    };

    const parsed = importRowSchema.safeParse(candidate);

    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      errors.push({
        sheet: sheetName,
        rowNumber,
        message: firstIssue?.message ?? "Fila invalida",
      });
      return;
    }

    validRows.push(parsed.data);
  });

  return { validRows, errors };
}

export function parseImportWorkbook(workbook: XLSX.WorkBook): ParseResult {
  const sheetNames = workbook.SheetNames ?? [];

  const parsed = sheetNames.map((sheetName) => {
    const normalized = normalizeHeader(sheetName);
    const type: CardType = normalized.includes("phrase") || normalized.includes("frase") ? "phrase" : "word";
    return parseSheetRows(workbook, sheetName, type);
  });

  return {
    validRows: parsed.flatMap((result) => result.validRows),
    errors: parsed.flatMap((result) => result.errors),
  };
}

export function parseImportFile(file: File): Promise<ParseResult> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();

    reader.onload = () => {
      try {
        const data = reader.result;
        if (!data) {
          reject(new Error("No se pudo leer el archivo"));
          return;
        }

        const workbook = XLSX.read(data, { type: "array" });

        resolve(parseImportWorkbook(workbook));
      } catch (error) {
        reject(error);
      }
    };

    reader.onerror = () => reject(reader.error ?? new Error("No se pudo procesar el archivo"));
    reader.readAsArrayBuffer(file);
  });
}
