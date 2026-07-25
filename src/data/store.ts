import { storage } from "@/src/utils/storage";
import { deleteImage } from "./images";

export type SizeEntry = { size: string; quantity: number };

export type Product = {
  id: string;
  name_en: string;
  name_hi: string;
  price: number;
  category_id: string | null;
  image: string | null; // filename (native) | base64/data url (web) | null
  has_sizes: boolean;
  sizes: SizeEntry[];
  quantity: number;
  total_quantity: number;
  created_at: string;
  updated_at: string;
};

export type Category = {
  id: string;
  created_at: string;
  name_hi: string;
  name_en: string;
};

const PRODUCTS_KEY = "nakoda:products";
const CATEGORIES_KEY = "nakoda:categories";

function nowIso(): string {
  return new Date().toISOString();
}

function genId(): string {
  return (
    Date.now().toString(36) + Math.random().toString(36).slice(2, 10)
  );
}

function computeTotal(p: Pick<Product, "has_sizes" | "sizes" | "quantity">): number {
  if (p.has_sizes) return (p.sizes || []).reduce((s, x) => s + (x.quantity || 0), 0);
  return p.quantity || 0;
}

async function readProducts(): Promise<Product[]> {
  const raw = await storage.getItem<string>(PRODUCTS_KEY, "");
  if (!raw) return [];
  try {
    return JSON.parse(raw) as Product[];
  } catch {
    return [];
  }
}

async function writeProducts(items: Product[]): Promise<void> {
  await storage.setItem(PRODUCTS_KEY, JSON.stringify(items));
}

async function readCategories(): Promise<Category[]> {
  const raw = await storage.getItem<string>(CATEGORIES_KEY, "");
  if (!raw) return [];
  try {
    return JSON.parse(raw) as Category[];
  } catch {
    return [];
  }
}

async function writeCategories(items: Category[]): Promise<void> {
  await storage.setItem(CATEGORIES_KEY, JSON.stringify(items));
}

function serializeProduct(p: Product): Product {
  return { ...p, total_quantity: computeTotal(p) };
}

// ------------------------ Products ------------------------
export const ProductsRepo = {
  async list(search?: string, categoryId?: string): Promise<Product[]> {
    const all = await readProducts();
    const filtered = all.filter((p) => {
      if (categoryId && p.category_id !== categoryId) return false;
      if (search) {
        const q = search.toLowerCase().trim();

        const matches =
          p.name_en.toLowerCase().includes(q) ||
          p.name_hi.toLowerCase().includes(q);

        if (!matches) return false;
      }
      return true;
    });
    filtered.sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
    return filtered.map(serializeProduct);
  },

  async get(id: string): Promise<Product | null> {
    const all = await readProducts();
    const found = all.find((p) => p.id === id);
    return found ? serializeProduct(found) : null;
  },

  async create(input: Partial<Product>): Promise<Product> {
    const name_en = (input.name_en || "").trim();
    const name_hi = (input.name_hi || "").trim();
    if (!name_en) throw new Error("Product name required");
    const product: Product = {
      id: genId(),
      name_en,
      name_hi,
      price: input.price ?? 0,
      category_id: input.category_id ?? null,
      image: input.image ?? null,
      has_sizes: !!input.has_sizes,
      sizes: input.sizes || [],
      quantity: input.quantity ?? 0,
      total_quantity: 0,
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    const all = await readProducts();
    all.push(product);
    await writeProducts(all);
    return serializeProduct(product);
  },

  async update(id: string, input: Partial<Product>): Promise<Product> {
    const all = await readProducts();
    const idx = all.findIndex((p) => p.id === id);
    if (idx < 0) throw new Error("Product not found");
    const current = all[idx];
    // If image is being replaced or cleared, delete the old file
    if (
      "image" in input &&
      input.image !== current.image &&
      current.image
    ) {
      await deleteImage(current.image);
    }
    const merged: Product = {
      ...current,
      ...input,
      sizes: input.sizes !== undefined ? input.sizes : current.sizes,
      updated_at: nowIso(),
    };
    all[idx] = merged;
    await writeProducts(all);
    return serializeProduct(merged);
  },

  async remove(id: string): Promise<void> {
    const all = await readProducts();
    const idx = all.findIndex((p) => p.id === id);
    if (idx < 0) return;
    const removed = all[idx];
    if (removed.image) await deleteImage(removed.image);
    all.splice(idx, 1);
    await writeProducts(all);
  },

  // Used by backup/restore
  async _replaceAll(items: Product[]): Promise<void> {
    await writeProducts(items);
  },
};

// ------------------------ Categories ------------------------
export const CategoriesRepo = {
  async list(): Promise<Category[]> {
    const all = await readCategories();
    return [...all].sort((a, b) => a.name_en.localeCompare(b.name_en));
  },

  async create(
    name_en: string,
    name_hi: string
  ): Promise<Category> {
    const en = name_en.trim();
    const hi = name_hi.trim();

    if (!en) throw new Error("Category name required");
    const all = await readCategories();
    const existing = all.find(
      c => c.name_en.toLowerCase() === en.toLowerCase()
    ); 
    if (existing) throw new Error("Category already exists");
    const cat: Category = { id: genId(), name_en: en, name_hi: hi, created_at: nowIso() };
    all.push(cat);
    await writeCategories(all);
    return cat;
  },

  async remove(id: string): Promise<void> {
    const all = await readCategories();
    const next = all.filter((c) => c.id !== id);
    await writeCategories(next);
    // Unset category on products
    const prods = await readProducts();
    let touched = false;
    for (const p of prods) {
      if (p.category_id === id) {
        p.category_id = null;
        p.updated_at = nowIso();
        touched = true;
      }
    }
    if (touched) await writeProducts(prods);
  },

  async _replaceAll(items: Category[]): Promise<void> {
    await writeCategories(items);
  },
};

// Used by backup
export async function exportSnapshot() {
  return {
    products: await readProducts(),
    categories: await readCategories(),
    exportedAt: nowIso(),
    version: 1,
  };
}

export async function importSnapshot(snap: {
  products: Product[];
  categories: Category[];
}): Promise<void> {
  await writeProducts(snap.products || []);
  await writeCategories(snap.categories || []);
}
