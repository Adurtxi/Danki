import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Alert,
  Autocomplete,
  Button,
  ButtonGroup,
  Checkbox,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Drawer,
  IconButton,
  ListItemIcon,
  ListItemText,
  Menu,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TablePagination,
  TableRow,
  TableContainer,
  TextField,
  Typography,
} from "@mui/material";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import useMediaQuery from "@mui/material/useMediaQuery";
import { alpha, useTheme } from "@mui/material/styles";
import {
  IconArrowLeft,
  IconChevronDown,
  IconColumns3,
  IconCopy,
  IconDotsVertical,
  IconEdit,
  IconListDetails,
  IconVolume,
  IconTrash,
} from "@tabler/icons-react";
import { Controller, useForm } from "react-hook-form";
import { z } from "zod";
import { listCategories } from "@/shared/api/categoriesApi";
import { createCard, deleteCard, listCards, updateCard, type CardWithCategory } from "@/shared/api/cardsApi";
import { getMainSettings } from "@/shared/api/settingsApi";
import { cardStatusSchema, cardTypeSchema, type CardInput } from "@/shared/types/card";
import { useUiStore } from "@/store/uiStore";
import { getLanguageMeta } from "@/shared/lib/languages";
import { SectionCard } from "@/shared/ui/SectionCard";
import { AddToWordListButton } from "@/shared/ui/AddToWordListButton";

const cardFormSchema = z.object({
  type: cardTypeSchema,
  lang1Text: z.string().trim().min(1, "Idioma 1 es obligatorio"),
  lang2Text: z.string().trim().min(1, "Idioma 2 es obligatorio"),
  lang3Text: z.string().optional().default(""),
  categoryId: z.string().trim().min(1, "Categoria obligatoria"),
  subcategories: z.array(z.string().trim().min(1)).optional().default([]),
  status: cardStatusSchema,
  tagsText: z.string().optional().default(""),
  notes: z.string().optional().default(""),
  variantLabel: z.string().optional().default(""),
  hint: z.string().optional().default(""),
  explanation: z.string().optional().default(""),
  audioLang1: z.string().optional().default(""),
  audioLang2: z.string().optional().default(""),
  audioLang3: z.string().optional().default(""),
  linkedCardIds: z.array(z.string()).optional().default([]),
});

type CardFormValues = z.infer<typeof cardFormSchema>;
type NewCardTypeSeed = "word" | "phrase";

type QuickWordCreateInput = {
  lang1Text: string;
  lang2Text: string;
  lang3Text: string;
  categoryId: string;
  subcategories: string[];
  status: "new" | "learning" | "review" | "mastered";
};

type AudioFieldKey = "audioLang1" | "audioLang2" | "audioLang3";

type CardFormProps = {
  open: boolean;
  editing: CardWithCategory | null;
  variantSeed: CardWithCategory | null;
  phraseSeedWord: CardWithCategory | null;
  newTypeSeed: NewCardTypeSeed | null;
  allCards: CardWithCategory[];
  categories: Array<{ id: string; name: string }>;
  subcategoryOptions: string[];
  languageSlots: {
    language1Code: string;
    language2Code: string;
    language3Code: string;
  };
  onQuickCreateWord: (input: QuickWordCreateInput) => Promise<CardWithCategory>;
  onOpenCardForEdit: (card: CardWithCategory) => void;
  onClose: () => void;
  onSubmit: (values: CardFormValues) => Promise<void>;
};

