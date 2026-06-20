import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Box,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from "@mui/material";
import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { categoryInputSchema, type Category, type CategoryInput } from "@/shared/types/category";
import { createCategory, deleteCategory, listCategories, updateCategory } from "@/shared/api/categoriesApi";
import { SectionCard } from "@/shared/ui/SectionCard";

type CategoryFormProps = {
  open: boolean;
  editing: Category | null;
  onClose: () => void;
  onSubmit: (values: CategoryInput) => Promise<void>;
};

const COLOR_OPTIONS = [
  "#E53935",
  "#D81B60",
  "#8E24AA",
  "#5E35B1",
  "#3949AB",
  "#1E88E5",
  "#039BE5",
  "#00ACC1",
  "#00897B",
  "#43A047",
  "#7CB342",
  "#C0CA33",
  "#FDD835",
  "#FFB300",
  "#FB8C00",
  "#F4511E",
  "#6D4C41",
  "#757575",
  "#546E7A",
  "#2E7D32",
];

function CategoryFormDialog({ open, editing, onClose, onSubmit }: CategoryFormProps) {
  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CategoryInput>({
    resolver: zodResolver(categoryInputSchema),
    defaultValues: {
      name: "",
      color: "#1E88E5",
      description: "",
    },
  });

  useEffect(() => {
    if (!open) {
      return;
    }

    reset({
      name: editing?.name ?? "",
      color: editing?.color ?? "#1E88E5",
      description: editing?.description ?? "",
    });
  }, [editing, open, reset]);

  const selectedColor = watch("color");

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{editing ? "Editar categoria" : "Nueva categoria"}</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <input type="hidden" {...register("color")} />
          <TextField
            label="Nombre"
            {...register("name")}
            error={Boolean(errors.name)}
            helperText={errors.name?.message}
          />
          <TextField
            label="Color"
            value={selectedColor}
            InputProps={{ readOnly: true }}
            error={Boolean(errors.color)}
            helperText={errors.color?.message ?? "Selecciona 1 color"}
          />
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: "repeat(10, minmax(0, 1fr))",
              gap: 1,
            }}
          >
            {COLOR_OPTIONS.map((color) => {
              const isSelected = selectedColor === color;

              return (
                <IconButton
                  key={color}
                  onClick={() => setValue("color", color, { shouldValidate: true, shouldDirty: true })}
                  size="small"
                  aria-label={`Seleccionar color ${color}`}
                  sx={{
                    width: 28,
                    height: 28,
                    borderRadius: "50%",
                    bgcolor: color,
                    border: isSelected ? "3px solid #111" : "1px solid rgba(0,0,0,0.18)",
                    transform: isSelected ? "scale(1.12)" : "scale(1)",
                    transition: "all 120ms ease",
                    "&:hover": {
                      bgcolor: color,
                    },
                  }}
                />
              );
            })}
          </Box>
          <TextField
            label="Descripcion"
            multiline
            minRows={2}
            {...register("description")}
            error={Boolean(errors.description)}
            helperText={errors.description?.message}
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancelar</Button>
        <Button onClick={handleSubmit((values) => onSubmit(values))} variant="contained" disabled={isSubmitting}>
          Guardar
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export function CategoriesPage() {
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: listCategories,
  });

  const createMutation = useMutation({
    mutationFn: createCategory,
    onSuccess: (created) => {
      setErrorMessage(null);
      setFeedback("Categoria creada");
      queryClient.setQueryData<Category[]>(["categories"], (prev) => {
        const next = [...(prev ?? []), created];
        return next.sort((a, b) => a.name.localeCompare(b.name, "es", { sensitivity: "base" }));
      });
      queryClient.invalidateQueries({ queryKey: ["categories"] });
    },
    onError: (error) => {
      setErrorMessage(error instanceof Error ? error.message : "No se pudo crear la categoria");
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, input }: { id: string; input: CategoryInput }) => updateCategory(id, input),
    onSuccess: (updated) => {
      setErrorMessage(null);
      setFeedback("Categoria actualizada");
      queryClient.setQueryData<Category[]>(["categories"], (prev) => {
        const next = (prev ?? []).map((item) => (item.id === updated.id ? updated : item));
        return next.sort((a, b) => a.name.localeCompare(b.name, "es", { sensitivity: "base" }));
      });
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      queryClient.invalidateQueries({ queryKey: ["cards"] });
    },
    onError: (error) => {
      setErrorMessage(error instanceof Error ? error.message : "No se pudo actualizar la categoria");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteCategory,
    onSuccess: (_void, deletedId) => {
      setErrorMessage(null);
      setFeedback("Categoria eliminada");
      queryClient.setQueryData<Category[]>(["categories"], (prev) =>
        (prev ?? []).filter((item) => item.id !== deletedId),
      );
      queryClient.invalidateQueries({ queryKey: ["categories"] });
      queryClient.invalidateQueries({ queryKey: ["cards"] });
    },
    onError: (error) => {
      setErrorMessage(error instanceof Error ? error.message : "No se pudo eliminar la categoria");
    },
  });

  const submitCategory = async (values: CategoryInput) => {
    if (editing) {
      await updateMutation.mutateAsync({ id: editing.id, input: values });
    } else {
      await createMutation.mutateAsync(values);
    }

    setDialogOpen(false);
    setEditing(null);
  };

  const isLoading = categoriesQuery.isLoading;
  const categories = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data]);

  return (
    <Stack spacing={2.5}>
      <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ xs: "stretch", sm: "center" }} spacing={1.25}>
        <Stack spacing={0.4}>
          <Typography variant="h5" fontWeight={700}>
            Categorias
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Organiza tus tarjetas por temas y colores.
          </Typography>
        </Stack>
        <Button
          variant="contained"
          sx={{ width: { xs: "100%", sm: "auto" } }}
          onClick={() => {
            setEditing(null);
            setDialogOpen(true);
          }}
        >
          Nueva categoria
        </Button>
      </Stack>

      {feedback ? <Alert severity="success">{feedback}</Alert> : null}
      {categoriesQuery.isError ? <Alert severity="error">No se pudieron cargar categorias</Alert> : null}
      {errorMessage ? <Alert severity="error">{errorMessage}</Alert> : null}

      <SectionCard sx={{ p: 0, overflow: "hidden" }}>
        <TableContainer sx={{ overflowX: "auto" }}>
          <Table size="small" sx={{ minWidth: 640 }}>
            <TableHead>
              <TableRow>
                <TableCell>Nombre</TableCell>
                <TableCell>Color</TableCell>
                <TableCell>Descripcion</TableCell>
                <TableCell align="right">Acciones</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={4}>Cargando...</TableCell>
                </TableRow>
              ) : null}
              {!isLoading && categories.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4}>Sin categorias</TableCell>
                </TableRow>
              ) : null}
              {categories.map((category) => (
                <TableRow key={category.id} hover>
                  <TableCell>{category.name}</TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <IconButton size="small" disableRipple sx={{ bgcolor: category.color, borderRadius: 1 }} />
                      <Typography variant="body2">{category.color}</Typography>
                    </Stack>
                  </TableCell>
                  <TableCell>{category.description || "-"}</TableCell>
                  <TableCell align="right">
                    <Stack direction="row" spacing={1} justifyContent="flex-end">
                      <Button
                        size="small"
                        onClick={() => {
                          setEditing(category);
                          setDialogOpen(true);
                        }}
                      >
                        Editar
                      </Button>
                      <Button
                        size="small"
                        color="error"
                        onClick={async () => {
                          const confirmed = window.confirm(
                            `Eliminar categoria \"${category.name}\"? Esta accion no elimina tarjetas asociadas.`,
                          );
                          if (!confirmed) {
                            return;
                          }
                          await deleteMutation.mutateAsync(category.id);
                        }}
                      >
                        Eliminar
                      </Button>
                    </Stack>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      </SectionCard>

      <CategoryFormDialog
        open={dialogOpen}
        editing={editing}
        onClose={() => setDialogOpen(false)}
        onSubmit={submitCategory}
      />
    </Stack>
  );
}
