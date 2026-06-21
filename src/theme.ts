export const colors = {
  background: "#FAF9F6",
  surface: "#FFFFFF",
  primary: "#5C715E",
  primaryActive: "#4A5B4C",
  secondary: "#C17F59",
  textMain: "#2D2C2A",
  textMuted: "#757470",
  border: "#E6E4DD",
  destructive: "#993333",
  success: "#5C715E",
};

export const radii = {
  card: 16,
  pill: 9999,
  input: 12,
  image: 12,
  sheet: 24,
};

export const spacing = {
  screen: 24,
  card: 16,
  item: 16,
  bento: 12,
};

export const CURRENCY = "₹";

export const formatPrice = (n: number) => {
  const safe = Number.isFinite(n) ? n : 0;
  return `${CURRENCY}${safe.toLocaleString("en-IN", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
};
