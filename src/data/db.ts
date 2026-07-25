// SQLite database setup for native (Android/iOS). Web keeps using the
// JSON-blob store (see store.web.ts) since expo-sqlite's web support needs
// extra hosting requirements (OPFS / cross-origin isolation) this app
// doesn't otherwise need.

import * as SQLite from "expo-sqlite";
import { storage } from "@/src/utils/storage";
import type { Product, Category } from "./types";

const DB_NAME = "nakoda.db";

const LEGACY_PRODUCTS_KEY = "nakoda:products";
const LEGACY_CATEGORIES_KEY = "nakoda:categories";
const MIGRATION_DONE_KEY = "nakoda:sqlite_migrated_v1";

let db: SQLite.SQLiteDatabase | null = null;

function getDb(): SQLite.SQLiteDatabase {
  if (!db) {
    db = SQLite.openDatabaseSync(DB_NAME);
    db.execSync("PRAGMA journal_mode = WAL;");
  }
  return db;
}

function ensureSchema(): void {
  const database = getDb();
  database.execSync(`
    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY NOT NULL,
      name_en TEXT NOT NULL,
      name_hi TEXT,
      price REAL NOT NULL DEFAULT 0,
      category_id TEXT,
      image TEXT,
      images TEXT NOT NULL DEFAULT '[]',
      has_sizes INTEGER NOT NULL DEFAULT 0,
      sizes TEXT NOT NULL DEFAULT '[]',
      quantity INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);
    CREATE INDEX IF NOT EXISTS idx_products_deleted ON products(deleted_at);
    CREATE INDEX IF NOT EXISTS idx_products_updated ON products(updated_at);

    CREATE TABLE IF NOT EXISTS categories (
      id TEXT PRIMARY KEY NOT NULL,
      name_en TEXT NOT NULL,
      name_hi TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_categories_deleted ON categories(deleted_at);
  `);

  // Upgrade path: DBs created before the "images" gallery column existed.
  const cols = database.getAllSync<{ name: string }>("PRAGMA table_info(products)");
  const hasImagesCol = cols.some((c) => c.name === "images");
  if (!hasImagesCol) {
    database.execSync("ALTER TABLE products ADD COLUMN images TEXT NOT NULL DEFAULT '[]'");
    // Backfill: any product that already had a single cover photo becomes a
    // one-item gallery, so it doesn't just vanish from the new gallery UI.
    const rows = database.getAllSync<{ id: string; image: string | null }>(
      "SELECT id, image FROM products WHERE image IS NOT NULL"
    );
    database.withTransactionSync(() => {
      for (const r of rows) {
        database.runSync("UPDATE products SET images = ? WHERE id = ?", [
          JSON.stringify([r.image]),
          r.id,
        ]);
      }
    });
  }
}

// One-time import of data from the old AsyncStorage JSON-blob store (used
// before the SQLite migration) so existing installs don't lose their data
// the first time they open the app after updating.
async function migrateFromLegacyStorage(): Promise<void> {
  const already = await storage.getItem<string>(MIGRATION_DONE_KEY, "");
  if (already) return;

  const database = getDb();
  const countRow = database.getFirstSync<{ c: number }>(
    "SELECT COUNT(*) as c FROM products"
  );
  const hasRows = (countRow?.c ?? 0) > 0;

  if (!hasRows) {
    try {
      const rawProducts = await storage.getItem<string>(LEGACY_PRODUCTS_KEY, "");
      const rawCategories = await storage.getItem<string>(LEGACY_CATEGORIES_KEY, "");
      const products: Product[] = rawProducts ? JSON.parse(rawProducts) : [];
      const categories: Category[] = rawCategories ? JSON.parse(rawCategories) : [];

      database.withTransactionSync(() => {
        for (const c of categories) {
          database.runSync(
            `INSERT OR REPLACE INTO categories (id, name_en, name_hi, created_at, updated_at, deleted_at)
             VALUES (?, ?, ?, ?, ?, ?)`,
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
        for (const p of products) {
          database.runSync(
            `INSERT OR REPLACE INTO products
              (id, name_en, name_hi, price, category_id, image, images, has_sizes, sizes, quantity, created_at, updated_at, deleted_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              p.id,
              p.name_en,
              p.name_hi ?? "",
              p.price ?? 0,
              p.category_id ?? null,
              p.image ?? null,
              JSON.stringify(
                (p as any).images && (p as any).images.length
                  ? (p as any).images
                  : p.image
                  ? [p.image]
                  : []
              ),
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
    } catch (e) {
      console.warn("[db] legacy migration failed", e);
    }
  }

  await storage.setItem(MIGRATION_DONE_KEY, "1");
}

let initPromise: Promise<void> | null = null;

// Call before any query. Safe to call many times — schema creation and the
// legacy migration only run once (guarded internally).
export async function ensureDbReady(): Promise<SQLite.SQLiteDatabase> {
  if (!initPromise) {
    initPromise = (async () => {
      ensureSchema();
      await migrateFromLegacyStorage();
    })();
  }
  await initPromise;
  return getDb();
}
