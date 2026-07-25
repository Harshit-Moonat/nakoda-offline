// Web data store — JSON blobs in AsyncStorage (IndexedDB-backed on web).
// Native (Android/iOS) uses SQLite instead; see store.ts + db.ts.
// Metro automatically picks this file when bundling for web, and store.ts
// for every other platform, based on the .web.ts extension.

import { storage } from "@/src/utils/storage";
import { deleteImages } from "./images";
import type { Product, Category, SizeEntry, MergeResult } from "./types";

export type { Product, Category, SizeEntry, MergeResult };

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
    const parsed = JSON.parse(raw) as Product[];
    // Normalize records saved before the images[] gallery field existed.
    return parsed.map((p) => ({
      ...p,
      images: p.images && p.images.length ? p.images : p.image ? [p.image] : [],
    }));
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
    const all = (await readProducts()).filter((p) => !p.deleted_at);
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
    const found = all.find((p) => p.id === id && !p.deleted_at);
    return found ? serializeProduct(found) : null;
  },

  async create(input: Partial<Product>): Promise<Product> {
    const name_en = (input.name_en || "").trim();
    const name_hi = (input.name_hi || "").trim();
    if (!name_en) throw new Error("Product name required");
    const images =
      input.images && input.images.length
        ? input.images
        : input.image
        ? [input.image]
        : [];
    const product: Product = {
      id: genId(),
      name_en,
      name_hi,
      price: input.price ?? 0,
      category_id: input.category_id ?? null,
      image: images[0] ?? null,
      images,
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

    // Figure out the new gallery. Prefer `images` when provided; fall back to
    // treating a lone `image` field (legacy callers) as replacing the gallery
    // with a single photo.
    let nextImages = current.images || [];
    if (input.images !== undefined) {
      nextImages = input.images;
    } else if ("image" in input && input.image !== current.image) {
      nextImages = input.image ? [input.image] : [];
    }
    const removedFiles = (current.images || []).filter((f) => !nextImages.includes(f));
    if (removedFiles.length) await deleteImages(removedFiles);

    const merged: Product = {
      ...current,
      ...input,
      sizes: input.sizes !== undefined ? input.sizes : current.sizes,
      images: nextImages,
      image: nextImages[0] ?? null,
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
    const now = nowIso();
    // Soft delete: keep a tombstone (and its images) so this can be restored
    // from the "Recently Deleted" screen, and so the deletion can propagate
    // to other devices during a merge-import instead of being undone by
    // their backup. Images are only removed when the item is permanently
    // deleted (see permanentlyDelete) or its tombstone is purged with age.
    all[idx] = {
      ...removed,
      deleted_at: now,
      updated_at: now,
    };
    await writeProducts(all);
  },

  // "Recently Deleted" — tombstoned products, newest deletion first.
  async listDeleted(): Promise<Product[]> {
    const all = await readProducts();
    return all
      .filter((p) => !!p.deleted_at)
      .sort((a, b) => ((a.deleted_at || "") < (b.deleted_at || "") ? 1 : -1))
      .map(serializeProduct);
  },

  // Undo a soft delete. The product's data and images (if still present on
  // disk) come back exactly as they were.
  async restore(id: string): Promise<Product> {
    const all = await readProducts();
    const idx = all.findIndex((p) => p.id === id && p.deleted_at);
    if (idx < 0) throw new Error("Product not found in trash");
    const restored: Product = { ...all[idx], deleted_at: null, updated_at: nowIso() };
    all[idx] = restored;
    await writeProducts(all);
    return serializeProduct(restored);
  },

  // Permanently remove a tombstoned product and its image files. Cannot be undone.
  async permanentlyDelete(id: string): Promise<void> {
    const all = await readProducts();
    const idx = all.findIndex((p) => p.id === id && p.deleted_at);
    if (idx < 0) return;
    const product = all[idx];
    if (product.images && product.images.length) await deleteImages(product.images);
    all.splice(idx, 1);
    await writeProducts(all);
  },

  // Used by backup/restore (full overwrite — use mergeSnapshot for normal restores)
  async _replaceAll(items: Product[]): Promise<void> {
    await writeProducts(items);
  },
};

// ------------------------ Categories ------------------------
export const CategoriesRepo = {
  async list(): Promise<Category[]> {
    const all = (await readCategories()).filter((c) => !c.deleted_at);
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
      (c) => !c.deleted_at && c.name_en.toLowerCase() === en.toLowerCase()
    );
    if (existing) throw new Error("Category already exists");
    const cat: Category = {
      id: genId(),
      name_en: en,
      name_hi: hi,
      created_at: nowIso(),
      updated_at: nowIso(),
    };
    all.push(cat);
    await writeCategories(all);
    return cat;
  },

  async remove(id: string): Promise<void> {
    const all = await readCategories();
    const idx = all.findIndex((c) => c.id === id);
    if (idx < 0) return;
    // Soft delete so the deletion can propagate through merge-import.
    all[idx] = { ...all[idx], deleted_at: nowIso(), updated_at: nowIso() };
    await writeCategories(all);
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

// ------------------- Merge (used by "merge restore" / sync) -------------------
// Last-write-wins by updated_at. A tombstone (deleted_at set) is treated like
// any other update: whichever record has the newer updated_at wins, so a
// delete on device A only "beats" a later edit on device B, never the other
// way around. This function does NOT touch image files — callers should
// merge/copy images separately (see backup.ts).
function mergeById<T extends { id: string; updated_at: string }>(
  current: T[],
  incoming: T[]
): { merged: T[]; added: number; updated: number; skipped: number } {
  const byId = new Map<string, T>();
  for (const item of current) byId.set(item.id, item);

  let added = 0;
  let updated = 0;
  let skipped = 0;

  for (const inc of incoming) {
    const existing = byId.get(inc.id);
    if (!existing) {
      byId.set(inc.id, inc);
      added += 1;
      continue;
    }
    const incTime = new Date(inc.updated_at).getTime() || 0;
    const curTime = new Date(existing.updated_at).getTime() || 0;
    if (incTime > curTime) {
      byId.set(inc.id, inc);
      updated += 1;
    } else {
      skipped += 1;
    }
  }

  return { merged: Array.from(byId.values()), added, updated, skipped };
}

export async function mergeSnapshot(snap: {
  products: Product[];
  categories: Category[];
}): Promise<MergeResult> {
  const currentProducts = await readProducts();
  const currentCategories = await readCategories();

  const prodResult = mergeById(currentProducts, snap.products || []);
  const catResult = mergeById(currentCategories, snap.categories || []);

  await writeProducts(prodResult.merged);
  await writeCategories(catResult.merged);

  return {
    products: {
      added: prodResult.added,
      updated: prodResult.updated,
      skipped: prodResult.skipped,
    },
    categories: {
      added: catResult.added,
      updated: catResult.updated,
      skipped: catResult.skipped,
    },
  };
}

// Permanently drop tombstones older than `olderThanDays`. Only run this once
// you're confident every device has already synced past that point — a
// purged tombstone can no longer "win" a delete over a stale backup.
export async function purgeOldTombstones(olderThanDays = 90): Promise<void> {
  const cutoff = Date.now() - olderThanDays * 24 * 60 * 60 * 1000;
  const isStale = (deletedAt?: string | null) =>
    !!deletedAt && new Date(deletedAt).getTime() < cutoff;

  const products = await readProducts();
  const staleProducts = products.filter((p) => isStale(p.deleted_at));
  for (const p of staleProducts) {
    if (p.images && p.images.length) await deleteImages(p.images);
  }
  const keptProducts = products.filter((p) => !isStale(p.deleted_at));
  if (keptProducts.length !== products.length) await writeProducts(keptProducts);

  const categories = await readCategories();
  const keptCategories = categories.filter((c) => !isStale(c.deleted_at));
  if (keptCategories.length !== categories.length) await writeCategories(keptCategories);
}