function CardFormDialog({
  open,
  editing,
  variantSeed,
  phraseSeedWord,
  newTypeSeed,
  allCards,
  categories,
  subcategoryOptions,
  languageSlots,
  onQuickCreateWord,
  onOpenCardForEdit,
  onClose,
  onSubmit,
}: CardFormProps) {
  const firstCategoryId = categories[0]?.id ?? "";
  const categoryIds = useMemo(() => new Set(categories.map((category) => category.id)), [categories]);
  const [recordingField, setRecordingField] = useState<AudioFieldKey | null>(null);
  const [showAdvancedFields, setShowAdvancedFields] = useState(false);
  const [quickWordDialogOpen, setQuickWordDialogOpen] = useState(false);
  const [quickWordSaving, setQuickWordSaving] = useState(false);
  const [quickCreatedWords, setQuickCreatedWords] = useState<CardWithCategory[]>([]);
  const [quickWordDraft, setQuickWordDraft] = useState<QuickWordCreateInput>({
    lang1Text: "",
    lang2Text: "",
    lang3Text: "",
    categoryId: firstCategoryId,
    subcategories: [],
    status: "new",
  });
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  const resolveInitialCategoryId = useCallback(
    (candidate: string | null | undefined) => {
      if (candidate && categoryIds.has(candidate)) {
        return candidate;
      }
      return firstCategoryId;
    },
    [categoryIds, firstCategoryId],
  );

  const {
    register,
    control,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<CardFormValues>({
    resolver: zodResolver(cardFormSchema),
    defaultValues: {
      type: "word",
      lang1Text: "",
      lang2Text: "",
      lang3Text: "",
      categoryId: firstCategoryId,
      subcategories: [],
      status: "new",
      tagsText: "",
      notes: "",
      variantLabel: "",
      hint: "",
      explanation: "",
      audioLang1: "",
      audioLang2: "",
      audioLang3: "",
      linkedCardIds: [],
    },
  });

  const selectedType = watch("type");
  const selectedLinkedCardIds = watch("linkedCardIds") ?? [];

  useEffect(() => {
    if (!open) {
      return;
    }

    reset({
      type: editing?.type ?? (phraseSeedWord ? "phrase" : (variantSeed?.type ?? (newTypeSeed ?? "word"))),
      lang1Text: editing ? (editing.lang1Text ?? "") : "",
      lang2Text: editing ? (editing.lang2Text ?? "") : "",
      lang3Text: editing ? (editing.lang3Text ?? "") : "",
      categoryId: resolveInitialCategoryId(editing?.categoryId ?? phraseSeedWord?.categoryId ?? variantSeed?.categoryId),
      subcategories: editing?.subcategories ?? phraseSeedWord?.subcategories ?? variantSeed?.subcategories ?? [],
      status: editing?.status ?? phraseSeedWord?.status ?? variantSeed?.status ?? "new",
      tagsText: editing ? (editing.tags.join(", ") ?? "") : (variantSeed?.tags.join(", ") ?? ""),
      notes: editing ? (editing.notes ?? "") : (variantSeed?.notes ?? ""),
      variantLabel: editing?.variantLabel ?? "",
      hint: editing ? (editing.hint ?? "") : (variantSeed?.hint ?? ""),
      explanation: editing ? (editing.explanation ?? "") : (variantSeed?.explanation ?? ""),
      audioLang1: editing ? (editing.audioLang1 ?? "") : (variantSeed?.audioLang1 ?? ""),
      audioLang2: editing ? (editing.audioLang2 ?? "") : (variantSeed?.audioLang2 ?? ""),
      audioLang3: editing ? (editing.audioLang3 ?? "") : (variantSeed?.audioLang3 ?? ""),
      linkedCardIds: editing?.linkedCardIds ?? (phraseSeedWord ? [phraseSeedWord.id] : []),
    });
    setShowAdvancedFields(false);
    setQuickCreatedWords([]);
  }, [editing, newTypeSeed, open, phraseSeedWord, reset, resolveInitialCategoryId, variantSeed]);

  const lang1Meta = getLanguageMeta(languageSlots.language1Code);
  const lang2Meta = getLanguageMeta(languageSlots.language2Code);
  const lang3Meta = getLanguageMeta(languageSlots.language3Code);
  const phraseLang1 = watch("lang1Text");
  const phraseLang2 = watch("lang2Text");
  const phraseLang3 = watch("lang3Text");
  const phraseCategoryId = watch("categoryId");
  const phraseStatus = watch("status");
  const phraseSubcategories = watch("subcategories") ?? [];
  const wordLang1 = watch("lang1Text");
  const wordLang2 = watch("lang2Text");
  const wordLang3 = watch("lang3Text");

  const selectableWordCards = useMemo(() => {
    const combined = [...allCards, ...quickCreatedWords];
    const uniqueById = new Map(combined.map((card) => [card.id, card]));

    return Array.from(uniqueById.values()).filter((card) => card.type === "word" && card.id !== editing?.id);
  }, [allCards, editing?.id, quickCreatedWords]);

  const selectablePhraseCards = useMemo(
    () => allCards.filter((card) => card.type === "phrase" && card.id !== editing?.id),
    [allCards, editing?.id],
  );

  const phraseCardsUsingCurrentWord = useMemo(() => {
    if (!editing || editing.type !== "word") {
      return [] as CardWithCategory[];
    }

    return allCards.filter(
      (card) => card.type === "phrase" && (card.linkedCardIds ?? []).includes(editing.id),
    );
  }, [allCards, editing]);

  const autoLinkWordsFromPhrase = useCallback(() => {
    if (selectedType !== "phrase") {
      return;
    }

    const candidateSet = new Set<string>();
    const phraseText = `${phraseLang1 ?? ""} ${phraseLang2 ?? ""} ${phraseLang3 ?? ""}`;
    const phraseNormalized = normalizeSearchToken(phraseText);
    const tokenSet = new Set(extractTokens(phraseText));

    selectableWordCards.forEach((card) => {
      const variants = [card.lang1Text, card.lang2Text, card.lang3Text ?? ""];
      const hasMatch = variants.some((variantText) => {
        const normalized = normalizeSearchToken(variantText);
        if (!normalized) {
          return false;
        }

        return tokenSet.has(normalized) || phraseNormalized.includes(normalized);
      });

      if (hasMatch) {
        candidateSet.add(card.id);
      }
    });

    const merged = Array.from(new Set([...(selectedLinkedCardIds ?? []), ...candidateSet]));
    setValue("linkedCardIds", merged, { shouldDirty: true });
  }, [phraseLang1, phraseLang2, phraseLang3, selectableWordCards, selectedLinkedCardIds, selectedType, setValue]);

  const suggestedWordCardsFromLang3 = useMemo(() => {
    if (selectedType !== "phrase") {
      return [] as CardWithCategory[];
    }

    const phraseLang3Text = phraseLang3 ?? "";
    const phraseLang3Normalized = normalizeSearchToken(phraseLang3Text);
    const tokenSet = new Set(extractTokens(phraseLang3Text));

    if (!phraseLang3Normalized) {
      return [] as CardWithCategory[];
    }

    return selectableWordCards
      .filter((wordCard) => {
        const normalizedWordLang3 = normalizeSearchToken(wordCard.lang3Text ?? "");
        if (!normalizedWordLang3) {
          return false;
        }

        return tokenSet.has(normalizedWordLang3) || phraseLang3Normalized.includes(normalizedWordLang3);
      })
      .sort((a, b) => (a.lang3Text ?? "").localeCompare(b.lang3Text ?? "", "es", { sensitivity: "base" }));
  }, [phraseLang3, selectableWordCards, selectedType]);

  const missingWordSuggestionsFromLang3 = useMemo(() => {
    if (selectedType !== "phrase") {
      return [] as string[];
    }

    const tokenSet = new Set(extractTokens(phraseLang3 ?? ""));
    const knownWords = new Set(
      selectableWordCards
        .map((card) => normalizeSearchToken(card.lang3Text ?? ""))
        .filter((value) => value.length > 0),
    );

    return Array.from(tokenSet)
      .filter((token) => token.length > 1 && !knownWords.has(token))
      .sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base" }));
  }, [phraseLang3, selectableWordCards, selectedType]);

  const autoLinkPhrasesFromWord = useCallback(() => {
    if (selectedType !== "word") {
      return;
    }

    const candidateSet = new Set<string>();
    const wordCandidates = [wordLang1 ?? "", wordLang2 ?? "", wordLang3 ?? ""]
      .map((value) => normalizeSearchToken(value))
      .filter(Boolean);

    if (wordCandidates.length === 0) {
      return;
    }

    selectablePhraseCards.forEach((card) => {
      const phraseText = `${card.lang1Text ?? ""} ${card.lang2Text ?? ""} ${card.lang3Text ?? ""}`;
      const phraseNormalized = normalizeSearchToken(phraseText);
      const phraseTokens = new Set(extractTokens(phraseText));

      const hasMatch = wordCandidates.some((wordCandidate) =>
        phraseTokens.has(wordCandidate) || phraseNormalized.includes(wordCandidate),
      );

      if (hasMatch) {
        candidateSet.add(card.id);
      }
    });

    const merged = Array.from(new Set([...(selectedLinkedCardIds ?? []), ...candidateSet]));
    setValue("linkedCardIds", merged, { shouldDirty: true });
  }, [selectedLinkedCardIds, selectedType, selectablePhraseCards, setValue, wordLang1, wordLang2, wordLang3]);

  const uploadAudio = (onChange: (value: string) => void, file: File | null) => {
    if (!file) {
      return;
    }

    const reader = new FileReader();
    reader.onloadend = () => {
      onChange(String(reader.result ?? ""));
    };
    reader.readAsDataURL(file);
  };

  const playAudio = (audioData: string) => {
    if (!audioData) {
      return;
    }

    const audio = new Audio(audioData);
    void audio.play();
  };

  const stopRecording = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === "inactive") {
      return;
    }

    recorder.stop();
  }, []);

  const startRecording = useCallback(async (field: AudioFieldKey, onChange: (value: string) => void) => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const chunks: Blob[] = [];
      const recorder = new MediaRecorder(stream);

      mediaStreamRef.current = stream;
      mediaRecorderRef.current = recorder;
      setRecordingField(field);

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          chunks.push(event.data);
        }
      };

      recorder.onstop = () => {
        const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
        const reader = new FileReader();
        reader.onloadend = () => {
          onChange(String(reader.result ?? ""));
        };
        reader.readAsDataURL(blob);

        stream.getTracks().forEach((track) => track.stop());
        mediaRecorderRef.current = null;
        mediaStreamRef.current = null;
        setRecordingField(null);
      };

      recorder.start();
    } catch {
      setRecordingField(null);
    }
  }, []);

  useEffect(() => {
    if (!open && recordingField) {
      stopRecording();
    }
  }, [open, recordingField, stopRecording]);

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
      mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  const handleClose = () => {
    if (recordingField) {
      stopRecording();
    }
    onClose();
  };

  const openQuickWordDialog = (suggestedLang3Text: string) => {
    setQuickWordDraft({
      lang1Text: "",
      lang2Text: "",
      lang3Text: suggestedLang3Text,
      categoryId: phraseCategoryId,
      subcategories: phraseSubcategories,
      status: phraseStatus,
    });
    setQuickWordDialogOpen(true);
  };

  const saveQuickWord = async () => {
    if (!quickWordDraft.lang1Text.trim() || !quickWordDraft.lang2Text.trim()) {
      return;
    }

    setQuickWordSaving(true);
    try {
      const createdWord = await onQuickCreateWord({
        ...quickWordDraft,
        lang1Text: quickWordDraft.lang1Text.trim(),
        lang2Text: quickWordDraft.lang2Text.trim(),
        lang3Text: quickWordDraft.lang3Text.trim(),
      });

      setQuickCreatedWords((prev) => [createdWord, ...prev]);
      setValue(
        "linkedCardIds",
        Array.from(new Set([...(selectedLinkedCardIds ?? []), createdWord.id])),
        { shouldDirty: true },
      );
      setQuickWordDialogOpen(false);
    } finally {
      setQuickWordSaving(false);
    }
  };

  return (
    <>
    <Dialog open={open} onClose={handleClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ px: 2 }}>
        <Stack direction="row" alignItems="center" spacing={1}>
          <IconButton size="small" aria-label="volver" onClick={handleClose}>
            <IconArrowLeft size={18} />
          </IconButton>
          <Typography variant="h6" fontWeight={700}>
            {editing
              ? "Editar tarjeta"
              : phraseSeedWord
                ? "Nueva frase desde palabra"
                : variantSeed
                  ? "Nueva variante vinculada"
                  : "Nueva tarjeta"}
          </Typography>
        </Stack>
      </DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          {variantSeed ? (
            <Alert severity="info">
              Variante vinculada a: {variantSeed.lang1Text}. Se han rellenado categoria, estado y tipo.
            </Alert>
          ) : null}

          {phraseSeedWord ? (
            <Alert severity="info">
              Nueva frase vinculada a la palabra: {phraseSeedWord.lang1Text}. Se han rellenado categoria y estado.
            </Alert>
          ) : null}

          <TextField
            label="Tipo"
            select
            defaultValue="word"
            {...register("type")}
            error={Boolean(errors.type)}
            helperText={errors.type?.message}
          >
            <MenuItem value="word">Palabra</MenuItem>
            <MenuItem value="phrase">Frase</MenuItem>
          </TextField>

          <Stack direction={selectedType === "phrase" ? "column" : { xs: "column", md: "row" }} spacing={1.2}>
            <TextField
              label={`${lang1Meta.flag} ${lang1Meta.label}`}
              {...register("lang1Text")}
              error={Boolean(errors.lang1Text)}
              helperText={errors.lang1Text?.message}
              multiline={selectedType === "phrase"}
              minRows={selectedType === "phrase" ? 2 : undefined}
              fullWidth
            />

            <TextField
              label={`${lang2Meta.flag} ${lang2Meta.label}`}
              {...register("lang2Text")}
              error={Boolean(errors.lang2Text)}
              helperText={errors.lang2Text?.message}
              multiline={selectedType === "phrase"}
              minRows={selectedType === "phrase" ? 2 : undefined}
              fullWidth
            />

            <TextField
              label={`${lang3Meta.flag} ${lang3Meta.label} (opcional)`}
              {...register("lang3Text")}
              multiline={selectedType === "phrase"}
              minRows={selectedType === "phrase" ? 2 : undefined}
              fullWidth
            />
          </Stack>

          <Controller
            name="categoryId"
            control={control}
            render={({ field }) => (
              <TextField
                label="Categoria"
                select
                value={field.value ?? ""}
                onChange={field.onChange}
                error={Boolean(errors.categoryId)}
                helperText={errors.categoryId?.message}
              >
                {categories.map((category) => (
                  <MenuItem key={category.id} value={category.id}>
                    {category.name}
                  </MenuItem>
                ))}
              </TextField>
            )}
          />

          <Controller
            name="subcategories"
            control={control}
            render={({ field }) => (
              <Autocomplete
                multiple
                freeSolo
                options={subcategoryOptions}
                value={field.value ?? []}
                onChange={(_event, values) => {
                  const normalized = Array.from(new Set(values.map((value) => value.trim()).filter(Boolean)));
                  field.onChange(normalized);
                }}
                renderTags={(value, getTagProps) =>
                  value.map((option, index) => (
                    <Chip label={option} size="small" {...getTagProps({ index })} key={`${option}-${index}`} />
                  ))
                }
                renderInput={(params) => (
                  <TextField
                    {...params}
                    label="Subcategorias (chips con Enter)"
                    placeholder="Escribe y pulsa Enter"
                    error={Boolean(errors.subcategories)}
                    helperText={errors.subcategories?.message as string | undefined}
                  />
                )}
              />
            )}
          />

          <Controller
            name="status"
            control={control}
            render={({ field }) => (
              <TextField
                label="Estado"
                select
                value={field.value}
                onChange={field.onChange}
                error={Boolean(errors.status)}
                helperText={errors.status?.message}
              >
                <MenuItem value="new">new</MenuItem>
                <MenuItem value="learning">learning</MenuItem>
                <MenuItem value="review">review</MenuItem>
                <MenuItem value="mastered">mastered</MenuItem>
              </TextField>
            )}
          />

          {selectedType === "phrase" ? (
            <Stack spacing={1} sx={{ border: "1px solid #e3e8f1", borderRadius: 2, p: 1.2, bgcolor: "#f8fafe" }}>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ xs: "stretch", sm: "center" }}>
                <Typography variant="subtitle2" sx={{ flex: 1 }}>
                  Palabras asociadas
                </Typography>
                <Button size="small" variant="outlined" onClick={autoLinkWordsFromPhrase}>
                  Buscar palabras
                </Button>
              </Stack>

              <Controller
                name="linkedCardIds"
                control={control}
                render={({ field }) => (
                  <Autocomplete
                    multiple
                    options={selectableWordCards}
                    value={selectableWordCards.filter((card) => (field.value ?? []).includes(card.id))}
                    isOptionEqualToValue={(option, value) => option.id === value.id}
                    getOptionLabel={(option) => option.lang3Text || option.lang2Text || option.lang1Text}
                    onChange={(_event, values) => field.onChange(values.map((value) => value.id))}
                    renderTags={(value, getTagProps) =>
                      value.map((option, index) => (
                        <Chip
                          label={option.lang3Text || option.lang2Text || option.lang1Text}
                          size="small"
                          {...getTagProps({ index })}
                          key={`linked-word-${option.id}`}
                        />
                      ))
                    }
                    renderInput={(params) => (
                      <TextField
                        {...params}
                        label="Palabras (idioma 3)"
                        placeholder="Selecciona palabras"
                      />
                    )}
                  />
                )}
              />

              {!editing ? (
                <Stack spacing={0.6}>
                  <Typography variant="body2" color="text.secondary">
                    Sugeridas por lo escrito en idioma 3
                  </Typography>

                  {suggestedWordCardsFromLang3.length ? (
                    <Stack spacing={0.2}>
                      {suggestedWordCardsFromLang3.map((wordCard) => {
                        const checked = selectedLinkedCardIds.includes(wordCard.id);

                        return (
                          <Stack
                            key={`suggested-word-${wordCard.id}`}
                            direction="row"
                            alignItems="center"
                            spacing={0.6}
                            sx={{ px: 0.2 }}
                          >
                            <Checkbox
                              size="small"
                              checked={checked}
                              onChange={(_event, isChecked) => {
                                const next = isChecked
                                  ? Array.from(new Set([...(selectedLinkedCardIds ?? []), wordCard.id]))
                                  : (selectedLinkedCardIds ?? []).filter((id) => id !== wordCard.id);

                                setValue("linkedCardIds", next, { shouldDirty: true });
                              }}
                            />
                            <Typography variant="body2">
                              {wordCard.lang3Text || "-"} · {wordCard.lang1Text}
                            </Typography>
                          </Stack>
                        );
                      })}
                    </Stack>
                  ) : (
                    <Typography variant="caption" color="text.secondary">
                      Escribe la frase en idioma 3 para ver sugerencias de palabras.
                    </Typography>
                  )}

                  {missingWordSuggestionsFromLang3.length ? (
                    <Stack spacing={0.4}>
                      <Typography variant="caption" color="text.secondary">
                        No existen aun. Pulsa para crear palabra:
                      </Typography>
                      <Stack direction="row" spacing={0.6} useFlexGap flexWrap="wrap">
                        {missingWordSuggestionsFromLang3.map((token) => (
                          <Chip
                            key={`missing-word-${token}`}
                            clickable
                            size="small"
                            variant="outlined"
                            color="primary"
                            label={`+ ${token}`}
                            onClick={() => openQuickWordDialog(token)}
                          />
                        ))}
                      </Stack>
                    </Stack>
                  ) : null}
                </Stack>
              ) : null}
            </Stack>
          ) : null}

          {selectedType === "word" ? (
            <Stack spacing={1} sx={{ border: "1px solid #e3e8f1", borderRadius: 2, p: 1.2, bgcolor: "#f8fafe" }}>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ xs: "stretch", sm: "center" }}>
                <Typography variant="subtitle2" sx={{ flex: 1 }}>
                  Frases asociadas
                </Typography>
                <Button size="small" variant="outlined" onClick={autoLinkPhrasesFromWord}>
                  Buscar frases con esta palabra
                </Button>
              </Stack>

              <Controller
                name="linkedCardIds"
                control={control}
                render={({ field }) => (
                  <Autocomplete
                    multiple
                    options={selectablePhraseCards}
                    value={selectablePhraseCards.filter((card) => (field.value ?? []).includes(card.id))}
                    isOptionEqualToValue={(option, value) => option.id === value.id}
                    getOptionLabel={(option) => `${option.lang1Text} · ${option.lang2Text}`}
                    onChange={(_event, values) => field.onChange(values.map((value) => value.id))}
                    renderTags={(value, getTagProps) =>
                      value.map((option, index) => (
                        <Chip
                          label={`${option.lang1Text}`}
                          size="small"
                          {...getTagProps({ index })}
                          key={`linked-phrase-${option.id}`}
                        />
                      ))
                    }
                    renderInput={(params) => (
                      <TextField
                        {...params}
                        label="Frases"
                        placeholder="Selecciona frases"
                        helperText="Busca en todas las frases ya creadas y asocialas con esta palabra."
                      />
                    )}
                  />
                )}
              />

              {editing ? (
                <Stack direction="row" spacing={0.6} useFlexGap flexWrap="wrap">
                  {phraseCardsUsingCurrentWord.length ? (
                    phraseCardsUsingCurrentWord.map((phrase) => (
                      <Chip
                        key={`phrase-usage-${phrase.id}`}
                        size="small"
                        variant="outlined"
                        label={phrase.lang1Text}
                        clickable
                        onClick={() => onOpenCardForEdit(phrase)}
                      />
                    ))
                  ) : (
                    <Typography variant="body2" color="text.secondary">
                      Esta palabra aun no esta asociada a frases.
                    </Typography>
                  )}
                </Stack>
              ) : null}
            </Stack>
          ) : null}

          <Button
            variant="outlined"
            onClick={() => setShowAdvancedFields((prev) => !prev)}
            sx={{ alignSelf: "flex-start" }}
          >
            {showAdvancedFields ? "Ocultar campos avanzados" : "Ver listado completo de campos"}
          </Button>

          {showAdvancedFields ? (
            <>
              <TextField
                label="Etiquetas (separadas por coma)"
                {...register("tagsText")}
                error={Boolean(errors.tagsText)}
                helperText={errors.tagsText?.message}
              />

              <TextField label="Notas" multiline minRows={2} {...register("notes")} />

              <TextField label="Etiqueta de variante (ej. masc, fem, plural)" {...register("variantLabel")} />

              <TextField label="Descripcion corta (ayuda)" multiline minRows={2} {...register("hint")} />

              <TextField label="Descripcion larga / explicacion" multiline minRows={3} {...register("explanation")} />

              <Paper elevation={0} sx={{ p: 1.2, borderRadius: 2, bgcolor: "#f7f9fd", border: "1px solid #e3e8f1" }}>
                <Stack spacing={1.1}>
                  <Typography variant="subtitle2" color="text.secondary">
                    Audio por idioma
                  </Typography>

                  <Controller
                    name="audioLang1"
                    control={control}
                    render={({ field }) => (
                      <Stack direction={{ xs: "column", sm: "row" }} spacing={0.8} alignItems={{ xs: "stretch", sm: "center" }}>
                        <Typography variant="body2" sx={{ minWidth: { sm: 150 } }}>{`${lang1Meta.flag} ${lang1Meta.label}`}</Typography>
                        <Button component="label" size="small" variant="outlined">
                          Subir audio
                          <input
                            type="file"
                            accept="audio/*"
                            hidden
                            onChange={(event) => uploadAudio(field.onChange, event.target.files?.[0] ?? null)}
                          />
                        </Button>
                        <Button
                          size="small"
                          variant={recordingField === "audioLang1" ? "contained" : "outlined"}
                          color={recordingField === "audioLang1" ? "error" : "primary"}
                          disabled={Boolean(recordingField && recordingField !== "audioLang1")}
                          onClick={() => {
                            if (recordingField === "audioLang1") {
                              stopRecording();
                              return;
                            }
                            void startRecording("audioLang1", field.onChange);
                          }}
                        >
                          {recordingField === "audioLang1" ? "Detener" : "Grabar"}
                        </Button>
                        <Button size="small" variant="outlined" disabled={!field.value} onClick={() => playAudio(field.value)}>
                          Probar
                        </Button>
                        <Button size="small" color="error" variant="outlined" disabled={!field.value} onClick={() => field.onChange("")}>
                          Borrar
                        </Button>
                      </Stack>
                    )}
                  />

                  <Controller
                    name="audioLang2"
                    control={control}
                    render={({ field }) => (
                      <Stack direction={{ xs: "column", sm: "row" }} spacing={0.8} alignItems={{ xs: "stretch", sm: "center" }}>
                        <Typography variant="body2" sx={{ minWidth: { sm: 150 } }}>{`${lang2Meta.flag} ${lang2Meta.label}`}</Typography>
                        <Button component="label" size="small" variant="outlined">
                          Subir audio
                          <input
                            type="file"
                            accept="audio/*"
                            hidden
                            onChange={(event) => uploadAudio(field.onChange, event.target.files?.[0] ?? null)}
                          />
                        </Button>
                        <Button
                          size="small"
                          variant={recordingField === "audioLang2" ? "contained" : "outlined"}
                          color={recordingField === "audioLang2" ? "error" : "primary"}
                          disabled={Boolean(recordingField && recordingField !== "audioLang2")}
                          onClick={() => {
                            if (recordingField === "audioLang2") {
                              stopRecording();
                              return;
                            }
                            void startRecording("audioLang2", field.onChange);
                          }}
                        >
                          {recordingField === "audioLang2" ? "Detener" : "Grabar"}
                        </Button>
                        <Button size="small" variant="outlined" disabled={!field.value} onClick={() => playAudio(field.value)}>
                          Probar
                        </Button>
                        <Button size="small" color="error" variant="outlined" disabled={!field.value} onClick={() => field.onChange("")}>
                          Borrar
                        </Button>
                      </Stack>
                    )}
                  />

                  <Controller
                    name="audioLang3"
                    control={control}
                    render={({ field }) => (
                      <Stack direction={{ xs: "column", sm: "row" }} spacing={0.8} alignItems={{ xs: "stretch", sm: "center" }}>
                        <Typography variant="body2" sx={{ minWidth: { sm: 150 } }}>{`${lang3Meta.flag} ${lang3Meta.label}`}</Typography>
                        <Button component="label" size="small" variant="outlined">
                          Subir audio
                          <input
                            type="file"
                            accept="audio/*"
                            hidden
                            onChange={(event) => uploadAudio(field.onChange, event.target.files?.[0] ?? null)}
                          />
                        </Button>
                        <Button
                          size="small"
                          variant={recordingField === "audioLang3" ? "contained" : "outlined"}
                          color={recordingField === "audioLang3" ? "error" : "primary"}
                          disabled={Boolean(recordingField && recordingField !== "audioLang3")}
                          onClick={() => {
                            if (recordingField === "audioLang3") {
                              stopRecording();
                              return;
                            }
                            void startRecording("audioLang3", field.onChange);
                          }}
                        >
                          {recordingField === "audioLang3" ? "Detener" : "Grabar"}
                        </Button>
                        <Button size="small" variant="outlined" disabled={!field.value} onClick={() => playAudio(field.value)}>
                          Probar
                        </Button>
                        <Button size="small" color="error" variant="outlined" disabled={!field.value} onClick={() => field.onChange("")}>
                          Borrar
                        </Button>
                      </Stack>
                    )}
                  />
                </Stack>
              </Paper>
            </>
          ) : null}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={handleClose}>Cancelar</Button>
        <Button onClick={handleSubmit((values) => onSubmit(values))} variant="contained" disabled={isSubmitting}>
          Guardar
        </Button>
      </DialogActions>
    </Dialog>
    <Dialog open={quickWordDialogOpen} onClose={() => setQuickWordDialogOpen(false)} fullWidth maxWidth="sm">
      <DialogTitle>Nueva palabra sugerida</DialogTitle>
      <DialogContent>
        <Stack spacing={1.2} sx={{ mt: 1 }}>
          <TextField
            label={`${lang3Meta.flag} ${lang3Meta.label}`}
            value={quickWordDraft.lang3Text}
            onChange={(event) => setQuickWordDraft((prev) => ({ ...prev, lang3Text: event.target.value }))}
            fullWidth
          />
          <TextField
            label={`${lang2Meta.flag} ${lang2Meta.label}`}
            value={quickWordDraft.lang2Text}
            onChange={(event) => setQuickWordDraft((prev) => ({ ...prev, lang2Text: event.target.value }))}
            fullWidth
            required
          />
          <TextField
            label={`${lang1Meta.flag} ${lang1Meta.label}`}
            value={quickWordDraft.lang1Text}
            onChange={(event) => setQuickWordDraft((prev) => ({ ...prev, lang1Text: event.target.value }))}
            fullWidth
            required
          />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={() => setQuickWordDialogOpen(false)}>Cancelar</Button>
        <Button
          variant="contained"
          disabled={quickWordSaving || !quickWordDraft.lang1Text.trim() || !quickWordDraft.lang2Text.trim()}
          onClick={() => {
            void saveQuickWord();
          }}
        >
          Crear palabra
        </Button>
      </DialogActions>
    </Dialog>
    </>
  );
}

