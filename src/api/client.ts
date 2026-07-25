// Shim that re-exports the local repositories using the same shape the screens
// already use. We previously had an HTTP-backed client here; the app now runs
// fully offline so this just delegates to /src/data/store.

import {
  ProductsRepo,
  CategoriesRepo,
  type Product,
  type Category,
  type SizeEntry,
} from "@/src/data/store";

export type { Product, Category, SizeEntry };

export const ProductsAPI = {
  list: (search?: string, categoryId?: string) =>
    ProductsRepo.list(search, categoryId),
  get: async (id: string): Promise<Product> => {
    const p = await ProductsRepo.get(id);
    if (!p) throw new Error("Product not found");
    return p;
  },
  create: (payload: Partial<Product>) => ProductsRepo.create(payload),
  update: (id: string, payload: Partial<Product>) => ProductsRepo.update(id, payload),
  remove: (id: string) => ProductsRepo.remove(id),
  listDeleted: () => ProductsRepo.listDeleted(),
  restore: (id: string) => ProductsRepo.restore(id),
  permanentlyDelete: (id: string) => ProductsRepo.permanentlyDelete(id),
};

export const CategoriesAPI = {
  list: () => CategoriesRepo.list(),
  create: (name_en: string, name_hi: string) =>
    CategoriesRepo.create(name_en, name_hi),
  remove: (id: string) => CategoriesRepo.remove(id),
};
