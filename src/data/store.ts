// Native (Android/iOS) data store — backed by SQLite via db.ts.
// Web uses store.web.ts instead (Metro picks it automatically for web
// builds based on the .web.ts extension); see that file for the JSON-blob
// implementation used there.

import { ensureDbReady } from "./db";
import { deleteImages } from "./images";
import type { Product, Category, SizeEntry, MergeResult } from "./types";

export type { Product, Category, SizeEntry, MergeResult };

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

type ProductRow = {
  id: string;
  name_en: string;
  name_hi: string | null;
  price: number;
  category_id: string | null;
  image: string | null;
  images: string;
  has_sizes: number;
  sizes: string;
  quantity: number;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

function rowToProduct(row: ProductRow): Product {
  let sizes: SizeEntry[] = [];
  try {
    sizes = row.sizes ? (JSON.parse(row.sizes) as SizeEntry[]) : [];
  } catch {
    sizes = [];
  }
  let images: string[] = [];
  try {
    images = row.images ? (JSON.parse(row.images) as string[]) : [];
  } catch {
    images = [];
  }
  if (images.length === 0 && row.image) images = [row.image];
  const base: Product = {
    id: row.id,
    name_en: row.name_en,
    name_hi: row.name_hi || "",
    price: row.price,
    category_id: row.category_id,
    image: row.image,
    images,
    has_sizes: !!row.has_sizes,
    sizes,
    quantity: row.quantity,
    total_quantity: 0,
    created_at: row.created_at,
    updated_at: row.updated_at,
    deleted_at: row.deleted_at,
  };
  return { ...base, total_quantity: computeTotal(base) };
}

type CategoryRow = {
  id: string;
  name_en: string;
  name_hi: string | null;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

function rowToCategory(row: CategoryRow): Category {
  return {
    id: row.id,
    name_en: row.name_en,
    name_hi: row.name_hi || "",
    created_at: row.created_at,
    updated_at: row.updated_at,
    deleted_at: row.deleted_at,
  };
}

// ------------------------ Products ------------------------
export const ProductsRepo = {
  async list(search?: string, categoryId?: string): Promise<Product[]> {
    const db = await ensureDbReady();
    const clauses: string[] = ["deleted_at IS NULL"];
    const params: (string | number)[] = [];
    if (categoryId) {
      clauses.push("category_id = ?");
      params.push(categoryId);
    }
    if (search && search.trim()) {
      clauses.push("(LOWER(name_en) LIKE ? OR LOWER(name_hi) LIKE ?)");
      const q = `%${search.toLowerCase().trim()}%`;
      params.push(q, q);
    }
    const rows = db.getAllSync<ProductRow>(
      `SELECT * FROM products WHERE ${clauses.join(" AND ")} ORDER BY created_at DESC`,
      params
    );
    return rows.map(rowToProduct);
  },

  async get(id: string): Promise<Product | null> {
    const db = await ensureDbReady();
    const row = db.getFirstSync<ProductRow>(
      "SELECT * FROM products WHERE id = ? AND deleted_at IS NULL",
      [id]
    );
    return row ? rowToProduct(row) : null;
  },

  async create(input: Partial<Product>): Promise<Product> {
    const name_en = (input.name_en || "").trim();
    const name_hi = (input.name_hi || "").trim();
    if (!name_en) throw new Error("Product name required");
    const db = await ensureDbReady();
    const now = nowIso();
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
      created_at: now,
      updated_at: now,
      deleted_at: null,
    };
    db.runSync(
      `INSERT INTO products (id, name_en, name_hi, price, category_id, image, images, has_sizes, sizes, quantity, created_at, updated_at, deleted_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        product.id,
        product.name_en,
        product.name_hi,
        product.price,
        product.category_id,
        product.image,
        JSON.stringify(product.images),
        product.has_sizes ? 1 : 0,
        JSON.stringify(product.sizes),
        product.quantity,
        product.created_at,
        product.updated_at,
        null,
      ]
    );
    return { ...product, total_quantity: computeTotal(product) };
  },

  async update(id: string, input: Partial<Product>): Promise<Product> {
    const db = await ensureDbReady();
    const row = db.getFirstSync<ProductRow>("SELECT * FROM products WHERE id = ?", [id]);
    if (!row) throw new Error("Product not found");
    const current = rowToProduct(row);

    // Figure out the new gallery. Prefer `images` when provided; fall back to
    // treating a lone `image` field (legacy callers) as replacing the gallery
    // with a single photo.
    let nextImages = current.images;
    if (input.images !== undefined) {
      nextImages = input.images;
    } else if ("image" in input && input.image !== current.image) {
      nextImages = input.image ? [input.image] : [];
    }
    // Delete any files that dropped out of the gallery so we don't leak
    // orphaned files on disk.
    const removedFiles = current.images.filter((f) => !nextImages.includes(f));
    if (removedFiles.length) await deleteImages(removedFiles);

    const merged: Product = {
      ...current,
      ...input,
      sizes: input.sizes !== undefined ? input.sizes : current.sizes,
      images: nextImages,
      image: nextImages[0] ?? null,
      updated_at: nowIso(),
    };

    db.runSync(
      `UPDATE products SET name_en=?, name_hi=?, price=?, category_id=?, image=?, images=?, has_sizes=?, sizes=?, quantity=?, updated_at=?
       WHERE id=?`,
      [
        merged.name_en,
        merged.name_hi,
        merged.price,
        merged.category_id,
        merged.image,
        JSON.stringify(merged.images),
        merged.has_sizes ? 1 : 0,
        JSON.stringify(merged.sizes),
        merged.quantity,
        merged.updated_at,
        id,
      ]
    );
    return { ...merged, total_quantity: computeTotal(merged) };
  },

  async remove(id: string): Promise<void> {
    const db = await ensureDbReady();
    const row = db.getFirstSync<ProductRow>("SELECT * FROM products WHERE id = ?", [id]);
    if (!row) return;
    const now = nowIso();
    // Soft delete: keep a tombstone (and its images) so this can be restored
    // from the "Recently Deleted" screen, and so the deletion can propagate
    // to other devices during a merge-import instead of being undone by
    // their backup. Images are only removed when the item is permanently
    // deleted (see permanentlyDelete) or its tombstone is purged with age.
    db.runSync("UPDATE products SET deleted_at = ?, updated_at = ? WHERE id = ?", [now, now, id]);
  },

  // "Recently Deleted" — tombstoned products, newest deletion first.
  async listDeleted(): Promise<Product[]> {
    const db = await ensureDbReady();
    const rows = db.getAllSync<ProductRow>(
      "SELECT * FROM products WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC"
    );
    return rows.map(rowToProduct);
  },

  // Undo a soft delete. The product's data and images (if still present on
  // disk) come back exactly as they were.
  async restore(id: string): Promise<Product> {
    const db = await ensureDbReady();
    const row = db.getFirstSync<ProductRow>(
      "SELECT * FROM products WHERE id = ? AND deleted_at IS NOT NULL",
      [id]
    );
    if (!row) throw new Error("Product not found in trash");
    const now = nowIso();
    db.runSync("UPDATE products SET deleted_at = NULL, updated_at = ? WHERE id = ?", [now, id]);
    const restored = db.getFirstSync<ProductRow>("SELECT * FROM products WHERE id = ?", [id]);
    return rowToProduct(restored!);
  },

  // Permanently remove a tombstoned product and its image files. Cannot be undone.
  async permanentlyDelete(id: string): Promise<void> {
    const db = await ensureDbReady();
    const row = db.getFirstSync<ProductRow>(
      "SELECT * FROM products WHERE id = ? AND deleted_at IS NOT NULL",
      [id]
    );
    if (!row) return;
    const product = rowToProduct(row);
    if (product.images.length) await deleteImages(product.images);
    db.runSync("DELETE FROM products WHERE id = ?", [id]);
  },

  // Used by backup/restore (full overwrite — use mergeSnapshot for normal restores)
  async _replaceAll(items: Product[]): Promise<void> {
    const db = await ensureDbReady();
    db.withTransactionSync(() => {
      db.runSync("DELETE FROM products");
      for (const p of items) {
        const images = p.images && p.images.length ? p.images : p.image ? [p.image] : [];
        db.runSync(
          `INSERT INTO products (id, name_en, name_hi, price, category_id, image, images, has_sizes, sizes, quantity, created_at, updated_at, deleted_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            p.id,
            p.name_en,
            p.name_hi ?? "",
            p.price ?? 0,
            p.category_id ?? null,
            p.image ?? images[0] ?? null,
            JSON.stringify(images),
            p.has_sizes ? 1 : 0,
            JSON.stringify(p.sizes || []),
            p.quantity ?? 0,
            p.created_at,
            p.updated_at || p.created_at,
            p.deleted_at ?? null,
          ]
        );
      }
    });
  },
};

