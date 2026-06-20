import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, FormControlLabel, MenuItem, Paper, Stack, Switch, TextField, Typography } from "@mui/material";
import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { LANGUAGE_OPTIONS, getLanguageMeta } from "@/shared/lib/languages";
import { getMainSettings, updateMainSettings } from "@/shared/api/settingsApi";

const formSchema = z
  .object({
    studyQueueMode: z.enum(["dailyLimit", "all"]),
    language1Code: z.string().min(2),
    language2Code: z.string().min(2),
    language3Code: z.string().min(2),
  })
  .superRefine((values, ctx) => {
    if (values.language1Code === values.language2Code) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["language2Code"],
        message: "Idioma 1 e Idioma 2 no pueden ser iguales",
      });
    }

    if (values.language1Code === values.language3Code) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["language3Code"],
        message: "Idioma 1 e Idioma 3 no pueden ser iguales",
      });
    }

    if (values.language2Code === values.language3Code) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["language3Code"],
        message: "Idioma 2 e Idioma 3 no pueden ser iguales",
      });
    }
  });

type FormValues = z.infer<typeof formSchema>;

export function SettingsPage() {
  const queryClient = useQueryClient();
  const [feedback, setFeedback] = useState<string | null>(null);

  const settingsQuery = useQuery({
    queryKey: ["settings", "main"],
    queryFn: getMainSettings,
  });

  const {
    control,
    handleSubmit,
    reset,
    watch,
    formState: { isSubmitting, errors },
  } = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      studyQueueMode: "dailyLimit",
      language1Code: "es",
      language2Code: "en",
      language3Code: "de",
    },
  });

  useEffect(() => {
    if (!settingsQuery.data) {
      return;
    }

    reset({
      studyQueueMode: settingsQuery.data.studyQueueMode ?? "dailyLimit",
      language1Code: settingsQuery.data.language1Code,
      language2Code: settingsQuery.data.language2Code,
      language3Code: settingsQuery.data.language3Code,
    });
  }, [reset, settingsQuery.data]);

  const mutation = useMutation({
    mutationFn: updateMainSettings,
    onSuccess: (updated) => {
      setFeedback("Configuracion guardada");
      queryClient.setQueryData(["settings", "main"], updated);
      queryClient.invalidateQueries({ queryKey: ["settings", "main"] });
    },
  });

  const language1Code = watch("language1Code");
  const language2Code = watch("language2Code");
  const language3Code = watch("language3Code");
  const studyQueueMode = watch("studyQueueMode");

  return (
    <Stack spacing={2.5}>
      <Typography variant="h5" fontWeight={700}>
        Configuracion
      </Typography>

      {feedback ? <Alert severity="success">{feedback}</Alert> : null}
      {settingsQuery.isError ? <Alert severity="error">No se pudo cargar la configuracion</Alert> : null}
      {mutation.isError ? <Alert severity="error">No se pudo guardar la configuracion</Alert> : null}

      <Paper elevation={0} sx={{ p: 2.5, borderRadius: 3 }}>
        <Stack spacing={2}>
          <Typography variant="h6">Modo de sesion</Typography>
          <Typography color="text.secondary" variant="body2">
            Elige si quieres practicar todas las tarjetas disponibles o respetar los limites diarios.
          </Typography>

          <Controller
            name="studyQueueMode"
            control={control}
            render={({ field }) => (
              <FormControlLabel
                control={
                  <Switch
                    checked={field.value === "all"}
                    onChange={(_event, checked) => field.onChange(checked ? "all" : "dailyLimit")}
                  />
                }
                label={field.value === "all" ? "Todas" : "Limite diario"}
              />
            )}
          />

          <Alert severity="info">
            {studyQueueMode === "all"
              ? "En estudio se cargaran todas las tarjetas disponibles."
              : "En estudio se aplicaran los limites diarios configurados."}
          </Alert>

          <Typography variant="h6">Idiomas de tarjetas</Typography>
          <Typography color="text.secondary" variant="body2">
            Define que significa Idioma 1, 2 y 3. Al crear tarjetas, los inputs usaran estos nombres.
          </Typography>

          <Stack direction={{ xs: "column", md: "row" }} spacing={1.5}>
            <Controller
              name="language1Code"
              control={control}
              render={({ field }) => (
                <TextField
                  label="Idioma 1"
                  select
                  value={field.value}
                  onChange={field.onChange}
                  fullWidth
                  error={Boolean(errors.language1Code)}
                  helperText={errors.language1Code?.message}
                >
                  {LANGUAGE_OPTIONS.map((lang) => (
                    <MenuItem key={`s1-${lang.code}`} value={lang.code}>{`${lang.flag} ${lang.label}`}</MenuItem>
                  ))}
                </TextField>
              )}
            />
            <Controller
              name="language2Code"
              control={control}
              render={({ field }) => (
                <TextField
                  label="Idioma 2"
                  select
                  value={field.value}
                  onChange={field.onChange}
                  fullWidth
                  error={Boolean(errors.language2Code)}
                  helperText={errors.language2Code?.message}
                >
                  {LANGUAGE_OPTIONS.map((lang) => (
                    <MenuItem key={`s2-${lang.code}`} value={lang.code}>{`${lang.flag} ${lang.label}`}</MenuItem>
                  ))}
                </TextField>
              )}
            />
            <Controller
              name="language3Code"
              control={control}
              render={({ field }) => (
                <TextField
                  label="Idioma 3"
                  select
                  value={field.value}
                  onChange={field.onChange}
                  fullWidth
                  error={Boolean(errors.language3Code)}
                  helperText={errors.language3Code?.message}
                >
                  {LANGUAGE_OPTIONS.map((lang) => (
                    <MenuItem key={`s3-${lang.code}`} value={lang.code}>{`${lang.flag} ${lang.label}`}</MenuItem>
                  ))}
                </TextField>
              )}
            />
          </Stack>

          <Alert severity="info">
            {`Configuracion actual: ${getLanguageMeta(language1Code).flag} ${getLanguageMeta(language1Code).label}, ${getLanguageMeta(language2Code).flag} ${getLanguageMeta(language2Code).label}, ${getLanguageMeta(language3Code).flag} ${getLanguageMeta(language3Code).label}`}
          </Alert>

          <Button
            variant="contained"
            sx={{ width: "fit-content" }}
            disabled={isSubmitting || mutation.isPending}
            onClick={handleSubmit(async (values) => {
              await mutation.mutateAsync(values);
            })}
          >
            Guardar configuracion
          </Button>
        </Stack>
      </Paper>
    </Stack>
  );
}
