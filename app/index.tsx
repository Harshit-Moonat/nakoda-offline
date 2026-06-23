import { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  FlatList,
  TouchableOpacity,
  Image,
  RefreshControl,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Search, Plus, Menu, Package, X } from "lucide-react-native";
import { colors, radii, spacing, formatPrice } from "@/src/theme";
import {
  CategoriesAPI,
  ProductsAPI,
  type Category,
  type Product,
} from "@/src/api/client";
import { resolveImageUri } from "@/src/data/images";
import { runAutoBackupIfDue } from "@/src/data/backup";
import { CategoryDrawer } from "@/src/components/CategoryDrawer";
import { storage } from "@/src/utils/storage";

export default function HomeScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [language, setLanguage] = useState<"en" | "hi">("en");
  const [languageLoaded, setLanguageLoaded] = useState(false);
  const LANGUAGE_KEY = "app_language";

  const load = useCallback(async () => {
    try {
      const [prods, cats] = await Promise.all([
        ProductsAPI.list(search || undefined, selectedCategory || undefined),
        CategoriesAPI.list(),
      ]);
      setProducts(prods);
      setCategories(cats);
    } catch (e) {
      console.warn("Load error", e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [search, selectedCategory]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  useEffect(() => {
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [search, selectedCategory, load]);

  // Run daily auto-backup once on mount (fire-and-forget)
  useEffect(() => {
    runAutoBackupIfDue().catch((e) => console.warn("auto-backup", e));
  }, []);

  useEffect(() => {
  (async () => {
    const saved = await storage.getItem<"en" | "hi">(
      LANGUAGE_KEY,
      "en"
    );

    if (saved === "en" || saved === "hi") {
      setLanguage(saved);
    }

    setLanguageLoaded(true);
  })();
}, []);

useEffect(() => {
  if (!languageLoaded) return;

  storage.setItem(LANGUAGE_KEY, language);
}, [language, languageLoaded]);

  const categoryMap = useMemo(() => {
    const m: Record<string, string> = {};
    categories.forEach((c) => (m[c.id] = c.name));
    return m;
  }, [categories]);

  const selectedCategoryName = selectedCategory ? categoryMap[selectedCategory] : null;

  const renderItem = ({ item }: { item: Product }) => (
    <TouchableOpacity
      testID={`product-card-${item.id}`}
      style={styles.card}
      onPress={() => router.push(`/product/${item.id}`)}
      activeOpacity={0.85}
    >
      <View style={styles.thumb}>
        {item.image ? (
          <Image
            source={{ uri: resolveImageUri(item.image) || "" }}
            style={styles.thumbImg}
          />
        ) : (
          <Package size={28} color={colors.textMuted} strokeWidth={1.5} />
        )}
      </View>
      <View style={styles.cardBody}>
        <Text style={styles.cardName} numberOfLines={1}>
          {item.name}
        </Text>
        {item.category_id && categoryMap[item.category_id] ? (
          <Text style={styles.cardCategory}>{categoryMap[item.category_id]}</Text>
        ) : null}
        <View style={styles.cardMetaRow}>
          <Text style={styles.cardPrice}>{formatPrice(item.price)}</Text>
          <View style={styles.qtyPill}>
            <Text style={styles.qtyPillText}>
              {item.total_quantity} {item.has_sizes ? "total" : "in stock"}
            </Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={[styles.root, { paddingTop: insets.top }]} testID="home-screen">
      <View style={styles.header}>
        <TouchableOpacity
          testID="open-drawer-button"
          style={styles.iconBtn}
          onPress={() => setDrawerOpen(true)}
        >
          <Menu size={20} color={colors.textMain} strokeWidth={1.6} />
        </TouchableOpacity>
        <Text style={styles.title} numberOfLines={1}>
          Nakoda Fancy Dresswala
        </Text>
        <TouchableOpacity
          style={styles.langBtn}
          onPress={() =>
            setLanguage((prev) => (prev === "en" ? "hi" : "en"))
          }
        >
          <Text style={styles.langBtnText}>
            {language === "en" ? "EN" : "हि"}
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.searchWrap}>
        <Search size={18} color={colors.textMuted} strokeWidth={1.5} />
        <TextInput
          testID="product-search-input"
          style={styles.searchInput}
          placeholder="Search products"
          placeholderTextColor={colors.textMuted}
          value={search}
          onChangeText={setSearch}
          returnKeyType="search"
        />
      </View>

      {selectedCategoryName ? (
        <View style={styles.activeFilterRow}>
          <View style={styles.activeFilterPill} testID="active-category-pill">
            <Text style={styles.activeFilterLabel}>Category:</Text>
            <Text style={styles.activeFilterValue} numberOfLines={1}>
              {selectedCategoryName}
            </Text>
            <TouchableOpacity
              testID="clear-category-filter"
              onPress={() => setSelectedCategory(null)}
              style={styles.clearBtn}
              hitSlop={8}
            >
              <X size={14} color="#fff" strokeWidth={2.2} />
            </TouchableOpacity>
          </View>
        </View>
      ) : (
        <View style={{ height: 16 }} />
      )}

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : products.length === 0 ? (
        <View style={styles.center} testID="empty-state">
          <View style={styles.emptyIcon}>
            <Package size={42} color={colors.textMuted} strokeWidth={1.2} />
          </View>
          <Text style={styles.emptyTitle}>
            {search || selectedCategory ? "No matching products" : "No products yet"}
          </Text>
          <Text style={styles.emptyHint}>
            {search || selectedCategory
              ? "Try clearing filters or adjusting your search"
              : "Tap the + button to add your first item"}
          </Text>
        </View>
      ) : (
        <FlatList
          testID="products-list"
          data={products}
          keyExtractor={(p) => p.id}
          renderItem={renderItem}
          contentContainerStyle={{
            paddingHorizontal: spacing.screen,
            paddingBottom: 120,
            paddingTop: 8,
            gap: spacing.item,
          }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
              tintColor={colors.primary}
            />
          }
        />
      )}

      <TouchableOpacity
        testID="add-product-fab"
        style={[styles.fab, { bottom: insets.bottom + 24 }]}
        onPress={() => router.push("/product/new")}
        activeOpacity={0.9}
      >
        <Plus size={26} color="#fff" strokeWidth={2} />
      </TouchableOpacity>

      <CategoryDrawer
        visible={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        categories={categories}
        selectedCategory={selectedCategory}
        onSelect={setSelectedCategory}
        onManage={() => router.push("/categories")}
        onOpenBackups={() => router.push("/backups")}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  header: {
    paddingHorizontal: spacing.screen,
    paddingTop: 12,
    paddingBottom: 16,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
  },
  title: {
    flex: 1,
    fontSize: 20,
    fontWeight: "500",
    color: colors.textMain,
    letterSpacing: -0.4,
    textAlign: "center",
  },
  iconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
  },
  iconBtnGhost: { width: 44, height: 44 },
  searchWrap: {
    marginHorizontal: spacing.screen,
    backgroundColor: colors.surface,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 16,
    height: 48,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  langBtn: {
    minWidth: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
  },

  langBtnText: {
    fontSize: 12,
    fontWeight: "600",
    color: colors.textMain,
  },
  searchInput: { flex: 1, fontSize: 15, color: colors.textMain, paddingVertical: 0 },
  activeFilterRow: {
    paddingHorizontal: spacing.screen,
    paddingTop: 14,
    paddingBottom: 8,
  },
  activeFilterPill: {
    alignSelf: "flex-start",
    maxWidth: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.primary,
    paddingLeft: 14,
    paddingRight: 6,
    paddingVertical: 6,
    borderRadius: radii.pill,
  },
  activeFilterLabel: { color: "#ffffffb3", fontSize: 12, fontWeight: "500" },
  activeFilterValue: {
    color: "#fff",
    fontSize: 13,
    fontWeight: "600",
    maxWidth: 220,
  },
  clearBtn: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#ffffff33",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 4,
  },
  card: {
    flexDirection: "row",
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    gap: 14,
  },
  thumb: {
    width: 80,
    height: 80,
    borderRadius: radii.image,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  thumbImg: { width: "100%", height: "100%" },
  cardBody: { flex: 1, justifyContent: "space-between" },
  cardName: { fontSize: 16, fontWeight: "600", color: colors.textMain },
  cardCategory: {
    fontSize: 12,
    color: colors.textMuted,
    marginTop: 2,
    textTransform: "uppercase",
    letterSpacing: 1.2,
  },
  cardMetaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 6,
  },
  cardPrice: { fontSize: 16, fontWeight: "600", color: colors.primary },
  qtyPill: {
    backgroundColor: colors.background,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
  },
  qtyPillText: { fontSize: 11, color: colors.textMuted, fontWeight: "500" },
  fab: {
    position: "absolute",
    right: 24,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.18,
    shadowRadius: 12,
    elevation: 6,
  },
  center: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 },
  emptyIcon: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  emptyTitle: { fontSize: 18, fontWeight: "600", color: colors.textMain, marginBottom: 6 },
  emptyHint: { fontSize: 14, color: colors.textMuted, textAlign: "center" },
});