// ------------------------ Categories ------------------------
export const CategoriesRepo = {
  async list(): Promise<Category[]> {
    const db = await ensureDbReady();
    const rows = db.getAllSync<CategoryRow>(
      "SELECT * FROM categories WHERE deleted_at IS NULL ORDER BY name_en COLLATE NOCASE ASC"
    );
    return rows.map(rowToCategory);
  },

  async create(name_en: string, name_hi: string): Promise<Category> {
    const en = name_en.trim();
    const hi = name_hi.trim();
    if (!en) throw new Error("Category name required");
    const db = await ensureDbReady();
    const existing = db.getFirstSync<CategoryRow>(
      "SELECT * FROM categories WHERE deleted_at IS NULL AND LOWER(name_en) = ?",
      [en.toLowerCase()]
    );
    if (existing) throw new Error("Category already exists");
    const now = nowIso();
    const cat: Category = {
      id: genId(),
      name_en: en,
      name_hi: hi,
      created_at: now,
      updated_at: now,
      deleted_at: null,
    };
    db.runSync(
      "INSERT INTO categories (id, name_en, name_hi, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?)",
      [cat.id, cat.name_en, cat.name_hi, cat.created_at, cat.updated_at, null]
    );
    return cat;
  },

  async remove(id: string): Promise<void> {
    const db = await ensureDbReady();
    const row = db.getFirstSync<CategoryRow>("SELECT * FROM categories WHERE id = ?", [id]);
    if (!row) return;
    const now = nowIso();
    db.withTransactionSync(() => {
      // Soft delete so the deletion can propagate through merge-import.
      db.runSync("UPDATE categories SET deleted_at = ?, updated_at = ? WHERE id = ?", [now, now, id]);
      // Unset category on products
      db.runSync(
        "UPDATE products SET category_id = NULL, updated_at = ? WHERE category_id = ?",
        [now, id]
      );
    });
  },

  async _replaceAll(items: Category[]): Promise<void> {
    const db = await ensureDbReady();
    db.withTransactionSync(() => {
      db.runSync("DELETE FROM categories");
      for (const c of items) {
        db.runSync(
          "INSERT INTO categories (id, name_en, name_hi, created_at, updated_at, deleted_at) VALUES (?, ?, ?, ?, ?, ?)",
          [
            c.id,
            c.name_en,
            c.name_hi ?? "",
            c.created_at,
            c.updated_at || c.created_at,
            c.deleted_at ?? null,
          ]
        );
      }
    });
  },
};

