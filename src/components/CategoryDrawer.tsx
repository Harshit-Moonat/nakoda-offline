import { useEffect, useRef } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Animated,
  Modal,
  Pressable,
  ScrollView,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { X, Tag, LayoutGrid, Settings2, Database, Archive } from "lucide-react-native";
import { colors, radii, spacing } from "@/src/theme";
import type { Category } from "@/src/api/client";
import { useLanguage } from "../translations/LanguageContext";
import { displayName } from "../translations/diplay";

type Props = {
  visible: boolean;
  onClose: () => void;
  categories: Category[];
  selectedCategory: string | null;
  onSelect: (id: string | null) => void;
  onManage: () => void;
  onOpenBackups: () => void;
  onOpenTrash: () => void;
};

const PANEL_WIDTH = 300;

export function CategoryDrawer({
  visible,
  onClose,
  categories,
  selectedCategory,
  onSelect,
  onManage,
  onOpenBackups,
  onOpenTrash,
}: Props) {
  const insets = useSafeAreaInsets();
  const translateX = useRef(new Animated.Value(-PANEL_WIDTH)).current;
  const overlay = useRef(new Animated.Value(0)).current;
  const {t, language} = useLanguage();


  useEffect(() => {
    Animated.parallel([
      Animated.timing(translateX, {
        toValue: visible ? 0 : -PANEL_WIDTH,
        duration: 240,
        useNativeDriver: Platform.OS !== "web",
      }),
      Animated.timing(overlay, {
        toValue: visible ? 0.35 : 0,
        duration: 240,
        useNativeDriver: Platform.OS !== "web",
      }),
    ]).start();
  }, [visible, translateX, overlay]);

  const handlePick = (id: string | null) => {
    onSelect(id);
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose}>
      <View style={StyleSheet.absoluteFill}>
        <Animated.View
          style={[
            StyleSheet.absoluteFill,
            { backgroundColor: "#000", opacity: overlay },
          ]}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        </Animated.View>

        <Animated.View
          style={[
            styles.panel,
            {
              transform: [{ translateX }],
              paddingTop: insets.top + 16,
              paddingBottom: insets.bottom + 16,
            },
          ]}
          testID="category-drawer"
        >
          <View style={styles.header}>
            <Text style={styles.title}>{t.categories}</Text>
            <TouchableOpacity
              testID="drawer-close"
              onPress={onClose}
              style={styles.closeBtn}
            >
              <X size={20} color={colors.textMain} strokeWidth={1.6} />
            </TouchableOpacity>
          </View>

          <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
            <TouchableOpacity
              testID="drawer-all-products"
              style={[styles.item, !selectedCategory && styles.itemActive]}
              onPress={() => handlePick(null)}
            >
              <LayoutGrid
                size={18}
                color={!selectedCategory ? "#fff" : colors.textMain}
                strokeWidth={1.6}
              />
              <Text
                style={[
                  styles.itemText,
                  !selectedCategory && styles.itemTextActive,
                ]}
              >
                {t.allProducts}
              </Text>
            </TouchableOpacity>

            <Text style={styles.section}>{t.yourCategories}</Text>

            {categories.length === 0 ? (
              <Text style={styles.empty}>{t.noCategoriesYet}</Text>
            ) : (
              categories.map((c) => {
                const active = selectedCategory === c.id;
                return (
                  <TouchableOpacity
                    key={c.id}
                    testID={`drawer-category-${c.id}`}
                    style={[styles.item, active && styles.itemActive]}
                    onPress={() => handlePick(c.id)}
                  >
                    <Tag
                      size={18}
                      color={active ? "#fff" : colors.textMain}
                      strokeWidth={1.6}
                    />
                    <Text
                      style={[styles.itemText, active && styles.itemTextActive]}
                      numberOfLines={1}
                    >
                      {displayName(language,c)}
                    </Text>
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>

          <View style={styles.footerActions}>
            <TouchableOpacity
              testID="drawer-manage-categories"
              style={styles.footerBtn}
              onPress={() => {
                onClose();
                onManage();
              }}
            >
              <Settings2 size={18} color={colors.textMain} strokeWidth={1.6} />
              <Text style={styles.footerText}>{t.manageCategories}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="drawer-open-backups"
              style={styles.footerBtn}
              onPress={() => {
                onClose();
                onOpenBackups();
              }}
            >
              <Database size={18} color={colors.textMain} strokeWidth={1.6} />
              <Text style={styles.footerText}>{t.backups}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="drawer-open-trash"
              style={styles.footerBtn}
              onPress={() => {
                onClose();
                onOpenTrash();
              }}
            >
              <Archive size={18} color={colors.textMain} strokeWidth={1.6} />
              <Text style={styles.footerText}>{t.recentlyDeleted}</Text>
            </TouchableOpacity>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  panel: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: PANEL_WIDTH,
    backgroundColor: colors.background,
    paddingHorizontal: spacing.screen,
    borderRightWidth: 1,
    borderRightColor: colors.border,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  title: { fontSize: 22, fontWeight: "500", color: colors.textMain, letterSpacing: -0.4 },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radii.card,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 6,
  },
  itemActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  itemText: { fontSize: 15, fontWeight: "500", color: colors.textMain, flex: 1 },
  itemTextActive: { color: "#fff" },
  section: {
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 1.6,
    color: colors.textMuted,
    marginTop: 16,
    marginBottom: 10,
    marginLeft: 4,
  },
  empty: { fontSize: 13, color: colors.textMuted, paddingHorizontal: 4 },
  footerActions: { gap: 5, paddingTop: 5 },
  footerBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    padding: 8,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  footerText: { fontSize: 14, fontWeight: "600", color: colors.textMain },
});
