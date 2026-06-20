import { describe, expect, test } from "vitest";
import * as XLSX from "xlsx";
import { parseImportWorkbook } from "@/features/import/excelParser";

function buildWorkbook() {
  const workbook = XLSX.utils.book_new();

  const wordsData = [
    { category: "Comida", lang1: "apple", lang2: "manzana", tags: "fruit,food", notes: "basico" },
    { category: "Comida", lang1: "", lang2: "pan" },
  ];

  const phrasesData = [
    { category: "Viaje", lang1: "where is the station", lang2: "donde esta la estacion", tags: "transport" },
  ];

  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(wordsData), "words");
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(phrasesData), "phrases");

  return workbook;
}

describe("excelParser", () => {
  test("parses valid rows and reports invalid rows", () => {
    const workbook = buildWorkbook();
    const parsed = parseImportWorkbook(workbook);

    expect(parsed.validRows.length).toBe(2);
    expect(parsed.errors.length).toBe(1);

    expect(parsed.validRows[0]?.type).toBe("word");
    expect(parsed.validRows[0]?.category).toBe("Comida");
    expect(parsed.validRows[0]?.tags).toEqual(["fruit", "food"]);

    expect(parsed.validRows[1]?.type).toBe("phrase");
    expect(parsed.errors[0]?.sheet).toBe("words");
  });
});
