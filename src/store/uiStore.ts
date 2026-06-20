import { create } from "zustand";
import { persist } from "zustand/middleware";
import type { CardStatus, CardType } from "@/shared/types/card";

type CardFilters = {
  categoryId: string | "all";
  subcategories: string[];
  type: CardType | "all";
  status: CardStatus | "all";
  search: string;
};

export type CardTableColumns = {
  type: boolean;
  lang1: boolean;
  lang2: boolean;
  lang3: boolean;
  category: boolean;
  subcategory: boolean;
  status: boolean;
  link: boolean;
  tags: boolean;
  relations: boolean;
};

type UiState = {
  activeCategoryId: string | null;
  setActiveCategoryId: (categoryId: string | null) => void;
  studyFromLanguageCode: string;
  studyToLanguageCode: string;
  setStudyDirection: (fromCode: string, toCode: string) => void;
  cardFilters: CardFilters;
  setCardFilter: <K extends keyof CardFilters>(key: K, value: CardFilters[K]) => void;
  resetCardFilters: () => void;
  cardTableColumns: CardTableColumns;
  setCardTableColumn: <K extends keyof CardTableColumns>(key: K, value: CardTableColumns[K]) => void;
  cardsShowFullList: boolean;
  setCardsShowFullList: (value: boolean) => void;
};

const initialCardFilters: CardFilters = {
  categoryId: "all",
  subcategories: [],
  type: "all",
  status: "all",
  search: "",
};

const initialCardTableColumns: CardTableColumns = {
  type: true,
  lang1: true,
  lang2: true,
  lang3: false,
  category: true,
  subcategory: true,
  status: true,
  link: true,
  tags: true,
  relations: true,
};

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      activeCategoryId: null,
      setActiveCategoryId: (categoryId) => set({ activeCategoryId: categoryId }),
      studyFromLanguageCode: "es",
      studyToLanguageCode: "en",
      setStudyDirection: (fromCode, toCode) =>
        set({
          studyFromLanguageCode: fromCode,
          studyToLanguageCode: toCode,
        }),
      cardFilters: initialCardFilters,
      setCardFilter: (key, value) =>
        set((state) => ({
          cardFilters: {
            ...state.cardFilters,
            [key]: value,
          },
        })),
      resetCardFilters: () => set({ cardFilters: initialCardFilters }),
      cardTableColumns: initialCardTableColumns,
      setCardTableColumn: (key, value) =>
        set((state) => ({
          cardTableColumns: {
            ...state.cardTableColumns,
            [key]: value,
          },
        })),
      cardsShowFullList: false,
      setCardsShowFullList: (value) => set({ cardsShowFullList: value }),
    }),
    {
      name: "anki-ui-store",
      version: 4,
      migrate: (persistedState, version) => {
        if (!persistedState || typeof persistedState !== "object") {
          return persistedState as UiState;
        }

        const state = persistedState as {
          cardFilters?: Partial<CardFilters>;
          studyFromLanguageCode?: string;
          studyToLanguageCode?: string;
          cardTableColumns?: Partial<CardTableColumns>;
          cardsShowFullList?: boolean;
        };

        if (version < 4) {
          return {
            ...persistedState,
            studyFromLanguageCode: state.studyFromLanguageCode ?? "es",
            studyToLanguageCode: state.studyToLanguageCode ?? "en",
            cardFilters: {
              ...initialCardFilters,
              ...(state.cardFilters ?? {}),
              subcategories: Array.isArray(state.cardFilters?.subcategories)
                ? state.cardFilters?.subcategories
                : [],
            },
            cardTableColumns: {
              ...initialCardTableColumns,
              ...(state.cardTableColumns ?? {}),
            },
            cardsShowFullList: state.cardsShowFullList ?? false,
          } as UiState;
        }

        return persistedState as UiState;
      },
    },
  ),
);
