import { apiGet, apiPatch } from "@/shared/api/client";
import { settingsSchema, type Settings } from "@/shared/types/settings";

const SETTINGS_LANGUAGE_CACHE_KEY = "anki-settings-language-overrides";

type LanguageOverrides = Pick<Settings, "language1Code" | "language2Code" | "language3Code">;

function readLanguageOverrides(): Partial<LanguageOverrides> {
  try {
    const raw = window.localStorage.getItem(SETTINGS_LANGUAGE_CACHE_KEY);
    if (!raw) {
      return {};
    }

    const parsed = JSON.parse(raw) as Partial<LanguageOverrides>;
    return {
      language1Code: typeof parsed.language1Code === "string" ? parsed.language1Code : undefined,
      language2Code: typeof parsed.language2Code === "string" ? parsed.language2Code : undefined,
      language3Code: typeof parsed.language3Code === "string" ? parsed.language3Code : undefined,
    };
  } catch {
    return {};
  }
}

function writeLanguageOverrides(settings: Partial<LanguageOverrides>): void {
  try {
    window.localStorage.setItem(SETTINGS_LANGUAGE_CACHE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage write issues to keep settings flow resilient.
  }
}

export async function getMainSettings(): Promise<Settings> {
  const data = await apiGet<unknown>("/settings/settings-main");
  const parsed = settingsSchema.parse(data);
  const languageOverrides = readLanguageOverrides();

  return {
    ...parsed,
    language1Code: languageOverrides.language1Code ?? parsed.language1Code,
    language2Code: languageOverrides.language2Code ?? parsed.language2Code,
    language3Code: languageOverrides.language3Code ?? parsed.language3Code,
  };
}

type SettingsPatch = Partial<
  Pick<
    Settings,
    | "dailyNewLimit"
    | "dailyReviewLimit"
    | "studyQueueMode"
    | "studyOrder"
    | "defaultDirection"
    | "language1Code"
    | "language2Code"
    | "language3Code"
  >
>;

export async function updateMainSettings(input: SettingsPatch): Promise<Settings> {
  const data = await apiPatch<unknown, SettingsPatch>("/settings/settings-main", input);
  const parsed = settingsSchema.parse(data);

  writeLanguageOverrides({
    language1Code: input.language1Code ?? parsed.language1Code,
    language2Code: input.language2Code ?? parsed.language2Code,
    language3Code: input.language3Code ?? parsed.language3Code,
  });

  return {
    ...parsed,
    language1Code: input.language1Code ?? parsed.language1Code,
    language2Code: input.language2Code ?? parsed.language2Code,
    language3Code: input.language3Code ?? parsed.language3Code,
  };
}
