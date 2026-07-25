// Sorts size entries into a sensible ascending order:
//   1. Purely numeric sizes (28, 32, 36, 40...) — ascending numerically
//   2. Common named sizes (XS, S, M, L, XL, XXL, XXXL...) — in that canonical order
//   3. Anything else — alphabetically, as a fallback
//
// Used anywhere a product's size list is displayed or saved, so the order is
// consistent across the add/edit form, the detail screen, and the quick
// quantity sheet.

const NAMED_SIZE_ORDER = [
  "XS",
  "S",
  "M",
  "L",
  "XL",
  "XXL",
  "2XL",
  "XXXL",
  "3XL",
  "4XL",
  "FREE SIZE",
  "FREE",
];

function rankSize(label: string): { group: 0 | 1 | 2; value: number; label: string } {
  const clean = label.trim();
  const upper = clean.toUpperCase();
  const num = Number(clean);
  if (clean !== "" && Number.isFinite(num)) {
    return { group: 0, value: num, label: upper };
  }
  const namedIdx = NAMED_SIZE_ORDER.indexOf(upper);
  if (namedIdx !== -1) {
    return { group: 1, value: namedIdx, label: upper };
  }
  return { group: 2, value: 0, label: upper };
}

export function sortSizeEntries<T extends { size: string }>(items: T[]): T[] {
  return [...items].sort((a, b) => {
    const ra = rankSize(a.size);
    const rb = rankSize(b.size);
    if (ra.group !== rb.group) return ra.group - rb.group;
    if (ra.value !== rb.value) return ra.value - rb.value;
    return ra.label.localeCompare(rb.label);
  });
}
