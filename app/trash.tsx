import { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Image,
  FlatList,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { RotateCcw, Trash2, Archive } from "lucide-react-native";
import { colors, radii, spacing, formatPrice } from "@/src/theme";
import { ProductsAPI, type Product } from "@/src/api/client";
import { resolveImageUri } from "@/src/data/images";
import { confirmAction, notify } from "@/src/utils/dialog";
import { useLanguage } from "@/src/translations/LanguageContext";
import { displayName } from "@/src/translations/diplay";

export default function TrashScreen() {
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const { t, language } = useLanguage();

  const load = useCallback(async () => {
    try {
      const deleted = await ProductsAPI.listDeleted();
      setItems(deleted);
    } catch (e) {
      console.warn(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleRestore = async (product: Product) => {
    const name = displayName(language, product);
    const ok = await confirmAction({
      title: t.restoreProduct,
      message: t.restoreProductMessage.replace("{name}", name),
      confirmLabel: t.restore,
    });
    if (!ok) return;
    setBusyId(product.id);
    try {
      await ProductsAPI.restore(product.id);
      notify(t.productRestored);
      load();
    } catch (e) {
      notify(t.error, t.couldNotRestoreProduct);
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteForever = async (product: Product) => {
    const name = displayName(language, product);
    const ok = await confirmAction({
      title: t.deleteForeverTitle,
      message: t.deleteForeverMessage.replace("{name}", name),
      confirmLabel: t.deleteForever,
      destructive: true,
    });
    if (!ok) return;
    setBusyId(product.id);
    try {
      await ProductsAPI.permanentlyDelete(product.id);
      notify(t.productDeletedForever);
      load();
    } catch (e) {
      notify(t.error, t.couldNotPermanentlyDelete);
    } finally {
      setBusyId(null);
    }
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      {items.length === 0 ? (
        <View style={styles.center} testID="trash-empty">
          <View style={styles.emptyIcon}>
            <Archive size={36} color={colors.textMuted} strokeWidth={1.2} />
          </View>
          <Text style={styles.emptyTitle}>{t.noDeletedProducts}</Text>
        </View>
      ) : (
        <FlatList
          testID="trash-list"
          data={items}
          keyExtractor={(p) => p.id}
          contentContainerStyle={{
            paddingHorizontal: spacing.screen,
            paddingTop: 16,
            paddingBottom: insets.bottom + 24,
            gap: 10,
          }}
          ListHeaderComponent={
            <Text style={styles.retentionNote}>{t.trashRetentionNote}</Text>
          }
          renderItem={({ item }) => {
            const busy = busyId === item.id;
            const deletedDate = item.deleted_at
              ? new Date(item.deleted_at).toLocaleDateString()
              : "";
            return (
              <View style={styles.row} testID={`trash-row-${item.id}`}>
                <View style={styles.thumb}>
                  {item.image ? (
                    <Image
                      source={{ uri: resolveImageUri(item.image) || "" }}
                      style={styles.thumbImg}
                      resizeMode="cover"
                    />
                  ) : (
                    <Archive size={22} color={colors.textMuted} strokeWidth={1.3} />
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.name} numberOfLines={1}>
                    {displayName(language, item)}
                  </Text>
                  <Text style={styles.meta} numberOfLines={1}>
                    {formatPrice(item.price)} · {t.deletedOn.replace("{date}", deletedDate)}
                  </Text>
                </View>
                {busy ? (
                  <ActivityIndicator color={colors.primary} />
                ) : (
                  <View style={styles.actions}>
                    <TouchableOpacity
                      testID={`trash-restore-${item.id}`}
                      style={styles.restoreBtn}
                      onPress={() => handleRestore(item)}
                    >
                      <RotateCcw size={16} color="#fff" strokeWidth={2} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      testID={`trash-delete-forever-${item.id}`}
                      style={styles.deleteBtn}
                      onPress={() => handleDeleteForever(item)}
                    >
                      <Trash2 size={16} color={colors.destructive} strokeWidth={1.8} />
                    </TouchableOpacity>
                  </View>
                )}
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 },
  emptyIcon: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  emptyTitle: { fontSize: 15, fontWeight: "600", color: colors.textMain, textAlign: "center" },
  retentionNote: {
    fontSize: 12,
    color: colors.textMuted,
    marginBottom: 12,
    lineHeight: 17,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 10,
    gap: 12,
  },
  thumb: {
    width: 52,
    height: 52,
    borderRadius: radii.image,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  thumbImg: { width: "100%", height: "100%" },
  name: { fontSize: 14, fontWeight: "600", color: colors.textMain },
  meta: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  actions: { flexDirection: "row", gap: 8 },
  restoreBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  deleteBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
});
