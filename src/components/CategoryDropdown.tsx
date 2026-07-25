import { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Pressable,
  ScrollView,
  Platform,
  Animated,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChevronDown, Check, Plus } from "lucide-react-native";
import { colors, radii } from "@/src/theme";
import type { Category } from "@/src/api/client";
import { useLanguage } from "../translations/LanguageContext";
import { displayName } from "../translations/diplay";

type Props = {
  categories: Category[];
  value: string | null;
  onChange: (id: string | null) => void;
  onCreateNew: () => void;
};

export function CategoryDropdown({ categories, value, onChange, onCreateNew }: Props) {
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  const slide = useRef(new Animated.Value(300)).current;

  const selected = categories.find((c) => c.id === value);
  const { t, language } = useLanguage();

  useEffect(() => {
    Animated.timing(slide, {
      toValue: open ? 0 : 300,
      duration: 220,
      useNativeDriver: Platform.OS !== "web",
    }).start();
  }, [open, slide]);

  return (
    <View>
      <TouchableOpacity
        testID="category-dropdown-trigger"
        style={styles.trigger}
        onPress={() => setOpen(true)}
        activeOpacity={0.85}
      >
        <Text
          style={[styles.triggerText, !selected && styles.triggerPlaceholder]}
          numberOfLines={1}
        >
          {selected ? displayName(language, selected) : t.selectCategory}
        </Text>
        <ChevronDown size={18} color={colors.textMuted} strokeWidth={1.6} />
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="none" onRequestClose={() => setOpen(false)}>
        <Pressable style={styles.overlay} onPress={() => setOpen(false)} />
        <Animated.View
          style={[
            styles.sheet,
            {
              paddingBottom: insets.bottom + 16,
              transform: [{ translateY: slide }],
            },
          ]}
        >
          <View style={styles.handle} />
          <Text style={styles.sheetTitle}>{t.chooseCategory}</Text>

          <ScrollView style={{ maxHeight: 420 }}>
            <TouchableOpacity
              testID="dropdown-option-none"
              style={styles.option}
              onPress={() => {
                onChange(null);
                setOpen(false);
              }}
            >
              <Text style={[styles.optionText, !value && styles.optionTextActive]}>
                {t.noneUncategorized}
              </Text>
              {!value ? <Check size={18} color={colors.primary} strokeWidth={2} /> : null}
            </TouchableOpacity>

            {categories.map((c) => (
              <TouchableOpacity
                key={c.id}
                testID={`dropdown-option-${c.id}`}
                style={styles.option}
                onPress={() => {
                  onChange(c.id);
                  setOpen(false);
                }}
              >
                <Text
                  style={[
                    styles.optionText,
                    value === c.id && styles.optionTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {displayName(language, c)}
                </Text>
                {value === c.id ? (
                  <Check size={18} color={colors.primary} strokeWidth={2} />
                ) : null}
              </TouchableOpacity>
            ))}
          </ScrollView>

          <TouchableOpacity
            testID="dropdown-create-new"
            style={styles.createBtn}
            onPress={() => {
              setOpen(false);
              setTimeout(onCreateNew, 200);
            }}
          >
            <Plus size={18} color={colors.primary} strokeWidth={2} />
            <Text style={styles.createText}>{t.newCategoryName}</Text>
          </TouchableOpacity>
        </Animated.View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  trigger: {
    backgroundColor: colors.surface,
    borderRadius: radii.input,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 16,
  },
  triggerText: { flex: 1, fontSize: 15, color: colors.textMain },
  triggerPlaceholder: { color: colors.textMuted },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: "#00000059" },
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  handle: {
    alignSelf: "center",
    width: 44,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    marginBottom: 14,
  },
  sheetTitle: {
    fontSize: 17,
    fontWeight: "600",
    color: colors.textMain,
    marginBottom: 12,
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 14,
    paddingHorizontal: 14,
    backgroundColor: colors.surface,
    borderRadius: radii.input,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: 8,
  },
  optionText: { fontSize: 15, color: colors.textMain, flex: 1, marginRight: 8 },
  optionTextActive: { color: colors.primary, fontWeight: "600" },
  createBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 14,
    marginTop: 6,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.primary,
    borderStyle: "dashed",
  },
  createText: { fontSize: 14, fontWeight: "600", color: colors.primary },
});
