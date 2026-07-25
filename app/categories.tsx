import { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Plus, Trash2, Tag } from "lucide-react-native";
import { colors, radii, spacing } from "@/src/theme";
import { CategoriesAPI, type Category } from "@/src/api/client";
import { confirmAction, notify } from "@/src/utils/dialog";
import { useLanguage } from "@/src/translations/LanguageContext";
import { displayName } from "@/src/translations/diplay";

export default function CategoriesScreen() {
  const insets = useSafeAreaInsets();
  const [categories, setCategories] = useState<Category[]>([]);
  const [nameEn, setNameEn] = useState("");
  const [nameHi, setNameHi] = useState("");
  const [loading, setLoading] = useState(true);
  const { t, language } = useLanguage();

  const load = useCallback(async () => {
    try {
      const cats = await CategoriesAPI.list();
      setCategories(cats);
    } catch (e) {
      console.warn(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleAdd = async () => {
    const en = nameEn.trim();
    const hi = nameHi.trim();

    if (!en) {
      notify(
        "Error",
        t.enterCategoryName
      );
      return;
    }
    try {
      await CategoriesAPI.create(en, hi);
      setNameEn("");
      setNameHi("");
      load();
    } catch (e) {
      notify("Error", t.couldNotCreateCategory);
    }
  };

  const handleDelete = async (cat: Category) => {
    const ok = await confirmAction({
      title: "Delete Category",
      message: `Remove "${cat.name_en}"? Products in this category will become uncategorized.`,
      confirmLabel: "Delete",
      destructive: true,
    });
    if (!ok) return;
    try {
      await CategoriesAPI.remove(cat.id);
      load();
    } catch (e) {
      notify("Error", "Could not delete category");
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.addRow}>
        <TextInput
          testID="new-category-input"
          style={styles.input}
          placeholder="Add a category (e.g. Shirts)"
          placeholderTextColor={colors.textMuted}
          value={nameEn}
          autoCapitalize="words"
          onChangeText={setNameEn}
        />
      </View>
      <View style={styles.addRow}>
        <TextInput
          testID="new-category-input2"
          style={styles.input}
          placeholder="श्रेणी का नाम जोड़ें"
          placeholderTextColor={colors.textMuted}
          value={nameHi}
          onChangeText={setNameHi}
        />
      </View>
      <View style={styles.addRow}>
        <TouchableOpacity
          testID="add-category-button"
          style={styles.addBtn}
          onPress={handleAdd}
        >
          <Text style={styles.smallPrimaryText}>Add</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : categories.length === 0 ? (
        <View style={styles.center} testID="categories-empty">
          <View style={styles.emptyIcon}>
            <Tag size={36} color={colors.textMuted} strokeWidth={1.2} />
          </View>
          <Text style={styles.emptyTitle}>No categories yet</Text>
          <Text style={styles.emptyHint}>
            Add a category above to organize your products
          </Text>
        </View>
      ) : (
        <FlatList
          testID="categories-list"
          data={categories}
          keyExtractor={(c) => c.id}
          contentContainerStyle={{
            paddingHorizontal: spacing.screen,
            paddingBottom: insets.bottom + 24,
            gap: 10,
          }}
          renderItem={({ item }) => (
            <View style={styles.catRow} testID={`category-row-${item.id}`}>
              <View style={styles.catIcon}>
                <Tag size={16} color={colors.primary} strokeWidth={1.6} />
              </View>
              <Text style={styles.catName}>
                {displayName(language, item)}
              </Text>
              <TouchableOpacity
                testID={`delete-category-${item.id}`}
                style={styles.delBtn}
                onPress={() => handleDelete(item)}
              >
                <Trash2 size={18} color={colors.destructive} strokeWidth={1.6} />
              </TouchableOpacity>
            </View>
          )}
        />
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  addRow: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: spacing.screen,
    paddingVertical: 10,
  },
  input: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radii.input,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    height: 56,
    fontSize: 15,
    color: colors.textMain,
  },
  addBtn: {
    paddingHorizontal: 16,
    height: 46,
    borderRadius: radii.pill,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center"
  },
  smallPrimaryText: { color: "#fff", fontWeight: "600", fontSize: 14 },
  catRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 12,
  },
  catIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
  },
  catName: { flex: 1, fontSize: 15, fontWeight: "500", color: colors.textMain },
  delBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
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
  emptyTitle: { fontSize: 17, fontWeight: "600", color: colors.textMain, marginBottom: 6 },
  emptyHint: { fontSize: 14, color: colors.textMuted, textAlign: "center" },
});