// Used by backup — includes tombstoned rows so deletions can propagate through merges
export async function exportSnapshot() {
  const db = await ensureDbReady();
  const productRows = db.getAllSync<ProductRow>("SELECT * FROM products");
  const categoryRows = db.getAllSync<CategoryRow>("SELECT * FROM categories");
  return {
    products: productRows.map(rowToProduct),
    categories: categoryRows.map(rowToCategory),
    exportedAt: nowIso(),
    version: 2,
  };
}

export async function importSnapshot(snap: {
  products: Product[];
  categories: Category[];
}): Promise<void> {
  await CategoriesRepo._replaceAll(snap.categories || []);
  await ProductsRepo._replaceAll(snap.products || []);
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
  const current = await exportSnapshot();

  const prodResult = mergeById(current.products, snap.products || []);
  const catResult = mergeById(current.categories, snap.categories || []);

  await CategoriesRepo._replaceAll(catResult.merged);
  await ProductsRepo._replaceAll(prodResult.merged);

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
  const db = await ensureDbReady();
  const cutoff = Date.now() - olderThanDays * 24 * 60 * 60 * 1000;
  const isStale = (deletedAt?: string | null) =>
    !!deletedAt && new Date(deletedAt).getTime() < cutoff;

  const staleProductRows = db
    .getAllSync<ProductRow>("SELECT * FROM products WHERE deleted_at IS NOT NULL")
    .filter((r) => isStale(r.deleted_at));
  const staleCategories = db
    .getAllSync<{ id: string; deleted_at: string | null }>(
      "SELECT id, deleted_at FROM categories WHERE deleted_at IS NOT NULL"
    )
    .filter((r) => isStale(r.deleted_at));

  for (const row of staleProductRows) {
    const images = rowToProduct(row).images;
    if (images.length) await deleteImages(images);
  }

  db.withTransactionSync(() => {
    for (const r of staleProductRows) db.runSync("DELETE FROM products WHERE id = ?", [r.id]);
    for (const r of staleCategories) db.runSync("DELETE FROM categories WHERE id = ?", [r.id]);
  });
}
