import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Box,
  Button,
  Checkbox,
  Divider,
  List,
  ListItemButton,
  ListItemText,
  Menu,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { type MouseEvent, useMemo, useState } from "react";
import { addCardToWordList, createWordList, listWordLists, removeCardFromWordList } from "@/shared/api/wordListsApi";

type AddToWordListButtonProps = {
  cardId: string;
  disabled?: boolean;
  size?: "small" | "medium" | "large";
  fullWidth?: boolean;
  variant?: "text" | "outlined" | "contained";
  label?: string;
  trigger?: "button" | "menuItem";
};

export function AddToWordListButton({
  cardId,
  disabled = false,
  size = "small",
  fullWidth = false,
  variant = "outlined",
  label = "Añadir a lista",
  trigger = "button",
}: AddToWordListButtonProps) {
  const queryClient = useQueryClient();
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [newListName, setNewListName] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const wordListsQuery = useQuery({
    queryKey: ["word-lists"],
    queryFn: listWordLists,
  });

  const sortedLists = useMemo(
    () => [...(wordListsQuery.data ?? [])].sort((a, b) => a.name.localeCompare(b.name, "es", { sensitivity: "base" })),
    [wordListsQuery.data],
  );

  const toggleMutation = useMutation({
    mutationFn: async ({ listId, selected }: { listId: string; selected: boolean }) =>
      selected ? removeCardFromWordList(listId, cardId) : addCardToWordList(listId, cardId),
    onSuccess: async (_updatedList, variables) => {
      setError(null);
      setFeedback(variables.selected ? "Eliminada de la lista" : "Anadida a la lista");
      await queryClient.invalidateQueries({ queryKey: ["word-lists"] });
    },
    onError: () => {
      setError("No se pudo actualizar la lista");
    },
  });

  const createAndAddMutation = useMutation({
    mutationFn: async (name: string) => {
      const trimmed = name.trim();
      const existing = sortedLists.find((item) => item.name.trim().toLowerCase() === trimmed.toLowerCase());

      if (existing) {
        await addCardToWordList(existing.id, cardId);
        return existing;
      }

      return createWordList({
        name: trimmed,
        cardIds: [cardId],
      });
    },
    onSuccess: async () => {
      setError(null);
      setFeedback("Lista creada y palabra anadida");
      setNewListName("");
      await queryClient.invalidateQueries({ queryKey: ["word-lists"] });
    },
    onError: () => {
      setError("No se pudo crear la lista");
    },
  });

  const filteredLists = useMemo(() => {
    const normalizedSearch = searchTerm.trim().toLowerCase();

    return sortedLists
      .filter((item) => item.name.toLowerCase().includes(normalizedSearch))
      .sort((a, b) => {
        const aSelected = a.cardIds.includes(cardId);
        const bSelected = b.cardIds.includes(cardId);

        if (aSelected !== bSelected) {
          return aSelected ? -1 : 1;
        }

        return a.name.localeCompare(b.name, "es", { sensitivity: "base" });
      });
  }, [cardId, searchTerm, sortedLists]);

  const isBusy = toggleMutation.isPending || createAndAddMutation.isPending;

  const openSelector = (event: MouseEvent<HTMLElement>) => {
    setFeedback(null);
    setError(null);
    setSearchTerm("");
    setAnchorEl(event.currentTarget);
  };

  return (
    <>
      {trigger === "menuItem" ? (
        <MenuItem disabled={disabled} onClick={openSelector}>
          <ListItemText primary={label} slotProps={{ primary: { variant: "body2" } }} />
        </MenuItem>
      ) : (
        <Button
          size={size}
          fullWidth={fullWidth}
          variant={variant}
          disabled={disabled}
          onClick={openSelector}
        >
          {label}
        </Button>
      )}

      <Menu
        anchorEl={anchorEl}
        open={Boolean(anchorEl)}
        onClose={() => setAnchorEl(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
      >
        <Box sx={{ width: 320, p: 1.25 }}>
          <Stack spacing={1}>
            <Typography variant="subtitle2">Listas de palabras</Typography>

            {feedback ? <Alert severity="success">{feedback}</Alert> : null}
            {error ? <Alert severity="error">{error}</Alert> : null}

            <TextField
              size="small"
              label="Buscar lista"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              disabled={isBusy}
              placeholder="Filtrar por nombre"
            />

            <List
              dense
              disablePadding
              sx={{
                maxHeight: 220,
                overflowY: "auto",
                border: (theme) => `1px solid ${theme.palette.divider}`,
                borderRadius: 1,
              }}
            >
              {wordListsQuery.isLoading ? (
                <Box sx={{ p: 1.25 }}>
                  <Typography variant="body2">Cargando listas...</Typography>
                </Box>
              ) : null}

              {!wordListsQuery.isLoading && filteredLists.length === 0 ? (
                <Box sx={{ p: 1.25 }}>
                  <Typography variant="body2" color="text.secondary">
                    {sortedLists.length === 0 ? "No hay listas" : "No hay coincidencias"}
                  </Typography>
                </Box>
              ) : null}

              {filteredLists.map((item) => {
                const selected = item.cardIds.includes(cardId);

                return (
                  <ListItemButton
                    key={item.id}
                    disabled={isBusy}
                    onClick={async () => {
                      await toggleMutation.mutateAsync({ listId: item.id, selected });
                    }}
                    sx={{
                      py: 0.2,
                      bgcolor: selected ? "action.selected" : undefined,
                    }}
                  >
                    <Checkbox edge="start" checked={selected} tabIndex={-1} disableRipple />
                    <ListItemText
                      primary={item.name}
                      secondary={selected ? "Seleccionada" : undefined}
                      slotProps={{
                        primary: { variant: "body2" },
                        secondary: { variant: "caption" },
                      }}
                    />
                  </ListItemButton>
                );
              })}
            </List>

            <Divider />

            <TextField
              size="small"
              label="Nueva lista"
              value={newListName}
              onChange={(event) => setNewListName(event.target.value)}
              disabled={isBusy}
              placeholder="Ej: Verbos frecuentes"
            />
            <Button
              size="small"
              variant="outlined"
              disabled={!newListName.trim() || isBusy}
              onClick={async () => {
                await createAndAddMutation.mutateAsync(newListName);
              }}
            >
              Crear y anadir
            </Button>
          </Stack>
        </Box>
      </Menu>
    </>
  );
}