function toCardInput(
  values: CardFormValues,
  languageSlots: {
    language1Code: string;
    language2Code: string;
    language3Code: string;
  },
  editing: CardWithCategory | null,
  variantSeed: CardWithCategory | null,
): CardInput {
  const baseCardId = variantSeed ? (variantSeed.baseCardId ?? variantSeed.id) : (editing?.baseCardId ?? null);

  return {
    type: values.type,
    lang1Code: languageSlots.language1Code,
    lang2Code: languageSlots.language2Code,
    lang3Code: languageSlots.language3Code,
    lang1Text: values.lang1Text,
    lang2Text: values.lang2Text,
    lang3Text: values.lang3Text ?? "",
    categoryId: values.categoryId,
    subcategories: values.subcategories ?? [],
    status: values.status,
    tags: (values.tagsText ?? "")
      .split(",")
      .map((tag) => tag.trim())
      .filter(Boolean),
    notes: values.notes ?? "",
    baseCardId,
    variantLabel: values.variantLabel ?? "",
    hint: values.hint ?? "",
    explanation: values.explanation ?? "",
    audioLang1: values.audioLang1 ?? "",
    audioLang2: values.audioLang2 ?? "",
    audioLang3: values.audioLang3 ?? "",
    linkedCardIds: values.linkedCardIds ?? [],
    variants: [],
    source: "manual",
  };
}

