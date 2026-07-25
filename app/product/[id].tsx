import { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  ScrollView,
  ActivityIndicator,
  useWindowDimensions,
} from "react-native";
import { useLocalSearchParams, useRouter, Stack } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Pencil, Trash2, ArrowLeft, Package } from "lucide-react-native";
import { colors, radii, spacing, formatPrice } from "@/src/theme";
import {
  CategoriesAPI,
  ProductsAPI,
  type Category,
  type Product,
} from "@/src/api/client";
import { resolveImageUri } from "@/src/data/images";
import { sortSizeEntries } from "@/src/utils/sortSizes";
import { confirmAction, notify } from "@/src/utils/dialog";
import { useLanguage } from "@/src/translations/LanguageContext";
import { displayName } from "@/src/translations/diplay";

export default function ProductDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const [product, setProduct] = useState<Product | null>(null);
  const [category, setCategory] = useState<Category | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const { t, language } = useLanguage();


  const load = useCallback(async () => {
    try {
      const p = await ProductsAPI.get(id);
      setProduct(p);
      setActiveImageIndex(0);
      if (p.category_id) {
        const cats = await CategoriesAPI.list();
        setCategory(cats.find((c) => c.id === p.category_id) || null);
      }
    } catch (e) {
      console.warn(e);
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleDelete = async () => {
    const ok = await confirmAction({
      title: t.deleteProduct,
      message: t.removeProductMessage.replace(
        "{name}",
        product ? displayName(language, product) : ""),
      confirmLabel: t.delete,
      destructive: true,
    });
    if (!ok) return;
    try {
      await ProductsAPI.remove(id);
      router.back();
    } catch (e) {
      notify(t.error, t.couldNotDeleteProduct);
    }
  };

  if (loading || !product) {
    return (
      <View style={styles.center}>
        <Stack.Screen options={{ headerShown: false }} />
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const galleryImages =
    product.images && product.images.length
      ? product.images
      : product.image
      ? [product.image]
      : [];

  return (
    <View style={styles.root} testID="product-detail-screen">
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={{ paddingBottom: 140 }}>
        <View style={[styles.imageBox, { paddingTop: insets.top + 8 }]}>
          {galleryImages.length > 0 ? (
            <>
              <ScrollView
                horizontal
                pagingEnabled
                showsHorizontalScrollIndicator={false}
                onMomentumScrollEnd={(e) => {
                  const idx = Math.round(e.nativeEvent.contentOffset.x / windowWidth);
                  setActiveImageIndex(idx);
                }}
                testID="product-image-gallery"
              >
                {galleryImages.map((img, idx) => (
                  <Image
                    key={`${img}-${idx}`}
                    source={{ uri: resolveImageUri(img) || "" }}
                    style={[styles.image, { width: windowWidth }]}
                  />
                ))}
              </ScrollView>
              {galleryImages.length > 1 ? (
                <View style={styles.dotsRow} pointerEvents="none" testID="gallery-dots">
                  {galleryImages.map((_, idx) => (
                    <View
                      key={idx}
                      style={[styles.dot, idx === activeImageIndex && styles.dotActive]}
                    />
                  ))}
                </View>
              ) : null}
            </>
          ) : (
            <View style={styles.imagePlaceholder}>
              <Package size={64} color={colors.textMuted} strokeWidth={1.2} />
            </View>
          )}
          <TouchableOpacity
            testID="detail-back-button"
            style={[styles.backBtn, { top: insets.top + 8 }]}
            onPress={() => router.back()}
          >
            <ArrowLeft size={20} color={colors.textMain} strokeWidth={1.8} />
          </TouchableOpacity>
        </View>

        <View style={styles.contentCard}>
          {category ? (
            <Text style={styles.category}>{displayName(language, category).toUpperCase()}</Text>
          ) : (
            <Text style={styles.category}>{t.uncategorized}</Text>
          )}
          <Text style={styles.name} testID="detail-product-name">
            {displayName(language, product)}
          </Text>
          <Text style={styles.price}>{formatPrice(product.price)}</Text>

          <View style={styles.divider} />

          {product.has_sizes ? (
            <View>
              <Text style={styles.sectionTitle}>{t.sizesAndStock}</Text>
              <View style={styles.bento}>
                {product.sizes.length === 0 ? (
                  <Text style={styles.muted}>{t.noSizeVariants}</Text>
                ) : (
                  sortSizeEntries(product.sizes).map((s, i) => (
                    <View key={`${s.size}-${i}`} style={styles.bentoCell} testID={`size-cell-${s.size}`}>
                      <Text style={styles.bentoSize}>{s.size}</Text>
                      <Text style={styles.bentoQty}>{s.quantity}</Text>
                      <Text style={styles.bentoLabel}>{t.inStock}</Text>
                    </View>
                  ))
                )}
              </View>
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>{t.totalQuantity}</Text>
                <Text style={styles.totalValue}>{product.total_quantity}</Text>
              </View>
            </View>
          ) : (
            <View style={styles.singleQtyRow}>
              <Text style={styles.sectionTitle}>{t.quantityInStock}</Text>
              <Text style={styles.bigQty}>{product.quantity}</Text>
            </View>
          )}
        </View>
      </ScrollView>

      <View style={[styles.actionBar, { paddingBottom: insets.bottom + 12 }]}>
        <TouchableOpacity
          testID="delete-product-button"
          style={styles.deleteBtn}
          onPress={handleDelete}
        >
          <Trash2 size={18} color={colors.destructive} strokeWidth={1.6} />
          <Text style={styles.deleteText}>{t.delete}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          testID="edit-product-button"
          style={styles.editBtn}
          onPress={() => router.push(`/product/edit/${product.id}`)}
        >
          <Pencil size={18} color="#fff" strokeWidth={1.8} />
          <Text style={styles.editText}>{t.editProduct}</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.background },
  imageBox: { width: "100%", aspectRatio: 0.8, backgroundColor: colors.surface },
  image: { width: "100%", height: "100%", resizeMode: "contain" },
  imagePlaceholder: {
    flex: 1,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
  },
  dotsRow: {
    position: "absolute",
    bottom: 16,
    left: 0,
    right: 0,
    flexDirection: "row",
    justifyContent: "center",
    gap: 6,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#FFFFFF80",
  },
  dotActive: {
    backgroundColor: "#FFFFFF",
    width: 18,
  },
  backBtn: {
    position: "absolute",
    left: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#FFFFFFCC",
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.border,
  },
  contentCard: {
    backgroundColor: colors.background,
    marginTop: -24,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    paddingHorizontal: spacing.screen,
    paddingTop: 24,
  },
  category: {
    fontSize: 11,
    color: colors.textMuted,
    letterSpacing: 2,
    fontWeight: "700",
    marginBottom: 8,
  },
  name: { fontSize: 28, fontWeight: "500", color: colors.textMain, letterSpacing: -0.5 },
  price: { fontSize: 22, color: colors.primary, fontWeight: "600", marginTop: 8 },
  divider: { height: 1, backgroundColor: colors.border, marginVertical: 24 },
  sectionTitle: { fontSize: 15, fontWeight: "600", color: colors.textMain, marginBottom: 14 },
  bento: { flexDirection: "row", flexWrap: "wrap", gap: spacing.bento },
  bentoCell: {
    flexBasis: "30%",
    flexGrow: 0,
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
    minWidth: 90,
  },
  bentoSize: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.textMuted,
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
  bentoQty: { fontSize: 28, color: colors.textMain, fontWeight: "500", marginTop: 6 },
  bentoLabel: { fontSize: 11, color: colors.textMuted, marginTop: 2 },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 20,
    paddingTop: 16,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  totalLabel: { fontSize: 14, color: colors.textMuted },
  totalValue: { fontSize: 22, fontWeight: "600", color: colors.textMain },
  singleQtyRow: {
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 20,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  bigQty: { fontSize: 32, fontWeight: "500", color: colors.primary },
  muted: { color: colors.textMuted, fontSize: 14 },
  actionBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: spacing.screen,
    paddingTop: 12,
    backgroundColor: colors.background,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    flexDirection: "row",
    gap: 12,
  },
  deleteBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 20,
    height: 52,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  deleteText: { color: colors.destructive, fontWeight: "600", fontSize: 14 },
  editBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 52,
    borderRadius: radii.pill,
    backgroundColor: colors.primary,
  },
  editText: { color: "#fff", fontWeight: "600", fontSize: 15 },
});
