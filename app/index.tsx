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
import * as Haptics from "expo-haptics";
import { Search, Plus, Menu, Package, X } from "lucide-react-native";
import { colors, radii, spacing, formatPrice } from "@/src/theme";
import {
  CategoriesAPI,
  ProductsAPI,
  type Category,
  type Product,
  type SizeEntry,
} from "@/src/api/client";
import { resolveImageUri } from "@/src/data/images";
import { runAutoBackupIfDue } from "@/src/data/backup";
import { CategoryDrawer } from "@/src/components/CategoryDrawer";
import { QuickQuantitySheet } from "@/src/components/QuickQuantitySheet";
import { storage } from "@/src/utils/storage";
import { translations } from "@/src/translations/translations";
import { useLanguage } from "@/src/translations/LanguageContext";
import { displayName } from "@/src/translations/diplay";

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
  const [quickQtyProduct, setQuickQtyProduct] = useState<Product | null>(null);
  const { language, setLanguage, t } = useLanguage();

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

  const categoryMap = useMemo(() => {
    const m: Record<string, string> = {};
    categories.forEach((c) => {
      m[c.id] = displayName(language, c);
    });
    return m;
  }, [categories]);

  const selectedCategoryName = selectedCategory ? categoryMap[selectedCategory] : null;

  // FlatList's numColumns splits items into equal-width flex cells per row;
  // with an odd count the final row's single card would stretch to fill the
  // whole row, so we pad with an invisible placeholder cell instead.
  const gridData = useMemo<(Product | { id: string; __placeholder: true })[]>(() => {
    if (products.length % 2 === 0) return products;
    return [...products, { id: "__placeholder__", __placeholder: true as const }];
  }, [products]);

  const renderItem = ({
    item,
  }: {
    item: Product | { id: string; __placeholder: true };
  }) => {
    if ("__placeholder" in item) {
      return <View style={styles.card} pointerEvents="none" />;
    }
    return (
      <TouchableOpacity
        testID={`product-card-${item.id}`}
        style={styles.card}
        onPress={() => router.push(`/product/${item.id}`)}
        onLongPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
          setQuickQtyProduct(item);
        }}
        delayLongPress={350}
        activeOpacity={0.85}
      >
        <View style={styles.thumb}>
          {item.image ? (
            <Image
              source={{ uri: resolveImageUri(item.image) || "" }}
              style={styles.thumbImg}
              resizeMode="cover"
            />
          ) : (
            <Package size={32} color={colors.textMuted} strokeWidth={1.3} />
          )}
        </View>
        <View style={styles.cardBody}>
          <Text style={styles.cardName} numberOfLines={1}>
            {displayName(language, item)}
          </Text>
          {item.category_id && categoryMap[item.category_id] ? (
            <Text style={styles.cardCategory} numberOfLines={1}>
              {categoryMap[item.category_id]}
            </Text>
          ) : null}
          <View style={styles.cardFooter}>
            <Text style={styles.cardPrice} numberOfLines={1}>
              {formatPrice(item.price)}
            </Text>
            <View style={styles.qtyPill}>
              <Text style={styles.qtyPillText}>
                {item.total_quantity} {item.has_sizes ? t.total : t.inStock}
              </Text>
            </View>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  const handleQuickQtySave = async (updates: { quantity?: number; sizes?: SizeEntry[] }) => {
    if (!quickQtyProduct) return;
    await ProductsAPI.update(quickQtyProduct.id, updates);
    await load();
  };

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
            setLanguage(language === "en" ? "hi" : "en")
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
          placeholder={t.searchProducts}
          placeholderTextColor={colors.textMuted}
          value={search}
          onChangeText={setSearch}
          returnKeyType="search"
        />
      </View>

      {selectedCategoryName ? (
        <View style={styles.activeFilterRow}>
          <View style={styles.activeFilterPill} testID="active-category-pill">
            <Text style={styles.activeFilterLabel}>{t.category}:</Text>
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
            {search || selectedCategory ? t.noMatchingProducts : t.noProductsYet}
          </Text>
          <Text style={styles.emptyHint}>
            {search || selectedCategory
              ? t.tryAdjustingSearch
              : t.tapPlusToAdd}
          </Text>
        </View>
      ) : (
        <FlatList
          testID="products-list"
          data={gridData}
          keyExtractor={(p) => p.id}
          renderItem={renderItem}
          numColumns={2}
          columnWrapperStyle={{ gap: spacing.item }}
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
        onOpenTrash={() => router.push("/trash")}
      />

      <QuickQuantitySheet
        visible={!!quickQtyProduct}
        product={quickQtyProduct}
        onClose={() => setQuickQtyProduct(null)}
        onSave={handleQuickQtySave}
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
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  thumb: {
    width: "100%",
    aspectRatio: 0.85,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
  },
  thumbImg: { width: "100%", height: "100%" },
  cardBody: { padding: 10, gap: 3 },
  cardName: { fontSize: 14, fontWeight: "600", color: colors.textMain },
  cardCategory: {
    fontSize: 10,
    color: colors.textMuted,
    textTransform: "uppercase",
    letterSpacing: 1,
  },
  cardFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 4,
    gap: 6,
  },
  cardPrice: { flexShrink: 1, fontSize: 14, fontWeight: "700", color: colors.primary },
  qtyPill: {
    backgroundColor: colors.background,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
  },
  qtyPillText: { fontSize: 10, color: colors.textMuted, fontWeight: "500" },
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
