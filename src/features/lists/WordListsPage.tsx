import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Alert,
  Chip,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { listCards } from "@/shared/api/cardsApi";
import { listWordLists, removeCardFromWordList } from "@/shared/api/wordListsApi";
import { SectionCard } from "@/shared/ui/SectionCard";
import { getLanguageMeta } from "@/shared/lib/languages";
import { useMutation, useQueryClient } from "@tanstack/react-query";

type SortMode = "latestFirst" | "oldestFirst";

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "-";
  }
  return date.toLocaleString("es-ES", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function WordListsPage() {
  const [sortMode, setSortMode] = useState<SortMode>("latestFirst");
  const queryClient = useQueryClient();

  const wordListsQuery = useQuery({
    queryKey: ["word-lists"],
    queryFn: listWordLists,
  });

  const cardsQuery = useQuery({
    queryKey: ["cards"],
    queryFn: listCards,
  });

  const removeMutation = useMutation({
    mutationFn: async (input: { listId: string; cardId: string }) => removeCardFromWordList(input.listId, input.cardId),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["word-lists"] });
    },
  });

  const cardById = useMemo(() => new Map((cardsQuery.data ?? []).map((card) => [card.id, card])), [cardsQuery.data]);

  const orderedLists = useMemo(() => {
    const lists = [...(wordListsQuery.data ?? [])];
    lists.sort((a, b) => {
      const aTime = new Date(a.updatedAt).getTime();
      const bTime = new Date(b.updatedAt).getTime();
      if (sortMode === "latestFirst") {
        return bTime - aTime;
      }
      return aTime - bTime;
    });
    return lists;
  }, [sortMode, wordListsQuery.data]);

  return (
    <Stack spacing={2.5}>
      <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" spacing={1}>
        <Stack>
          <Typography variant="h5" fontWeight={700}>
            Listas de palabras
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Organiza palabras guardadas desde Tarjetas y Estudio.
          </Typography>
        </Stack>

        <TextField
          select
          size="small"
          label="Orden"
          value={sortMode}
          onChange={(event) => setSortMode(event.target.value as SortMode)}
          sx={{ minWidth: 230 }}
        >
          <MenuItem value="latestFirst">Ultimas a nuevas</MenuItem>
          <MenuItem value="oldestFirst">Nuevas a ultimas</MenuItem>
        </TextField>
      </Stack>

      {wordListsQuery.isError ? <Alert severity="error">No se pudieron cargar las listas.</Alert> : null}
      {cardsQuery.isError ? <Alert severity="error">No se pudieron cargar las tarjetas para mostrar las listas.</Alert> : null}

      {!wordListsQuery.isLoading && orderedLists.length === 0 ? (
        <SectionCard>
          <Typography variant="body1">No hay listas todavia. Usa "Añadir a lista" en Estudio o Tarjetas.</Typography>
        </SectionCard>
      ) : null}

      {orderedLists.map((list) => {
        const words = list.cardIds
          .map((cardId) => cardById.get(cardId))
          .filter((card) => Boolean(card && card.type === "word"));

        return (
          <SectionCard key={list.id}>
            <Stack spacing={1.2}>
              <Stack direction={{ xs: "column", md: "row" }} justifyContent="space-between" spacing={0.8}>
                <Stack>
                  <Typography variant="h6" fontWeight={700}>
                    {list.name}
                  </Typography>
                  <Typography variant="body2" color="text.secondary">
                    {words.length} palabra(s) | creada: {formatDate(list.createdAt)} | actualizada: {formatDate(list.updatedAt)}
                  </Typography>
                </Stack>
              </Stack>

              <Paper elevation={0} sx={{ p: 1.2, border: (theme) => `1px solid ${theme.palette.divider}` }}>
                <Stack direction="row" spacing={0.8} useFlexGap flexWrap="wrap">
                  {words.length === 0 ? <Typography variant="body2">Sin palabras disponibles.</Typography> : null}

                  {words.map((card) => {
                    if (!card) {
                      return null;
                    }

                    const lang1 = getLanguageMeta(card.lang1Code);
                    const lang2 = getLanguageMeta(card.lang2Code);

                    return (
                      <Chip
                        key={`${list.id}-${card.id}`}
                        label={`${lang1.flag} ${card.lang1Text} -> ${lang2.flag} ${card.lang2Text}`}
                        onDelete={() => {
                          void removeMutation.mutateAsync({ listId: list.id, cardId: card.id });
                        }}
                      />
                    );
                  })}
                </Stack>
              </Paper>
            </Stack>
          </SectionCard>
        );
      })}

      {removeMutation.isError ? <Alert severity="error">No se pudo quitar la palabra de la lista.</Alert> : null}
      {removeMutation.isPending ? <Alert severity="info">Actualizando lista...</Alert> : null}
    </Stack>
  );
}
