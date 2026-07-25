import { useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Pressable,
  ScrollView,
  ActivityIndicator,
} from "react-native";
import { Minus, Plus, X } from "lucide-react-native";
import { colors, radii, spacing } from "@/src/theme";
import type { Product, SizeEntry } from "@/src/api/client";
import { useLanguage } from "@/src/translations/LanguageContext";
import { displayName } from "@/src/translations/diplay";
import { sortSizeEntries } from "@/src/utils/sortSizes";

type Props = {
  visible: boolean;
  product: Product | null;
  onClose: () => void;
  onSave: (updates: { quantity?: number; sizes?: SizeEntry[] }) => Promise<void> | void;
};

function Stepper({
  value,
  onChange,
  testID,
}: {
  value: number;
  onChange: (next: number) => void;
  testID?: string;
}) {
  return (
    <View style={styles.stepper}>
      <TouchableOpacity
        testID={testID ? `${testID}-minus` : undefined}
        style={styles.stepperBtn}
        onPress={() => onChange(Math.max(0, value - 1))}
        hitSlop={8}
      >
        <Minus size={16} color={colors.textMain} strokeWidth={2} />
      </TouchableOpacity>
      <Text style={styles.stepperValue} testID={testID ? `${testID}-value` : undefined}>
        {value}
      </Text>
      <TouchableOpacity
        testID={testID ? `${testID}-plus` : undefined}
        style={styles.stepperBtn}
        onPress={() => onChange(value + 1)}
        hitSlop={8}
      >
        <Plus size={16} color={colors.textMain} strokeWidth={2} />
      </TouchableOpacity>
    </View>
  );
}

// Long-press a product card on the home screen to open this — lets you bump
// stock up/down (or per-size counts) without leaving the list to open the
// full edit screen.
export function QuickQuantitySheet({ visible, product, onClose, onSave }: Props) {
  const { t, language } = useLanguage();
  const [quantity, setQuantity] = useState(0);
  const [sizes, setSizes] = useState<SizeEntry[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (product && visible) {
      setQuantity(product.quantity || 0);
      setSizes(sortSizeEntries(product.sizes || []));
    }
  }, [product?.id, visible]);

  if (!product) return null;

  const total = product.has_sizes
    ? sizes.reduce((s, x) => s + (x.quantity || 0), 0)
    : quantity;

  const handleSave = async () => {
    setSaving(true);
    try {
      if (product.has_sizes) {
        await onSave({ sizes });
      } else {
        await onSave({ quantity });
      }
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={StyleSheet.absoluteFill}>
        <Pressable style={styles.overlay} onPress={saving ? undefined : onClose} />
        <View style={styles.sheet} testID="quick-qty-sheet">
          <View style={styles.header}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title} numberOfLines={1}>
                {displayName(language, product)}
              </Text>
              <Text style={styles.subtitle}>{t.quantity}</Text>
            </View>
            <TouchableOpacity
              testID="quick-qty-close"
              onPress={onClose}
              style={styles.closeBtn}
              disabled={saving}
            >
              <X size={18} color={colors.textMain} strokeWidth={1.8} />
            </TouchableOpacity>
          </View>

          {product.has_sizes ? (
            <ScrollView style={{ maxHeight: 320 }} contentContainerStyle={{ gap: 10 }}>
              {sizes.length === 0 ? (
                <Text style={styles.empty}>{t.noSizeVariants}</Text>
              ) : (
                sizes.map((s, idx) => (
                  <View key={`${s.size}-${idx}`} style={styles.sizeRow}>
                    <Text style={styles.sizeLabel}>{s.size}</Text>
                    <Stepper
                      testID={`quick-qty-size-${idx}`}
                      value={s.quantity}
                      onChange={(next) =>
                        setSizes((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, quantity: next } : row))
                        )
                      }
                    />
                  </View>
                ))
              )}
              <View style={styles.totalRow}>
                <Text style={styles.totalLabel}>{t.totalQuantity}</Text>
                <Text style={styles.totalValue}>{total}</Text>
              </View>
            </ScrollView>
          ) : (
            <View style={styles.singleQtyRow}>
              <Text style={styles.sizeLabel}>{t.quantityInStock}</Text>
              <Stepper testID="quick-qty-single" value={quantity} onChange={setQuantity} />
            </View>
          )}

          <View style={styles.actions}>
            <TouchableOpacity
              testID="quick-qty-cancel"
              style={styles.cancelBtn}
              onPress={onClose}
              disabled={saving}
            >
              <Text style={styles.cancelText}>{t.cancel}</Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="quick-qty-save"
              style={styles.saveBtn}
              onPress={handleSave}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.saveText}>{t.saveChanges}</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: "#00000059" },
  sheet: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    padding: spacing.screen,
    paddingBottom: 32,
    gap: 16,
  },
  header: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  title: { fontSize: 17, fontWeight: "600", color: colors.textMain },
  subtitle: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  empty: { fontSize: 13, color: colors.textMuted },
  sizeRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: colors.background,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  singleQtyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: colors.background,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sizeLabel: { fontSize: 14, fontWeight: "600", color: colors.textMain },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    marginTop: 4,
  },
  totalLabel: { fontSize: 13, color: colors.textMuted, fontWeight: "600" },
  totalValue: { fontSize: 15, color: colors.textMain, fontWeight: "700" },
  stepper: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: colors.surface,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  stepperBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
  },
  stepperValue: {
    minWidth: 28,
    textAlign: "center",
    fontSize: 15,
    fontWeight: "700",
    color: colors.textMain,
  },
  actions: { flexDirection: "row", gap: 10 },
  cancelBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cancelText: { fontSize: 15, fontWeight: "600", color: colors.textMain },
  saveBtn: {
    flex: 1,
    paddingVertical: 14,
    borderRadius: radii.pill,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.primary,
  },
  saveText: { fontSize: 15, fontWeight: "600", color: "#fff" },
});
