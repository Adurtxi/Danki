export const LANGUAGE_OPTIONS = [
  { code: "es", label: "Castellano", flag: "🇪🇸" },
  { code: "en", label: "Ingles", flag: "🇬🇧" },
  { code: "de", label: "Aleman", flag: "🇩🇪" },
  { code: "fr", label: "Frances", flag: "🇫🇷" },
  { code: "it", label: "Italiano", flag: "🇮🇹" },
  { code: "pt", label: "Portugues", flag: "🇵🇹" },
] as const;

export type LanguageCode = (typeof LANGUAGE_OPTIONS)[number]["code"];

export function getLanguageMeta(code: string | undefined) {
  return LANGUAGE_OPTIONS.find((item) => item.code === code) ?? { code: code ?? "", label: code ?? "", flag: "🏳️" };
}
