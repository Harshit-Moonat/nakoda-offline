// Shared data types for products/categories. Kept in one place so the
// SQLite-backed store (native) and the JSON-blob store (web) stay in sync.

export type SizeEntry = { size: string; quantity: number };

export type Product = {
  id: string;
  name_en: string;
  name_hi: string;
  price: number;
  category_id: string | null;
  image: string | null; // cover photo — always kept in sync with images[0]
  images: string[]; // full gallery, in display order; images[0] is the cover
  has_sizes: boolean;
  sizes: SizeEntry[];
  quantity: number;
  total_quantity: number;
  created_at: string;
  updated_at: string;
  deleted_at?: string | null;
};

export type Category = {
  id: string;
  created_at: string;
  updated_at: string;
  name_hi: string;
  name_en: string;
  deleted_at?: string | null;
};

export type MergeResult = {
  products: { added: number; updated: number; skipped: number };
  categories: { added: number; updated: number; skipped: number };
};
