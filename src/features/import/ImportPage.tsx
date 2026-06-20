import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Button,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from "@mui/material";
import { useMemo, useState } from "react";
import { createCategory, listCategories } from "@/shared/api/categoriesApi";
import { createCard, listCards } from "@/shared/api/cardsApi";
import { createImportLog } from "@/shared/api/importsApi";
import type { ImportError, ImportRow } from "@/shared/types/import";
import { parseImportFile } from "@/features/import/excelParser";
import { SectionCard } from "@/shared/ui/SectionCard";

type ImportPreview = {
  fileName: string;
  rows: ImportRow[];
  errors: ImportError[];
};

type ImportResult = {
  createdCategories: number;
  createdCards: number;
  skippedDuplicates: number;
};

function normalizeKey(input: string): string {
  return input.trim().toLowerCase();
}

function randomColorFromName(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }

  const color = (hash & 0x00ffffff).toString(16).toUpperCase();
  return `#${"000000".substring(0, 6 - color.length)}${color}`;
}

export function ImportPage() {
  const queryClient = useQueryClient();
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const [fatalError, setFatalError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<ImportResult | null>(null);

  const importMutation = useMutation({
    mutationFn: async (input: ImportPreview) => {
      const [categories, cards] = await Promise.all([
        queryClient.fetchQuery({ queryKey: ["categories"], queryFn: listCategories }),
        queryClient.fetchQuery({ queryKey: ["cards"], queryFn: listCards }),
      ]);

      const categoryByName = new Map<string, { id: string; name: string }>();
      categories.forEach((category) => {
        categoryByName.set(normalizeKey(category.name), { id: category.id, name: category.name });
      });

      let createdCategories = 0;
      for (const row of input.rows) {
        const key = normalizeKey(row.category);
        if (categoryByName.has(key)) {
          continue;
        }

        const created = await createCategory({
          name: row.category,
          color: randomColorFromName(row.category),
          description: "",
        });
        categoryByName.set(key, { id: created.id, name: created.name });
        createdCategories += 1;
      }

      const duplicateSet = new Set(
        cards.map((card) => {
          const categoryKey = normalizeKey(card.category?.name ?? card.categoryId);
          return `${card.type}|${categoryKey}|${normalizeKey(card.lang1Text)}|${normalizeKey(card.lang2Text)}`;
        }),
      );

      let createdCards = 0;
      let skippedDuplicates = 0;

      for (const row of input.rows) {
        const categoryKey = normalizeKey(row.category);
        const category = categoryByName.get(categoryKey);

        if (!category) {
          continue;
        }

        const uniqueKey = `${row.type}|${categoryKey}|${normalizeKey(row.lang1Text)}|${normalizeKey(row.lang2Text)}`;

        if (duplicateSet.has(uniqueKey)) {
          skippedDuplicates += 1;
          continue;
        }

        await createCard({
          type: row.type,
          lang1Code: "es",
          lang2Code: "en",
          lang3Code: "de",
          lang1Text: row.lang1Text,
          lang2Text: row.lang2Text,
          lang3Text: row.lang3Text,
          categoryId: category.id,
          subcategories: row.subcategories,
          status: "new",
          tags: row.tags,
          notes: row.notes,
          baseCardId: null,
          variantLabel: "",
          hint: row.hint,
          explanation: row.explanation,
          variants: row.variants,
          linkedCardIds: [],
          source: "import",
        });

        duplicateSet.add(uniqueKey);
        createdCards += 1;
      }

      await createImportLog({
        fileName: input.fileName,
        totalRows: input.rows.length + input.errors.length,
        validRows: input.rows.length,
        errorRows: input.errors.length,
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["categories"] }),
        queryClient.invalidateQueries({ queryKey: ["cards"] }),
      ]);

      return {
        createdCategories,
        createdCards,
        skippedDuplicates,
      };
    },
    onSuccess: (result) => {
      setLastResult(result);
    },
  });

  const previewRows = useMemo(() => preview?.rows.slice(0, 20) ?? [], [preview]);
  const previewErrors = useMemo(() => preview?.errors.slice(0, 20) ?? [], [preview]);

  return (
    <Stack spacing={2.5}>
      <Stack spacing={0.4}>
        <Typography variant="h5" fontWeight={700}>
          Importar Excel
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Carga archivos y revisa errores antes de confirmar la importacion.
        </Typography>
      </Stack>

      <SectionCard>
        <Stack spacing={1.75}>
          <Typography variant="body1">
            Carga un archivo .xlsx con hojas words y phrases. Columnas sugeridas: category, lang1, lang2, lang3,
            tags, notes.
          </Typography>

          <Button component="label" variant="contained" sx={{ width: "fit-content" }}>
            Seleccionar archivo
            <input
              hidden
              type="file"
              accept=".xlsx,.xls"
              onChange={async (event) => {
                const file = event.target.files?.[0];
                if (!file) {
                  return;
                }

                setFatalError(null);
                setLastResult(null);

                try {
                  const parsed = await parseImportFile(file);
                  setPreview({
                    fileName: file.name,
                    rows: parsed.validRows,
                    errors: parsed.errors,
                  });
                } catch {
                  setPreview(null);
                  setFatalError("No se pudo procesar el archivo. Revisa el formato Excel.");
                }
              }}
            />
          </Button>

          {fatalError ? <Alert severity="error">{fatalError}</Alert> : null}

          {preview ? (
            <Alert severity={preview.errors.length ? "warning" : "success"}>
              Archivo: {preview.fileName} | validas: {preview.rows.length} | con error: {preview.errors.length}
            </Alert>
          ) : null}

          {lastResult ? (
            <Alert severity="success">
              Importacion completada. categorias nuevas: {lastResult.createdCategories}, tarjetas creadas: {lastResult.createdCards}, duplicadas omitidas: {lastResult.skippedDuplicates}
            </Alert>
          ) : null}

          <Button
            variant="outlined"
            disabled={!preview || preview.rows.length === 0 || importMutation.isPending}
            onClick={async () => {
              if (!preview) {
                return;
              }
              await importMutation.mutateAsync(preview);
            }}
          >
            {importMutation.isPending ? "Importando..." : "Importar datos validos"}
          </Button>
        </Stack>
      </SectionCard>

      {preview ? (
        <SectionCard>
          <Stack spacing={1.5}>
            <Typography variant="h6">Preview (primeras 20 filas validas)</Typography>
            <TableContainer sx={{ overflowX: "auto" }}>
              <Table size="small" sx={{ minWidth: 780 }}>
                <TableHead>
                  <TableRow>
                    <TableCell>Tipo</TableCell>
                    <TableCell>Fila</TableCell>
                    <TableCell>Categoria</TableCell>
                    <TableCell>Subcategoria</TableCell>
                    <TableCell>Idioma 1</TableCell>
                    <TableCell>Idioma 2</TableCell>
                    <TableCell>Idioma 3</TableCell>
                    <TableCell>Tags</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {previewRows.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8}>Sin filas validas</TableCell>
                    </TableRow>
                  ) : null}
                  {previewRows.map((row) => (
                    <TableRow key={`${row.type}-${row.rowNumber}-${row.lang1Text}-${row.lang2Text}`}>
                      <TableCell>{row.type}</TableCell>
                      <TableCell>{row.rowNumber}</TableCell>
                      <TableCell>{row.category}</TableCell>
                      <TableCell>{row.subcategories.length ? row.subcategories.join(", ") : "-"}</TableCell>
                      <TableCell>{row.lang1Text}</TableCell>
                      <TableCell>{row.lang2Text}</TableCell>
                      <TableCell>{row.lang3Text || "-"}</TableCell>
                      <TableCell>{row.tags.join(", ") || "-"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Stack>
        </SectionCard>
      ) : null}

      {preview && preview.errors.length > 0 ? (
        <SectionCard>
          <Stack spacing={1.5}>
            <Typography variant="h6">Errores (primeros 20)</Typography>
            <TableContainer sx={{ overflowX: "auto" }}>
              <Table size="small" sx={{ minWidth: 520 }}>
                <TableHead>
                  <TableRow>
                    <TableCell>Hoja</TableCell>
                    <TableCell>Fila</TableCell>
                    <TableCell>Error</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {previewErrors.map((error) => (
                    <TableRow key={`${error.sheet}-${error.rowNumber}-${error.message}`}>
                      <TableCell>{error.sheet}</TableCell>
                      <TableCell>{error.rowNumber}</TableCell>
                      <TableCell>{error.message}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          </Stack>
        </SectionCard>
      ) : null}
    </Stack>
  );
}
