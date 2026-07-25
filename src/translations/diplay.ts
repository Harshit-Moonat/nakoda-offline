export function displayName(
  language: "en" | "hi",
  item: {
    name_en: string;
    name_hi: string;
  }
) {
  return language === "hi"
    ? (item.name_hi || item.name_en)
    : item.name_en;
}