function normalizeSubcategory(value: string | null | undefined): string {
  return (value ?? "").trim().toLowerCase();
}

function normalizeSearchToken(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function extractTokens(value: string): string[] {
  return value
    .split(/[\s,.;:!?¿¡()\[\]{}<>"'`\\/\-_]+/)
    .map((token) => normalizeSearchToken(token))
    .filter(Boolean);
}

type CardGroupBy = "none" | "type" | "createdAt" | "updatedAt";

function toDateKey(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return "sin-fecha";
  }
  return date.toISOString().slice(0, 10);
}

function formatDateGroupLabel(dateKey: string): string {
  if (dateKey === "sin-fecha") {
    return "Sin fecha";
  }

  const date = new Date(`${dateKey}T00:00:00`);
  return date.toLocaleDateString("es-ES", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function CardsPage() {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("sm"));
  const {
    cardFilters,
    setCardFilter,
    resetCardFilters,
    cardTableColumns,
    setCardTableColumn,
    cardsShowFullList,
    setCardsShowFullList,
  } = useUiStore();
  const queryClient = useQueryClient();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<CardWithCategory | null>(null);
  const [variantSeed, setVariantSeed] = useState<CardWithCategory | null>(null);
  const [phraseSeedWord, setPhraseSeedWord] = useState<CardWithCategory | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [detailCard, setDetailCard] = useState<CardWithCategory | null>(null);
  const [detailHistory, setDetailHistory] = useState<CardWithCategory[]>([]);
  const [newTypeSeed, setNewTypeSeed] = useState<NewCardTypeSeed | null>(null);
  const [newCardAnchor, setNewCardAnchor] = useState<HTMLElement | null>(null);
  const [mobileActionsCard, setMobileActionsCard] = useState<CardWithCategory | null>(null);
  const [desktopActionsAnchor, setDesktopActionsAnchor] = useState<HTMLElement | null>(null);
  const [desktopActionsCard, setDesktopActionsCard] = useState<CardWithCategory | null>(null);
  const [displayAnchor, setDisplayAnchor] = useState<HTMLElement | null>(null);
  const [columnsAnchor, setColumnsAnchor] = useState<HTMLElement | null>(null);
  const [groupBy, setGroupBy] = useState<CardGroupBy>("none");
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(12);
  const autoResetDoneRef = useRef(false);

  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: listCategories,
  });

  const settingsQuery = useQuery({
    queryKey: ["settings", "main"],
    queryFn: getMainSettings,
  });

  const cardsQuery = useQuery({
    queryKey: ["cards"],
    queryFn: listCards,
  });

  const matchesActiveFilters = (card: CardWithCategory) => {
    const byCategory = cardFilters.categoryId === "all" || card.categoryId === cardFilters.categoryId;
    const byType = cardFilters.type === "all" || card.type === cardFilters.type;
    const byStatus = cardFilters.status === "all" || card.status === cardFilters.status;

    if (!byCategory || !byType || !byStatus) {
      return false;
    }

    const searchTerm = cardFilters.search.trim().toLowerCase();
    if (!searchTerm) {
      return true;
    }

    const variantsText = (card.variants ?? []).map((variant) => `${variant.text} ${variant.label ?? ""}`).join(" ");
    const text = `${card.lang1Text} ${card.lang2Text} ${card.lang3Text ?? ""} ${(card.subcategories ?? []).join(" ")} ${card.tags.join(" ")} ${card.hint ?? ""} ${card.explanation ?? ""} ${variantsText}`.toLowerCase();
    return text.includes(searchTerm);
  };

  const createMutation = useMutation({
    mutationFn: createCard,
    onSuccess: (created) => {
      const visibleWithCurrentFilters = matchesActiveFilters(created);

      if (!visibleWithCurrentFilters) {
        resetCardFilters();
        setFeedback("Tarjeta creada. Se limpiaron los filtros para mostrarla.");
      } else {
        setFeedback("Tarjeta creada");
      }

      queryClient.setQueryData<CardWithCategory[]>(["cards"], (prev) => [created, ...(prev ?? [])]);
      queryClient.invalidateQueries({ queryKey: ["cards"] });
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, input }: { id: string; input: CardInput }) => updateCard(id, input),
    onSuccess: (updated) => {
      setFeedback("Tarjeta actualizada");
      queryClient.setQueryData<CardWithCategory[]>(["cards"], (prev) =>
        (prev ?? []).map((item) => (item.id === updated.id ? { ...item, ...updated } : item)),
      );
      queryClient.invalidateQueries({ queryKey: ["cards"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: deleteCard,
    onSuccess: (_void, deletedId) => {
      setFeedback("Tarjeta eliminada");
      queryClient.setQueryData<CardWithCategory[]>(["cards"], (prev) =>
        (prev ?? []).filter((item) => item.id !== deletedId),
      );
      queryClient.invalidateQueries({ queryKey: ["cards"] });
    },
  });

  const categories = useMemo(
    () => (categoriesQuery.data ?? []).map((category) => ({ id: category.id, name: category.name })),
    [categoriesQuery.data],
  );

  const quickCreateWordFromPhrase = useCallback(async (input: QuickWordCreateInput) => {
    const created = await createCard({
      type: "word",
      lang1Code: settingsQuery.data?.language1Code ?? "es",
      lang2Code: settingsQuery.data?.language2Code ?? "en",
      lang3Code: settingsQuery.data?.language3Code ?? "de",
      lang1Text: input.lang1Text,
      lang2Text: input.lang2Text,
      lang3Text: input.lang3Text,
      categoryId: input.categoryId,
      subcategories: input.subcategories,
      status: input.status,
      tags: [],
      notes: "",
      baseCardId: null,
      variantLabel: "",
      hint: "",
      explanation: "",
      audioLang1: "",
      audioLang2: "",
      audioLang3: "",
      linkedCardIds: [],
      variants: [],
      source: "manual",
    });

    const createdWithCategory: CardWithCategory = {
      ...created,
      category: categoriesQuery.data?.find((category) => category.id === created.categoryId),
    };

    queryClient.setQueryData<CardWithCategory[]>(["cards"], (prev) => [createdWithCategory, ...(prev ?? [])]);
    await queryClient.invalidateQueries({ queryKey: ["cards"] });

    return createdWithCategory;
  }, [categoriesQuery.data, queryClient, settingsQuery.data?.language1Code, settingsQuery.data?.language2Code, settingsQuery.data?.language3Code]);

  const submitCard = async (values: CardFormValues) => {
    const input = toCardInput(values, {
      language1Code: settingsQuery.data?.language1Code ?? "es",
      language2Code: settingsQuery.data?.language2Code ?? "en",
      language3Code: settingsQuery.data?.language3Code ?? "de",
    }, editing, variantSeed);

    if (editing) {
      await updateMutation.mutateAsync({ id: editing.id, input });

      if (input.type === "phrase") {
        const previousLinked = new Set(editing.linkedCardIds ?? []);
        const nextLinked = new Set(input.linkedCardIds ?? []);
        const changedWordIds = Array.from(new Set([...previousLinked, ...nextLinked]));

        await Promise.all(
          changedWordIds.map(async (wordId) => {
            const wordCard = cards.find((card) => card.id === wordId);
            if (!wordCard || wordCard.type !== "word") {
              return;
            }

            const phraseIds = new Set(wordCard.linkedCardIds ?? []);

            if (nextLinked.has(wordId)) {
              phraseIds.add(editing.id);
            } else {
              phraseIds.delete(editing.id);
            }

            await updateMutation.mutateAsync({
              id: wordId,
              input: {
                ...wordCard,
                linkedCardIds: Array.from(phraseIds),
              },
            });
          }),
        );
      }

      if (input.type === "word") {
        const previousLinked = new Set(editing.linkedCardIds ?? []);
        const nextLinked = new Set(input.linkedCardIds ?? []);
        const changedPhraseIds = Array.from(new Set([...previousLinked, ...nextLinked]));

        await Promise.all(
          changedPhraseIds.map(async (phraseId) => {
            const phraseCard = cards.find((card) => card.id === phraseId);
            if (!phraseCard || phraseCard.type !== "phrase") {
              return;
            }

            const wordIds = new Set(phraseCard.linkedCardIds ?? []);

            if (nextLinked.has(phraseId)) {
              wordIds.add(editing.id);
            } else {
              wordIds.delete(editing.id);
            }

            await updateMutation.mutateAsync({
              id: phraseId,
              input: {
                ...phraseCard,
                linkedCardIds: Array.from(wordIds),
              },
            });
          }),
        );
      }
    } else {
      const created = await createMutation.mutateAsync(input);

      if (created.type === "phrase" && (created.linkedCardIds ?? []).length) {
        await Promise.all(
          (created.linkedCardIds ?? []).map(async (wordId) => {
            const wordCard = cards.find((card) => card.id === wordId);
            if (!wordCard || wordCard.type !== "word") {
              return;
            }

            const phraseIds = new Set(wordCard.linkedCardIds ?? []);
            phraseIds.add(created.id);

            await updateMutation.mutateAsync({
              id: wordId,
              input: {
                ...wordCard,
                linkedCardIds: Array.from(phraseIds),
              },
            });
          }),
        );
      }

      if (created.type === "word" && (created.linkedCardIds ?? []).length) {
        await Promise.all(
          (created.linkedCardIds ?? []).map(async (phraseId) => {
            const phraseCard = cards.find((card) => card.id === phraseId);
            if (!phraseCard || phraseCard.type !== "phrase") {
              return;
            }

            const wordIds = new Set(phraseCard.linkedCardIds ?? []);
            wordIds.add(created.id);

            await updateMutation.mutateAsync({
              id: phraseId,
              input: {
                ...phraseCard,
                linkedCardIds: Array.from(wordIds),
              },
            });
          }),
        );
      }
    }

    setDialogOpen(false);
    setEditing(null);
    setVariantSeed(null);
    setPhraseSeedWord(null);
    setNewTypeSeed(null);
  };

  const cards = cardsQuery.data ?? [];

  const filteredCards = useMemo(() => {
    const searchTerm = cardFilters.search.trim().toLowerCase();
    const selectedSubcategories = new Set(
      (cardFilters.subcategories ?? []).map((subcategory) => normalizeSubcategory(subcategory)),
    );

    return cards.filter((card) => {
      const byCategory = cardFilters.categoryId === "all" || card.categoryId === cardFilters.categoryId;
      const cardSubcategories = (card.subcategories ?? []).map((subcategory) => normalizeSubcategory(subcategory));
      const bySubcategory =
        selectedSubcategories.size === 0 || cardSubcategories.some((subcategory) => selectedSubcategories.has(subcategory));
      const byType = cardFilters.type === "all" || card.type === cardFilters.type;
      const byStatus = cardFilters.status === "all" || card.status === cardFilters.status;

      if (!byCategory || !bySubcategory || !byType || !byStatus) {
        return false;
      }

      if (!searchTerm) {
        return true;
      }

      const variantsText = (card.variants ?? []).map((variant) => `${variant.text} ${variant.label ?? ""}`).join(" ");
      const text = `${card.lang1Text} ${card.lang2Text} ${card.lang3Text ?? ""} ${(card.subcategories ?? []).join(" ")} ${card.tags.join(" ")} ${card.hint ?? ""} ${card.explanation ?? ""} ${variantsText}`.toLowerCase();
      return text.includes(searchTerm);
    });
  }, [cardFilters.categoryId, cardFilters.search, cardFilters.status, cardFilters.subcategories, cardFilters.type, cards]);

  const availableSubcategories = useMemo(() => {
    const displayByNormalized = new Map<string, string>();

    cards
      .filter((card) => cardFilters.categoryId === "all" || card.categoryId === cardFilters.categoryId)
      .forEach((card) => {
        (card.subcategories ?? []).forEach((subcategory) => {
          const trimmed = subcategory.trim();
          const normalized = normalizeSubcategory(trimmed);

          if (!trimmed || !normalized || displayByNormalized.has(normalized)) {
            return;
          }

          displayByNormalized.set(normalized, trimmed);
        });
      });

    return Array.from(displayByNormalized.values()).sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base" }));
  }, [cardFilters.categoryId, cards]);

  const hasActiveFilters =
    cardFilters.categoryId !== "all" ||
    (cardFilters.subcategories ?? []).length > 0 ||
    cardFilters.type !== "all" ||
    cardFilters.status !== "all" ||
    !!cardFilters.search;

  const linkedPhraseIdsByWordId = useMemo(() => {
    const map = new Map<string, string[]>();

    cards.forEach((card) => {
      if (card.type !== "phrase") {
        return;
      }

      (card.linkedCardIds ?? []).forEach((wordId) => {
        map.set(wordId, [...(map.get(wordId) ?? []), card.id]);
      });
    });

    return map;
  }, [cards]);

  const totalFilteredCards = filteredCards.length;
  const pagedCards = useMemo(() => {
    const start = page * rowsPerPage;
    return filteredCards.slice(start, start + rowsPerPage);
  }, [filteredCards, page, rowsPerPage]);

  const groupedCards = useMemo(() => {
    if (groupBy === "none") {
      return [{ key: "all", label: "Todas las tarjetas", cards: pagedCards }];
    }

    if (groupBy === "type") {
      const byType = new Map<string, CardWithCategory[]>();
      pagedCards.forEach((card) => {
        const key = card.type;
        byType.set(key, [...(byType.get(key) ?? []), card]);
      });

      const orderedKeys = ["word", "phrase"].filter((key) => byType.has(key));
      return orderedKeys.map((key) => ({
        key,
        label: key === "word" ? "Tipo: Palabra" : "Tipo: Frase",
        cards: byType.get(key) ?? [],
      }));
    }

    const byDate = new Map<string, CardWithCategory[]>();
    pagedCards.forEach((card) => {
      const key = groupBy === "createdAt" ? toDateKey(card.createdAt) : toDateKey(card.updatedAt);
      byDate.set(key, [...(byDate.get(key) ?? []), card]);
    });

    return Array.from(byDate.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([key, cards]) => ({
        key,
        label: `${groupBy === "createdAt" ? "Creadas" : "Actualizadas"}: ${formatDateGroupLabel(key)}`,
        cards,
      }));
  }, [groupBy, pagedCards]);

  useEffect(() => {
    if (cardsQuery.isLoading) {
      return;
    }

    if (autoResetDoneRef.current) {
      return;
    }

    if (cards.length > 0 && filteredCards.length === 0 && hasActiveFilters) {
      autoResetDoneRef.current = true;
      resetCardFilters();
      setFeedback("Se limpiaron filtros guardados para mostrar tus tarjetas.");
    }
  }, [cards.length, cardsQuery.isLoading, filteredCards.length, hasActiveFilters, resetCardFilters]);

  useEffect(() => {
    setPage(0);
  }, [
    cardFilters.categoryId,
    cardFilters.search,
    cardFilters.status,
    cardFilters.subcategories,
    cardFilters.type,
    groupBy,
    rowsPerPage,
  ]);

  useEffect(() => {
    const maxPage = Math.max(0, Math.ceil(totalFilteredCards / rowsPerPage) - 1);
    if (page > maxPage) {
      setPage(maxPage);
    }
  }, [page, rowsPerPage, totalFilteredCards]);

  const languageSlots = {
    language1Code: settingsQuery.data?.language1Code ?? "es",
    language2Code: settingsQuery.data?.language2Code ?? "en",
    language3Code: settingsQuery.data?.language3Code ?? "de",
  };

  const cardById = useMemo(() => new Map(cards.map((card) => [card.id, card])), [cards]);
  const detailRelatedPhrases = useMemo(() => {
    if (!detailCard || detailCard.type !== "word") {
      return [] as CardWithCategory[];
    }

    return (linkedPhraseIdsByWordId.get(detailCard.id) ?? [])
      .map((phraseId) => cardById.get(phraseId))
      .filter((item): item is CardWithCategory => Boolean(item));
  }, [cardById, detailCard, linkedPhraseIdsByWordId]);

  const detailRelatedWords = useMemo(() => {
    if (!detailCard || detailCard.type !== "phrase") {
      return [] as CardWithCategory[];
    }

    return (detailCard.linkedCardIds ?? [])
      .map((wordId) => cardById.get(wordId))
      .filter((item): item is CardWithCategory => Boolean(item && item.type === "word"));
  }, [cardById, detailCard]);

  const openDetailRoot = useCallback((card: CardWithCategory) => {
    setDetailHistory([]);
    setDetailCard(card);
  }, []);

  const openDetailNested = useCallback((card: CardWithCategory) => {
    if (detailCard && detailCard.id !== card.id) {
      setDetailHistory((prev) => [...prev, detailCard]);
    }
    setDetailCard(card);
  }, [detailCard]);

  const handleDetailBack = useCallback(() => {
    setDetailHistory((prev) => {
      if (prev.length === 0) {
        setDetailCard(null);
        return prev;
      }

      const next = [...prev];
      const previousCard = next.pop() ?? null;
      setDetailCard(previousCard);
      return next;
    });
  }, []);

  const playCardAudio = useCallback((audioValue: string) => {
    const source = audioValue.trim();
    if (!source) {
      return;
    }

    const audio = new Audio(source);
    void audio.play().catch(() => {
      setFeedback("No se pudo reproducir el audio");
    });
  }, []);

  const language1Meta = getLanguageMeta(languageSlots.language1Code);
  const language2Meta = getLanguageMeta(languageSlots.language2Code);
  const language3Meta = getLanguageMeta(languageSlots.language3Code);
  const allSubcategoryOptions = useMemo(() => {
    const displayByNormalized = new Map<string, string>();

    cards.forEach((card) => {
      (card.subcategories ?? []).forEach((subcategory) => {
        const trimmed = subcategory.trim();
        const normalized = normalizeSubcategory(trimmed);

        if (!trimmed || displayByNormalized.has(normalized)) {
          return;
        }

        displayByNormalized.set(normalized, trimmed);
      });
    });

    return Array.from(displayByNormalized.values()).sort((a, b) => a.localeCompare(b, "es", { sensitivity: "base" }));
  }, [cards]);

  const effectiveColumns = {
    type: cardTableColumns.type,
    lang1: cardTableColumns.lang1,
    lang2: cardTableColumns.lang2,
    lang3: cardTableColumns.lang3,
    category: cardTableColumns.category,
    subcategory: cardTableColumns.subcategory,
    status: cardsShowFullList && cardTableColumns.status,
    link: cardsShowFullList && cardTableColumns.link,
    tags: cardsShowFullList && cardTableColumns.tags,
    relations: cardsShowFullList && cardTableColumns.relations,
  };

  const visibleColumnCount =
    Number(effectiveColumns.type) +
    Number(effectiveColumns.lang1) +
    Number(effectiveColumns.lang2) +
    Number(effectiveColumns.lang3) +
    Number(effectiveColumns.category) +
    Number(effectiveColumns.subcategory) +
    Number(effectiveColumns.status) +
    Number(effectiveColumns.link) +
    Number(effectiveColumns.tags) +
    Number(effectiveColumns.relations) +
    1;

  const tableMinWidth =
    120 +
    Number(effectiveColumns.type) * 88 +
    Number(effectiveColumns.lang1) * 180 +
    Number(effectiveColumns.lang2) * 180 +
    Number(effectiveColumns.lang3) * 180 +
    Number(effectiveColumns.category) * 150 +
    Number(effectiveColumns.subcategory) * 170 +
    Number(effectiveColumns.status) * 100 +
    Number(effectiveColumns.link) * 160 +
    Number(effectiveColumns.tags) * 150 +
    Number(effectiveColumns.relations) * 180;

  return (
    <Stack spacing={2.5}>
      <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems={{ xs: "stretch", sm: "center" }} spacing={1.2}>
        <Stack>
          <Typography variant="h5" fontWeight={700}>
            Tarjetas
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {totalFilteredCards} resultado(s)
          </Typography>
        </Stack>
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ width: { xs: "100%", sm: "auto" } }}>
          <Button
            variant="outlined"
            endIcon={<IconChevronDown size={16} />}
            onClick={(event) => setDisplayAnchor(event.currentTarget)}
          >
            Vista y columnas
          </Button>
          <ButtonGroup variant="contained" disabled={categories.length === 0} sx={{ width: { xs: "100%", sm: "auto" } }}>
            <Button
              sx={{ width: { xs: "100%", sm: "auto" } }}
              onClick={() => {
                setEditing(null);
                setVariantSeed(null);
                setPhraseSeedWord(null);
                setNewTypeSeed(null);
                setDialogOpen(true);
              }}
            >
              Nuevo
            </Button>
            <Button
              sx={{ px: 1.2 }}
              onClick={(event) => setNewCardAnchor(event.currentTarget)}
            >
              <IconChevronDown size={16} />
            </Button>
          </ButtonGroup>
        </Stack>
      </Stack>

      <Menu
        anchorEl={newCardAnchor}
        open={Boolean(newCardAnchor)}
        onClose={() => setNewCardAnchor(null)}
      >
        <MenuItem
          onClick={() => {
            setEditing(null);
            setVariantSeed(null);
            setPhraseSeedWord(null);
            setNewTypeSeed("word");
            setDialogOpen(true);
            setNewCardAnchor(null);
          }}
        >
          Palabra
        </MenuItem>
        <MenuItem
          onClick={() => {
            setEditing(null);
            setVariantSeed(null);
            setPhraseSeedWord(null);
            setNewTypeSeed("phrase");
            setDialogOpen(true);
            setNewCardAnchor(null);
          }}
        >
          Frase
        </MenuItem>
      </Menu>

      {feedback ? <Alert severity="success">{feedback}</Alert> : null}
      {categories.length === 0 ? (
        <Alert severity="warning">Primero crea una categoria para poder crear tarjetas.</Alert>
      ) : null}
      {cardsQuery.isError ? <Alert severity="error">Error cargando tarjetas</Alert> : null}
      {!cardsQuery.isLoading && cards.length > 0 && filteredCards.length === 0 && hasActiveFilters ? (
        <Alert severity="info">Hay tarjetas guardadas, pero los filtros actuales las estan ocultando. Pulsa Limpiar.</Alert>
      ) : null}

      <SectionCard compact>
        <Stack direction={{ xs: "column", md: "row" }} spacing={1.5}>
          <TextField
            label="Buscar"
            placeholder={`${language1Meta.label}, ${language2Meta.label} o etiqueta`}
            value={cardFilters.search}
            onChange={(event) => setCardFilter("search", event.target.value)}
            fullWidth
          />

          <TextField
            label="Categoria"
            select
            value={cardFilters.categoryId}
            onChange={(event) => setCardFilter("categoryId", event.target.value)}
            sx={{ minWidth: { xs: 0, md: 180 }, width: { xs: "100%", md: "auto" } }}
          >
            <MenuItem value="all">Todas</MenuItem>
            {categories.map((category) => (
              <MenuItem key={category.id} value={category.id}>
                {category.name}
              </MenuItem>
            ))}
          </TextField>

          <TextField
            label="Tipo"
            select
            value={cardFilters.type}
            onChange={(event) => setCardFilter("type", event.target.value as "all" | "word" | "phrase")}
            sx={{ minWidth: { xs: 0, md: 140 }, width: { xs: "100%", md: "auto" } }}
          >
            <MenuItem value="all">Todos</MenuItem>
            <MenuItem value="word">word</MenuItem>
            <MenuItem value="phrase">phrase</MenuItem>
          </TextField>

          <Autocomplete
            multiple
            options={availableSubcategories}
            value={cardFilters.subcategories ?? []}
            onChange={(_event, values) => setCardFilter("subcategories", values)}
            renderTags={(value, getTagProps) =>
              value.map((option, index) => (
                <Chip label={option} size="small" {...getTagProps({ index })} key={`${option}-${index}`} />
              ))
            }
            renderInput={(params) => <TextField {...params} label="Subcategorias" placeholder="Selecciona" />}
            sx={{ minWidth: { xs: 0, md: 220 }, width: { xs: "100%", md: "auto" } }}
          />

          <TextField
            label="Estado"
            select
            value={cardFilters.status}
            onChange={(event) =>
              setCardFilter("status", event.target.value as "all" | "new" | "learning" | "review" | "mastered")
            }
            sx={{ minWidth: { xs: 0, md: 160 }, width: { xs: "100%", md: "auto" } }}
          >
            <MenuItem value="all">Todos</MenuItem>
            <MenuItem value="new">new</MenuItem>
            <MenuItem value="learning">learning</MenuItem>
            <MenuItem value="review">review</MenuItem>
            <MenuItem value="mastered">mastered</MenuItem>
          </TextField>

          <TextField
            label="Agrupar"
            select
            value={groupBy}
            onChange={(event) => setGroupBy(event.target.value as CardGroupBy)}
            sx={{ minWidth: { xs: 0, md: 170 }, width: { xs: "100%", md: "auto" } }}
          >
            <MenuItem value="none">Sin agrupar</MenuItem>
            <MenuItem value="type">Por tipo</MenuItem>
            <MenuItem value="updatedAt">Por fecha (edicion)</MenuItem>
            <MenuItem value="createdAt">Por fecha (creacion)</MenuItem>
          </TextField>

          <Button variant="outlined" onClick={resetCardFilters}>
            Limpiar
          </Button>
        </Stack>
      </SectionCard>

      {!isMobile ? (
      <SectionCard sx={{ p: 0, overflow: "hidden" }}>
        <TableContainer sx={{ overflowX: "auto" }}>
        <Table size="small" sx={{ minWidth: tableMinWidth }}>
          <TableHead>
            <TableRow>
              {effectiveColumns.type ? <TableCell>Tipo</TableCell> : null}
              {effectiveColumns.lang1 ? <TableCell>{`${language1Meta.flag} ${language1Meta.label}`}</TableCell> : null}
              {effectiveColumns.lang2 ? <TableCell>{`${language2Meta.flag} ${language2Meta.label}`}</TableCell> : null}
              {effectiveColumns.lang3 ? <TableCell>{`${language3Meta.flag} ${language3Meta.label}`}</TableCell> : null}
              {effectiveColumns.category ? <TableCell>Categoria</TableCell> : null}
              {effectiveColumns.subcategory ? <TableCell>Subcategoria</TableCell> : null}
              {effectiveColumns.status ? <TableCell>Estado</TableCell> : null}
              {effectiveColumns.link ? <TableCell>Vinculo</TableCell> : null}
              {effectiveColumns.tags ? <TableCell>Etiquetas</TableCell> : null}
              {effectiveColumns.relations ? <TableCell>Relaciones</TableCell> : null}
              <TableCell
                align="right"
                sx={{
                  position: "sticky",
                  right: 0,
                  zIndex: 3,
                  bgcolor: "background.paper",
                  borderLeft: (theme) => `1px solid ${theme.palette.divider}`,
                }}
              >
                Acciones
              </TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {cardsQuery.isLoading ? (
              <TableRow>
                <TableCell colSpan={visibleColumnCount}>Cargando...</TableCell>
              </TableRow>
            ) : null}
            {!cardsQuery.isLoading && filteredCards.length === 0 ? (
              <TableRow>
                <TableCell colSpan={visibleColumnCount}>Sin resultados para los filtros actuales</TableCell>
              </TableRow>
            ) : null}
            {groupedCards.map((group) => (
              <Fragment key={`group-${group.key}`}>
                {groupBy !== "none" ? (
                  <TableRow sx={{ backgroundColor: (theme) => theme.palette.action.hover }}>
                    <TableCell colSpan={visibleColumnCount}>
                      <Typography variant="subtitle2" fontWeight={700}>
                        {group.label} ({group.cards.length})
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : null}

                {group.cards.map((card) => (
                  <TableRow
                    key={card.id}
                    hover
                    onClick={() => openDetailRoot(card)}
                    sx={{ cursor: "pointer" }}
                  >
                    {effectiveColumns.type ? <TableCell>{card.type}</TableCell> : null}
                    {effectiveColumns.lang1 ? <TableCell>{`${getLanguageMeta(card.lang1Code).flag} ${card.lang1Text}`}</TableCell> : null}
                    {effectiveColumns.lang2 ? <TableCell>{`${getLanguageMeta(card.lang2Code).flag} ${card.lang2Text}`}</TableCell> : null}
                    {effectiveColumns.lang3 ? <TableCell>{card.lang3Text ? `${getLanguageMeta(card.lang3Code).flag} ${card.lang3Text}` : "-"}</TableCell> : null}
                    {effectiveColumns.category ? <TableCell>{card.category?.name ?? (card.categoryId === "uncategorized" ? "Sin categoria" : card.categoryId)}</TableCell> : null}
                    {effectiveColumns.subcategory ? <TableCell>{card.subcategories?.length ? card.subcategories.join(", ") : "-"}</TableCell> : null}
                    {effectiveColumns.status ? (
                      <TableCell>
                        <Chip size="small" label={card.status} />
                      </TableCell>
                    ) : null}
                    {effectiveColumns.link ? (
                      <TableCell>
                        {card.baseCardId ? (
                          <Stack spacing={0.3}>
                            <Typography variant="body2" color="text.secondary">
                              Variante{card.variantLabel ? ` (${card.variantLabel})` : ""}
                            </Typography>
                            <Typography variant="caption" color="text.secondary">
                              Base: {cardById.get(card.baseCardId)?.lang1Text ?? card.baseCardId}
                            </Typography>
                          </Stack>
                        ) : (
                          <Typography variant="body2" color="text.secondary">
                            Base
                          </Typography>
                        )}
                      </TableCell>
                    ) : null}
                    {effectiveColumns.tags ? <TableCell>{card.tags.length ? card.tags.join(", ") : "-"}</TableCell> : null}
                    {effectiveColumns.relations ? (
                      <TableCell>
                        {card.type === "phrase" ? (
                          <Stack direction="row" spacing={0.4} useFlexGap flexWrap="wrap">
                            {(card.linkedCardIds ?? []).length ? (
                              (card.linkedCardIds ?? []).map((linkedId) => {
                                const linkedWord = cardById.get(linkedId);
                                if (!linkedWord) {
                                  return null;
                                }

                                return (
                                  <Chip
                                    key={`phrase-word-${card.id}-${linkedId}`}
                                    size="small"
                                    variant="outlined"
                                    clickable
                                    label={linkedWord.lang1Text}
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      setCardFilter("search", linkedWord.lang1Text);
                                      setCardFilter("type", "word");
                                    }}
                                  />
                                );
                              })
                            ) : (
                              <Typography variant="body2" color="text.secondary">-</Typography>
                            )}
                          </Stack>
                        ) : (
                          <Stack direction="row" spacing={0.4} useFlexGap flexWrap="wrap">
                            {(linkedPhraseIdsByWordId.get(card.id) ?? []).length ? (
                              (linkedPhraseIdsByWordId.get(card.id) ?? []).map((phraseId) => {
                                const phrase = cardById.get(phraseId);
                                if (!phrase) {
                                  return null;
                                }

                                return (
                                  <Chip
                                    key={`word-phrase-${card.id}-${phraseId}`}
                                    size="small"
                                    variant="outlined"
                                    clickable
                                    label={phrase.lang1Text}
                                    onClick={(event) => {
                                      event.stopPropagation();
                                      setCardFilter("search", phrase.lang1Text);
                                      setCardFilter("type", "phrase");
                                    }}
                                  />
                                );
                              })
                            ) : (
                              <Typography variant="body2" color="text.secondary">-</Typography>
                            )}
                          </Stack>
                        )}
                      </TableCell>
                    ) : null}
                    <TableCell
                      align="right"
                      sx={{
                        position: "sticky",
                        right: 0,
                        zIndex: 2,
                        bgcolor: "background.paper",
                        borderLeft: (theme) => `1px solid ${theme.palette.divider}`,
                      }}
                    >
                      <IconButton
                        size="medium"
                        aria-label="acciones"
                        sx={{
                          width: 34,
                          height: 34,
                          border: (theme) => `1px solid ${theme.palette.divider}`,
                          borderRadius: 1.5,
                        }}
                        onClick={(event) => {
                          event.stopPropagation();
                          setDesktopActionsAnchor(event.currentTarget);
                          setDesktopActionsCard(card);
                        }}
                      >
                        <IconDotsVertical size={17} />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                ))}
              </Fragment>
            ))}
          </TableBody>
        </Table>
        </TableContainer>
      </SectionCard>
      ) : (
        <Stack spacing={1.2}>
          {cardsQuery.isLoading ? <Alert severity="info">Cargando...</Alert> : null}
          {!cardsQuery.isLoading && filteredCards.length === 0 ? (
            <Alert severity="info">Sin resultados para los filtros actuales</Alert>
          ) : null}

          {groupedCards.map((group) => (
            <Stack key={`mobile-group-${group.key}`} spacing={0.8}>
              {groupBy !== "none" ? (
                <Paper
                  elevation={0}
                  sx={{
                    px: 1.25,
                    py: 1,
                    bgcolor: (theme) => theme.palette.action.hover,
                    border: (theme) => `1px solid ${theme.palette.divider}`,
                  }}
                >
                  <Typography variant="subtitle2" fontWeight={700}>
                    {group.label} ({group.cards.length})
                  </Typography>
                </Paper>
              ) : null}

              {group.cards.map((card) => (
                <Paper
                  key={card.id}
                  elevation={0}
                  sx={{
                    p: 1.5,
                    border: (theme) => `1px solid ${theme.palette.divider}`,
                    cursor: "pointer",
                  }}
                  onClick={() => openDetailRoot(card)}
                >
                  <Stack spacing={1}>
                    <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap" justifyContent="space-between" alignItems="center">
                      <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                      <Chip size="small" label={card.type} />
                      <Chip size="small" label={card.status} />
                      <Chip
                        size="small"
                        label={card.category?.name ?? (card.categoryId === "uncategorized" ? "Sin categoria" : card.categoryId)}
                      />
                      </Stack>
                      <IconButton
                        size="medium"
                        aria-label="acciones"
                        sx={{
                          width: 34,
                          height: 34,
                          border: (theme) => `1px solid ${theme.palette.divider}`,
                          borderRadius: 1.5,
                        }}
                        onClick={(event) => {
                          event.stopPropagation();
                          setMobileActionsCard(card);
                        }}
                      >
                        <IconDotsVertical size={17} />
                      </IconButton>
                    </Stack>

                    <Typography variant="body2">{`${getLanguageMeta(card.lang1Code).flag} ${card.lang1Text}`}</Typography>
                    <Typography variant="body2">{`${getLanguageMeta(card.lang2Code).flag} ${card.lang2Text}`}</Typography>
                    {card.lang3Text ? (
                      <Typography variant="body2">{`${getLanguageMeta(card.lang3Code).flag} ${card.lang3Text}`}</Typography>
                    ) : null}
                  </Stack>
                </Paper>
              ))}
            </Stack>
          ))}
        </Stack>
      )}

      <SectionCard sx={{ p: 0, overflow: "hidden" }}>
        <TablePagination
          component="div"
          count={totalFilteredCards}
          page={page}
          onPageChange={(_event, nextPage) => setPage(nextPage)}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={(event) => {
            setRowsPerPage(Number(event.target.value));
            setPage(0);
          }}
          rowsPerPageOptions={[8, 12, 24, 48]}
          labelRowsPerPage="Filas por pagina"
        />
      </SectionCard>

      <Menu
        anchorEl={displayAnchor}
        open={Boolean(displayAnchor)}
        onClose={() => setDisplayAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
      >
        <MenuItem
          onClick={() => {
            setCardsShowFullList(!cardsShowFullList);
            setDisplayAnchor(null);
          }}
        >
          <ListItemIcon sx={{ minWidth: 34 }}>
            <IconListDetails size={16} />
          </ListItemIcon>
          <ListItemText
            primary={cardsShowFullList ? "Mostrar columnas base" : "Ver listado completo"}
            slotProps={{ primary: { variant: "body2" } }}
          />
        </MenuItem>
        <MenuItem
          onClick={() => {
            if (displayAnchor) {
              setColumnsAnchor(displayAnchor);
            }
            setDisplayAnchor(null);
          }}
        >
          <ListItemIcon sx={{ minWidth: 34 }}>
            <IconColumns3 size={16} />
          </ListItemIcon>
          <ListItemText primary="Configurar columnas" slotProps={{ primary: { variant: "body2" } }} />
        </MenuItem>
      </Menu>

      <Menu
        anchorEl={columnsAnchor}
        open={Boolean(columnsAnchor)}
        onClose={() => setColumnsAnchor(null)}
        anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
        transformOrigin={{ vertical: "top", horizontal: "right" }}
      >
        <MenuItem dense onClick={() => setCardTableColumn("type", !cardTableColumns.type)}>
          <Checkbox size="small" checked={cardTableColumns.type} />
          <ListItemText primary="Tipo" slotProps={{ primary: { variant: "body2" } }} />
        </MenuItem>
        <MenuItem dense onClick={() => setCardTableColumn("lang1", !cardTableColumns.lang1)}>
          <Checkbox size="small" checked={cardTableColumns.lang1} />
          <ListItemText primary={`${language1Meta.label}`} slotProps={{ primary: { variant: "body2" } }} />
        </MenuItem>
        <MenuItem dense onClick={() => setCardTableColumn("lang2", !cardTableColumns.lang2)}>
          <Checkbox size="small" checked={cardTableColumns.lang2} />
          <ListItemText primary={`${language2Meta.label}`} slotProps={{ primary: { variant: "body2" } }} />
        </MenuItem>
        <MenuItem dense onClick={() => setCardTableColumn("lang3", !cardTableColumns.lang3)}>
          <Checkbox size="small" checked={cardTableColumns.lang3} />
          <ListItemText primary={`${language3Meta.label}`} slotProps={{ primary: { variant: "body2" } }} />
        </MenuItem>
        <MenuItem dense onClick={() => setCardTableColumn("category", !cardTableColumns.category)}>
          <Checkbox size="small" checked={cardTableColumns.category} />
          <ListItemText primary="Categoria" slotProps={{ primary: { variant: "body2" } }} />
        </MenuItem>
        <MenuItem dense onClick={() => setCardTableColumn("subcategory", !cardTableColumns.subcategory)}>
          <Checkbox size="small" checked={cardTableColumns.subcategory} />
          <ListItemText primary="Subcategoria" slotProps={{ primary: { variant: "body2" } }} />
        </MenuItem>
        <MenuItem dense onClick={() => setCardTableColumn("status", !cardTableColumns.status)}>
          <Checkbox size="small" checked={cardTableColumns.status} />
          <ListItemText primary="Estado" slotProps={{ primary: { variant: "body2" } }} />
        </MenuItem>
        <MenuItem dense onClick={() => setCardTableColumn("link", !cardTableColumns.link)}>
          <Checkbox size="small" checked={cardTableColumns.link} />
          <ListItemText primary="Vinculo" slotProps={{ primary: { variant: "body2" } }} />
        </MenuItem>
        <MenuItem dense onClick={() => setCardTableColumn("tags", !cardTableColumns.tags)}>
          <Checkbox size="small" checked={cardTableColumns.tags} />
          <ListItemText primary="Etiquetas" slotProps={{ primary: { variant: "body2" } }} />
        </MenuItem>
        <MenuItem dense onClick={() => setCardTableColumn("relations", !cardTableColumns.relations)}>
          <Checkbox size="small" checked={cardTableColumns.relations} />
          <ListItemText primary="Relaciones" slotProps={{ primary: { variant: "body2" } }} />
        </MenuItem>
      </Menu>

      <Menu
        anchorEl={desktopActionsAnchor}
        open={Boolean(desktopActionsAnchor)}
        onClose={() => {
          setDesktopActionsAnchor(null);
          setDesktopActionsCard(null);
        }}
        MenuListProps={{ sx: { minWidth: 200 } }}
      >
        {desktopActionsCard?.type === "word" ? (
          <AddToWordListButton
            cardId={desktopActionsCard.id}
            trigger="menuItem"
            label="Añadir a lista"
          />
        ) : null}
        {desktopActionsCard?.type === "word" ? (
          <MenuItem
            onClick={() => {
              if (!desktopActionsCard) {
                return;
              }

              setEditing(null);
              setVariantSeed(null);
              setPhraseSeedWord(desktopActionsCard);
              setDialogOpen(true);
              setDesktopActionsAnchor(null);
              setDesktopActionsCard(null);
            }}
          >
            <ListItemIcon sx={{ minWidth: 34 }}>
              <IconCopy size={16} />
            </ListItemIcon>
            <ListItemText primary="Crear frase" slotProps={{ primary: { variant: "body2" } }} />
          </MenuItem>
        ) : null}
        <MenuItem
          onClick={() => {
            if (!desktopActionsCard) {
              return;
            }

            setEditing(null);
            setVariantSeed(desktopActionsCard);
            setPhraseSeedWord(null);
            setDialogOpen(true);
            setDesktopActionsAnchor(null);
            setDesktopActionsCard(null);
          }}
        >
          <ListItemIcon sx={{ minWidth: 34 }}>
            <IconCopy size={16} />
          </ListItemIcon>
          <ListItemText primary="Crear variante" slotProps={{ primary: { variant: "body2" } }} />
        </MenuItem>
        <MenuItem
          onClick={() => {
            if (!desktopActionsCard) {
              return;
            }

            setEditing(desktopActionsCard);
            setVariantSeed(null);
            setPhraseSeedWord(null);
            setDialogOpen(true);
            setDesktopActionsAnchor(null);
            setDesktopActionsCard(null);
          }}
        >
          <ListItemIcon sx={{ minWidth: 34 }}>
            <IconEdit size={16} />
          </ListItemIcon>
          <ListItemText primary="Editar" slotProps={{ primary: { variant: "body2" } }} />
        </MenuItem>
        <MenuItem
          sx={{ color: "error.main" }}
          onClick={async () => {
            if (!desktopActionsCard) {
              return;
            }

            const confirmed = window.confirm(`Eliminar tarjeta \"${desktopActionsCard.lang1Text}\"?`);
            if (!confirmed) {
              return;
            }

            await deleteMutation.mutateAsync(desktopActionsCard.id);
            setDesktopActionsAnchor(null);
            setDesktopActionsCard(null);
          }}
        >
          <ListItemIcon sx={{ minWidth: 34, color: "inherit" }}>
            <IconTrash size={16} />
          </ListItemIcon>
          <ListItemText primary="Eliminar" slotProps={{ primary: { variant: "body2" } }} />
        </MenuItem>
      </Menu>

      <Drawer anchor="bottom" open={Boolean(mobileActionsCard)} onClose={() => setMobileActionsCard(null)}>
        <Stack spacing={1} sx={{ p: 2, pb: 3 }}>
          <Typography variant="subtitle1" fontWeight={700}>
            Acciones
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {mobileActionsCard?.lang1Text ?? ""}
          </Typography>

          <Button
            variant="outlined"
            onClick={() => {
              if (!mobileActionsCard) {
                return;
              }
              setEditing(null);
              setVariantSeed(mobileActionsCard);
              setPhraseSeedWord(null);
              setDialogOpen(true);
              setMobileActionsCard(null);
            }}
          >
            Crear variante
          </Button>

          {mobileActionsCard?.type === "word" ? (
            <Button
              variant="outlined"
              onClick={() => {
                if (!mobileActionsCard) {
                  return;
                }

                setEditing(null);
                setVariantSeed(null);
                setPhraseSeedWord(mobileActionsCard);
                setDialogOpen(true);
                setMobileActionsCard(null);
              }}
            >
              Crear frase
            </Button>
          ) : null}

          <Button
            variant="outlined"
            onClick={() => {
              if (!mobileActionsCard) {
                return;
              }
              setEditing(mobileActionsCard);
              setVariantSeed(null);
              setPhraseSeedWord(null);
              setDialogOpen(true);
              setMobileActionsCard(null);
            }}
          >
            Editar
          </Button>

          {mobileActionsCard?.type === "word" ? (
            <AddToWordListButton
              cardId={mobileActionsCard.id}
              fullWidth
              variant="outlined"
              label="Añadir a lista"
            />
          ) : null}

          <Button
            variant="contained"
            color="error"
            onClick={async () => {
              if (!mobileActionsCard) {
                return;
              }
              const confirmed = window.confirm(`Eliminar tarjeta \"${mobileActionsCard.lang1Text}\"?`);
              if (!confirmed) {
                return;
              }
              await deleteMutation.mutateAsync(mobileActionsCard.id);
              setMobileActionsCard(null);
            }}
          >
            Eliminar
          </Button>
        </Stack>
      </Drawer>

      <Dialog
        open={Boolean(detailCard)}
        onClose={() => {
          setDetailCard(null);
          setDetailHistory([]);
        }}
        fullWidth
        maxWidth="md"
      >
        <DialogTitle sx={{ px: 2 }}>
          <Stack direction="row" alignItems="center" spacing={1}>
            <IconButton
              size="small"
              aria-label={detailHistory.length > 0 ? "volver" : "cerrar"}
              onClick={handleDetailBack}
            >
              <IconArrowLeft size={18} />
            </IconButton>
            <Typography variant="h6" fontWeight={700}>
              {detailCard ? `${detailCard.type === "word" ? "Palabra" : "Frase"}` : "Detalle de tarjeta"}
            </Typography>
          </Stack>
        </DialogTitle>
        <DialogContent dividers>
          {detailCard ? (
            <Stack spacing={2}>
              <Stack direction={{ xs: "column", md: "row" }} spacing={1.2}>
                <Paper
                  elevation={0}
                  sx={{
                    p: 1.25,
                    border: (theme) => `1px solid ${theme.palette.divider}`,
                    borderLeft: (theme) => `4px solid ${theme.palette.primary.main}`,
                    bgcolor: "background.paper",
                    flex: 1,
                    position: "relative",
                  }}
                >
                  <IconButton
                    size="small"
                    aria-label="Reproducir audio idioma 1"
                    disabled={!detailCard.audioLang1}
                    onClick={() => playCardAudio(detailCard.audioLang1 ?? "")}
                    sx={{
                      position: "absolute",
                      top: 8,
                      right: 8,
                      color: "primary.main",
                      bgcolor: (theme) => alpha(theme.palette.primary.main, 0.1),
                      "&:hover": {
                        bgcolor: (theme) => alpha(theme.palette.primary.main, 0.18),
                      },
                    }}
                  >
                    <IconVolume size={16} />
                  </IconButton>
                  <Typography variant="caption" color="primary.main" fontWeight={700}>{`${getLanguageMeta(detailCard.lang1Code).flag} ${getLanguageMeta(detailCard.lang1Code).label}`}</Typography>
                  <Typography variant="h6" fontWeight={700} color="text.primary">{detailCard.lang1Text || "-"}</Typography>
                </Paper>

                <Paper
                  elevation={0}
                  sx={{
                    p: 1.25,
                    border: (theme) => `1px solid ${theme.palette.divider}`,
                    borderLeft: (theme) => `4px solid ${theme.palette.secondary.main}`,
                    bgcolor: "background.paper",
                    flex: 1,
                    position: "relative",
                  }}
                >
                  <IconButton
                    size="small"
                    aria-label="Reproducir audio idioma 2"
                    disabled={!detailCard.audioLang2}
                    onClick={() => playCardAudio(detailCard.audioLang2 ?? "")}
                    sx={{
                      position: "absolute",
                      top: 8,
                      right: 8,
                      color: "secondary.main",
                      bgcolor: (theme) => alpha(theme.palette.secondary.main, 0.1),
                      "&:hover": {
                        bgcolor: (theme) => alpha(theme.palette.secondary.main, 0.18),
                      },
                    }}
                  >
                    <IconVolume size={16} />
                  </IconButton>
                  <Typography variant="caption" color="secondary.main" fontWeight={700}>{`${getLanguageMeta(detailCard.lang2Code).flag} ${getLanguageMeta(detailCard.lang2Code).label}`}</Typography>
                  <Typography variant="h6" fontWeight={700} color="text.primary">{detailCard.lang2Text || "-"}</Typography>
                </Paper>

                <Paper
                  elevation={0}
                  sx={{
                    p: 1.25,
                    border: (theme) => `1px solid ${theme.palette.divider}`,
                    borderLeft: (theme) => `4px solid ${theme.palette.info.main}`,
                    bgcolor: "background.paper",
                    flex: 1,
                    position: "relative",
                  }}
                >
                  <IconButton
                    size="small"
                    aria-label="Reproducir audio idioma 3"
                    disabled={!detailCard.audioLang3}
                    onClick={() => playCardAudio(detailCard.audioLang3 ?? "")}
                    sx={{
                      position: "absolute",
                      top: 8,
                      right: 8,
                      color: "info.main",
                      bgcolor: (theme) => alpha(theme.palette.info.main, 0.1),
                      "&:hover": {
                        bgcolor: (theme) => alpha(theme.palette.info.main, 0.18),
                      },
                    }}
                  >
                    <IconVolume size={16} />
                  </IconButton>
                  <Typography variant="caption" color="info.main" fontWeight={700}>{`${getLanguageMeta(detailCard.lang3Code).flag} ${getLanguageMeta(detailCard.lang3Code).label}`}</Typography>
                  <Typography variant="h6" fontWeight={700} color="text.primary">{detailCard.lang3Text || "-"}</Typography>
                </Paper>
              </Stack>

              {detailCard.type === "word" ? (
                <Stack spacing={1}>
                  <Typography variant="subtitle2" fontWeight={700}>Frases donde se utiliza</Typography>
                  {detailRelatedPhrases.length === 0 ? (
                    <Typography variant="body2" color="text.secondary">No hay frases vinculadas</Typography>
                  ) : (
                    <Stack spacing={0.8}>
                      {detailRelatedPhrases.map((phrase) => (
                        <Paper
                          key={phrase.id}
                          elevation={0}
                          onClick={() => openDetailNested(phrase)}
                          sx={{
                            p: 1,
                            border: (theme) => `1px solid ${theme.palette.divider}`,
                            cursor: "pointer",
                            "&:hover": {
                              bgcolor: "action.hover",
                            },
                          }}
                        >
                          <Typography variant="body2" fontWeight={600}>{phrase.lang1Text}</Typography>
                          <Typography variant="body2" color="text.secondary">{phrase.lang2Text}</Typography>
                          {phrase.lang3Text ? <Typography variant="body2" color="text.secondary">{phrase.lang3Text}</Typography> : null}
                        </Paper>
                      ))}
                    </Stack>
                  )}
                </Stack>
              ) : null}

              {detailCard.type === "phrase" ? (
                <Stack spacing={1}>
                  <Typography variant="subtitle2" fontWeight={700}>Palabras utilizadas</Typography>
                  {detailRelatedWords.length === 0 ? (
                    <Typography variant="body2" color="text.secondary">No hay palabras vinculadas</Typography>
                  ) : (
                    <Stack spacing={0.8}>
                      {detailRelatedWords.map((word) => (
                        <Paper
                          key={word.id}
                          elevation={0}
                          onClick={() => openDetailNested(word)}
                          sx={{
                            p: 1,
                            border: (theme) => `1px solid ${theme.palette.divider}`,
                            cursor: "pointer",
                            "&:hover": {
                              bgcolor: "action.hover",
                            },
                          }}
                        >
                          <Typography variant="body2" fontWeight={600}>{word.lang1Text}</Typography>
                          <Typography variant="body2" color="text.secondary">{word.lang2Text}</Typography>
                          {word.lang3Text ? <Typography variant="body2" color="text.secondary">{word.lang3Text}</Typography> : null}
                        </Paper>
                      ))}
                    </Stack>
                  )}
                </Stack>
              ) : null}
            </Stack>
          ) : null}
        </DialogContent>
        <DialogActions>
          <Button
            variant="outlined"
            startIcon={<IconEdit size={16} />}
            onClick={() => {
              if (!detailCard) {
                return;
              }

              setEditing(detailCard);
              setVariantSeed(null);
              setPhraseSeedWord(null);
              setDialogOpen(true);
              setDetailCard(null);
              setDetailHistory([]);
            }}
          >
            Editar
          </Button>
          <Button
            onClick={() => {
              setDetailCard(null);
              setDetailHistory([]);
            }}
          >
            Cerrar
          </Button>
        </DialogActions>
      </Dialog>

      <CardFormDialog
        open={dialogOpen}
        editing={editing}
        variantSeed={variantSeed}
        phraseSeedWord={phraseSeedWord}
        newTypeSeed={newTypeSeed}
        allCards={cards}
        categories={categories}
        subcategoryOptions={allSubcategoryOptions}
        languageSlots={languageSlots}
        onQuickCreateWord={quickCreateWordFromPhrase}
        onOpenCardForEdit={(card) => {
          setEditing(card);
          setVariantSeed(null);
          setPhraseSeedWord(null);
          setNewTypeSeed(null);
          setDialogOpen(true);
        }}
        onClose={() => {
          setDialogOpen(false);
          setEditing(null);
          setVariantSeed(null);
          setPhraseSeedWord(null);
          setNewTypeSeed(null);
        }}
        onSubmit={submitCard}
      />
    </Stack>
  );
}
