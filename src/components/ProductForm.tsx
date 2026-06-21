import { useCallback, useEffect, useMemo, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Image,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
  Switch,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as ImagePicker from "expo-image-picker";
import {
  Camera,
  Plus,
  X,
  ImagePlus,
  Trash2,
} from "lucide-react-native";
import { colors, radii, spacing } from "@/src/theme";
import {
  CategoriesAPI,
  ProductsAPI,
  type Category,
  type Product,
  type SizeEntry,
} from "@/src/api/client";
import { saveImage, resolveImageUri } from "@/src/data/images";
import { CategoryDropdown } from "@/src/components/CategoryDropdown";

const QUICK_SIZES = ["XS", "S", "M", "L", "XL", "XXL", "28", "30", "32", "34", "36"];
//const IMAGE_ASPECT: [number, number] = [3, 4]; // width:height = 3:4 (height:width = 4:3)

type Props = {
  productId?: string;
  onSaved: (p: Product) => void;
  onCancel: () => void;
};

export function ProductForm({ productId, onSaved, onCancel }: Props) {
  const insets = useSafeAreaInsets();
  const isEdit = !!productId;

  const [name, setName] = useState("");
  const [price, setPrice] = useState("");
  const [quantity, setQuantity] = useState("");
  const [hasSizes, setHasSizes] = useState(false);
  const [sizes, setSizes] = useState<SizeEntry[]>([]);
  const [newSizeLabel, setNewSizeLabel] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [imageStored, setImageStored] = useState<string | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [newCatName, setNewCatName] = useState("");
  const [showCatInput, setShowCatInput] = useState(false);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);

  const loadCats = useCallback(async () => {
    try {
      const cats = await CategoriesAPI.list();
      setCategories(cats);
    } catch (e) {
      console.warn(e);
    }
  }, []);

  useEffect(() => {
    loadCats();
  }, [loadCats]);

  useEffect(() => {
    if (!productId) return;
    (async () => {
      try {
        const p = await ProductsAPI.get(productId);
        setName(p.name);
        setPrice(String(p.price || ""));
        setQuantity(String(p.quantity || ""));
        setHasSizes(p.has_sizes);
        setSizes(p.sizes || []);
        setCategoryId(p.category_id);
        setImageStored(p.image);
      } catch (e) {
        Alert.alert("Error", "Could not load product");
      } finally {
        setLoading(false);
      }
    })();
  }, [productId]);

  const pickImage = async (fromCamera: boolean) => {
    const perm = fromCamera
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        "Permission required",
        `${fromCamera ? "Camera" : "Photo library"} access is needed to add an image.`
      );
      return;
    }
    const result = fromCamera
      ? await ImagePicker.launchCameraAsync({
          base64: Platform.OS === "web",
          quality: 0.6,
          allowsEditing: true,
          //aspect: IMAGE_ASPECT,
        })
      : await ImagePicker.launchImageLibraryAsync({
          base64: Platform.OS === "web",
          quality: 0.6,
          allowsEditing: true,
          //aspect: IMAGE_ASPECT,
          mediaTypes: ["images"],
        });
    if (!result.canceled && result.assets?.[0]) {
      const asset = result.assets[0];
      const stored = await saveImage({
        uri: asset.uri,
        base64: asset.base64 || undefined,
        mimeHint: asset.mimeType || undefined,
      });
      setImageStored(stored);
    }
  };

  const addSize = (label: string) => {
    const v = label.trim();
    if (!v) return;
    if (sizes.find((s) => s.size.toLowerCase() === v.toLowerCase())) {
      Alert.alert("Duplicate size", `Size "${v}" is already added.`);
      return;
    }
    setSizes([...sizes, { size: v, quantity: 0 }]);
    setNewSizeLabel("");
  };

  const updateSizeQty = (idx: number, qty: string) => {
    const n = parseInt(qty || "0", 10) || 0;
    setSizes(sizes.map((s, i) => (i === idx ? { ...s, quantity: n } : s)));
  };

  const removeSize = (idx: number) => {
    setSizes(sizes.filter((_, i) => i !== idx));
  };

  const handleCreateCategory = async () => {
    const v = newCatName.trim();
    if (!v) return;
    try {
      const cat = await CategoriesAPI.create(v);
      setCategories([...categories.filter((c) => c.id !== cat.id), cat]);
      setCategoryId(cat.id);
      setNewCatName("");
      setShowCatInput(false);
    } catch (e) {
      Alert.alert("Error", "Could not create category");
    }
  };

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert("Missing name", "Please enter a product name");
      return;
    }
    const priceNum = parseFloat(price || "0") || 0;
    const qtyNum = parseInt(quantity || "0", 10) || 0;
    const payload = {
      name: name.trim(),
      price: priceNum,
      category_id: categoryId,
      image: imageStored,
      has_sizes: hasSizes,
      sizes: hasSizes ? sizes : [],
      quantity: hasSizes ? 0 : qtyNum,
    };
    setSaving(true);
    try {
      const result = isEdit
        ? await ProductsAPI.update(productId!, payload)
        : await ProductsAPI.create(payload);
      onSaved(result);
    } catch (e) {
      Alert.alert("Error", "Could not save product");
    } finally {
      setSaving(false);
    }
  };

  const unusedQuickSizes = useMemo(
    () =>
      QUICK_SIZES.filter(
        (q) => !sizes.find((s) => s.size.toLowerCase() === q.toLowerCase())
      ),
    [sizes]
  );

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        contentContainerStyle={{
          padding: spacing.screen,
          paddingBottom: insets.bottom + 120,
        }}
        keyboardShouldPersistTaps="handled"
      >
        {/* Image picker — portrait 3:4 with icon-only buttons */}
        <View style={styles.imageSection}>
          <View style={styles.imagePreview} testID="image-preview">
            {imageStored ? (
              <>
                <Image
                  source={{ uri: resolveImageUri(imageStored) || "" }}
                  style={styles.imagePreviewImg}
                />
                <TouchableOpacity
                  testID="remove-image"
                  style={styles.removeImageBadge}
                  onPress={() => setImageStored(null)}
                  hitSlop={8}
                >
                  <X size={14} color="#fff" strokeWidth={2.2} />
                </TouchableOpacity>
              </>
            ) : (
              <View style={styles.imageEmpty}>
                <ImagePlus size={36} color={colors.textMuted} strokeWidth={1.3} />
                <Text style={styles.imageHint}>Add product image</Text>
              </View>
            )}
          </View>
          <View style={styles.imageActions}>
            <TouchableOpacity
              testID="pick-image-gallery"
              style={styles.iconImageBtn}
              onPress={() => pickImage(false)}
              accessibilityLabel="Choose from library"
            >
              <ImagePlus size={20} color={colors.textMain} strokeWidth={1.6} />
            </TouchableOpacity>
            <TouchableOpacity
              testID="pick-image-camera"
              style={styles.iconImageBtn}
              onPress={() => pickImage(true)}
              accessibilityLabel="Take photo"
            >
              <Camera size={20} color={colors.textMain} strokeWidth={1.6} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Name */}
        <Text style={styles.label}>Product Name</Text>
        <TextInput
          testID="name-input"
          style={styles.input}
          placeholder="e.g. Linen Shirt"
          placeholderTextColor={colors.textMuted}
          value={name}
          onChangeText={setName}
        />

        {/* Price */}
        <Text style={styles.label}>Price (₹)</Text>
        <TextInput
          testID="price-input"
          style={styles.input}
          placeholder="0"
          placeholderTextColor={colors.textMuted}
          value={price}
          onChangeText={setPrice}
          keyboardType="decimal-pad"
        />

        {/* Category — dropdown */}
        <Text style={styles.label}>Category</Text>
        <CategoryDropdown
          categories={categories}
          value={categoryId}
          onChange={setCategoryId}
          onCreateNew={() => setShowCatInput(true)}
        />

        {showCatInput ? (
          <View style={[styles.row, { marginTop: -8, marginBottom: 16 }]}>
            <TextInput
              testID="new-category-input"
              style={[styles.input, { flex: 1, marginBottom: 0 }]}
              placeholder="New category name"
              placeholderTextColor={colors.textMuted}
              value={newCatName}
              onChangeText={setNewCatName}
              onSubmitEditing={handleCreateCategory}
              autoFocus
            />
            <TouchableOpacity
              testID="save-new-category"
              style={styles.smallPrimary}
              onPress={handleCreateCategory}
            >
              <Text style={styles.smallPrimaryText}>Add</Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="cancel-new-category"
              style={styles.cancelInlineBtn}
              onPress={() => {
                setShowCatInput(false);
                setNewCatName("");
              }}
            >
              <X size={18} color={colors.textMuted} strokeWidth={1.6} />
            </TouchableOpacity>
          </View>
        ) : null}

        {/* Sizes toggle */}
        <View style={styles.toggleRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.label}>Multiple sizes</Text>
            <Text style={styles.helper}>
              Track quantity per size (e.g. S/M/L or 32/34)
            </Text>
          </View>
          <Switch
            testID="has-sizes-toggle"
            value={hasSizes}
            onValueChange={setHasSizes}
            trackColor={{ false: colors.border, true: colors.primary }}
            thumbColor="#fff"
          />
        </View>

        {hasSizes ? (
          <View>
            <View style={styles.row}>
              <TextInput
                testID="size-input"
                style={[styles.input, { flex: 1, marginBottom: 0 }]}
                placeholder="Add size (XS, M, 32...)"
                placeholderTextColor={colors.textMuted}
                value={newSizeLabel}
                onChangeText={setNewSizeLabel}
                onSubmitEditing={() => addSize(newSizeLabel)}
                autoCapitalize="characters"
              />
              <TouchableOpacity
                testID="add-size-button"
                style={styles.smallPrimary}
                onPress={() => addSize(newSizeLabel)}
              >
                <Plus size={16} color="#fff" strokeWidth={2} />
              </TouchableOpacity>
            </View>
            {unusedQuickSizes.length > 0 ? (
              <View style={[styles.chipsWrap, { marginTop: 12 }]}>
                {unusedQuickSizes.map((q) => (
                  <TouchableOpacity
                    key={q}
                    testID={`quick-size-${q}`}
                    style={styles.quickSize}
                    onPress={() => addSize(q)}
                  >
                    <Text style={styles.quickSizeText}>{q}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}

            <View style={{ marginTop: 16, gap: 10 }}>
              {sizes.map((s, idx) => (
                <View
                  key={`${s.size}-${idx}`}
                  style={styles.sizeRow}
                  testID={`size-row-${s.size}`}
                >
                  <View style={styles.sizeLabel}>
                    <Text style={styles.sizeLabelText}>{s.size}</Text>
                  </View>
                  <TextInput
                    testID={`size-qty-${s.size}`}
                    style={[styles.input, { flex: 1, marginBottom: 0 }]}
                    placeholder="0"
                    placeholderTextColor={colors.textMuted}
                    value={String(s.quantity)}
                    onChangeText={(t) => updateSizeQty(idx, t)}
                    keyboardType="number-pad"
                  />
                  <TouchableOpacity
                    testID={`remove-size-${s.size}`}
                    style={styles.removeSizeBtn}
                    onPress={() => removeSize(idx)}
                  >
                    <Trash2 size={16} color={colors.destructive} strokeWidth={1.6} />
                  </TouchableOpacity>
                </View>
              ))}
            </View>
          </View>
        ) : (
          <View>
            <Text style={styles.label}>Quantity</Text>
            <TextInput
              testID="quantity-input"
              style={styles.input}
              placeholder="0"
              placeholderTextColor={colors.textMuted}
              value={quantity}
              onChangeText={setQuantity}
              keyboardType="number-pad"
            />
          </View>
        )}
      </ScrollView>

      <View style={[styles.actionBar, { paddingBottom: insets.bottom + 12 }]}>
        <TouchableOpacity
          testID="cancel-form-button"
          style={styles.cancelBtn}
          onPress={onCancel}
        >
          <Text style={styles.cancelText}>Cancel</Text>
        </TouchableOpacity>
        <TouchableOpacity
          testID="save-product-button"
          style={[styles.saveBtn, saving && { opacity: 0.6 }]}
          onPress={handleSave}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={styles.saveText}>{isEdit ? "Save Changes" : "Add Product"}</Text>
          )}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.background },
  imageSection: { alignItems: "center", marginBottom: 24, gap: 12 },
  imagePreview: {
    width: 180,
    height: 240, // 3:4 width:height (= 4:3 height:width)
    borderRadius: radii.image,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    position: "relative",
  },
  imagePreviewImg: { width: "100%", height: "100%" },
  imageEmpty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8 },
  imageHint: { fontSize: 12, color: colors.textMuted },
  removeImageBadge: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: "#00000099",
    alignItems: "center",
    justifyContent: "center",
  },
  imageActions: { flexDirection: "row", gap: 12 },
  iconImageBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.textMain,
    marginBottom: 8,
    marginTop: 4,
  },
  helper: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  input: {
    backgroundColor: colors.surface,
    borderRadius: radii.input,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.textMain,
    marginBottom: 16,
  },
  row: { flexDirection: "row", gap: 8, alignItems: "center", marginBottom: 8 },
  chipsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 16,
    marginTop: 4,
  },
  smallPrimary: {
    paddingHorizontal: 16,
    height: 46,
    borderRadius: radii.pill,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  smallPrimaryText: { color: "#fff", fontWeight: "600", fontSize: 14 },
  cancelInlineBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  toggleRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    marginVertical: 12,
    gap: 12,
  },
  quickSize: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: "dashed",
  },
  quickSizeText: { fontSize: 12, color: colors.textMuted, fontWeight: "600" },
  sizeRow: { flexDirection: "row", gap: 10, alignItems: "center" },
  sizeLabel: {
    minWidth: 60,
    height: 46,
    borderRadius: radii.input,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 10,
  },
  sizeLabelText: { color: "#fff", fontWeight: "600", fontSize: 14 },
  removeSizeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  actionBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: spacing.screen,
    paddingTop: 12,
    backgroundColor: colors.background,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    flexDirection: "row",
    gap: 12,
  },
  cancelBtn: {
    paddingHorizontal: 24,
    height: 52,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelText: { color: colors.textMain, fontWeight: "600", fontSize: 14 },
  saveBtn: {
    flex: 1,
    height: 52,
    borderRadius: radii.pill,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  saveText: { color: "#fff", fontWeight: "600", fontSize: 15 },
});
