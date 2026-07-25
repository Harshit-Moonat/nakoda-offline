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
import { sortSizeEntries } from "@/src/utils/sortSizes";
import { useLanguage } from "../translations/LanguageContext";

const QUICK_SIZES = ["S", "M", "L", "28", "32", "36", "40"];

type Props = {
  productId?: string;
  onSaved: (p: Product) => void;
  onCancel: () => void;
};

export function ProductForm({ productId, onSaved, onCancel }: Props) {
  const insets = useSafeAreaInsets();
  const isEdit = !!productId;

  const [nameEn, setNameEn] = useState("");
  const [nameHi, setNameHi] = useState("");
  const [price, setPrice] = useState("");
  const [quantity, setQuantity] = useState("");
  const [hasSizes, setHasSizes] = useState(false);
  const [sizes, setSizes] = useState<SizeEntry[]>([]);
  const [newSizeLabel, setNewSizeLabel] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [images, setImages] = useState<string[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [newCatName, setNewCatName] = useState("");
  const [showCatInput, setShowCatInput] = useState(false);
  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);
  const { t } = useLanguage();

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
        setNameEn(p.name_en??"");
        setNameHi(p.name_hi??"");
        setPrice(String(p.price || ""));
        setQuantity(String(p.quantity || ""));
        setHasSizes(p.has_sizes);
        setSizes(sortSizeEntries(p.sizes || []));
        setCategoryId(p.category_id);
        setImages(p.images && p.images.length ? p.images : p.image ? [p.image] : []);
      } catch (e) {
        Alert.alert(t.error, t.couldNotLoadProduct);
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
        t.permissionRequired,
        fromCamera ? t.cameraAccess : t.photoLibraryAccess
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
      if (stored) setImages((prev) => [...prev, stored]);
    }
  };

  // Moves an existing gallery photo to the front, making it the cover/thumbnail.
  const setAsCover = (idx: number) => {
    setImages((prev) => {
      if (idx <= 0 || idx >= prev.length) return prev;
      const next = [...prev];
      const [chosen] = next.splice(idx, 1);
      next.unshift(chosen);
      return next;
    });
  };

  const removeImageAt = (idx: number) => {
    setImages((prev) => prev.filter((_, i) => i !== idx));
  };

  const addSize = (label: string) => {
    const v = label.trim();
    if (!v) return;
    if (sizes.find((s) => s.size.toLowerCase() === v.toLowerCase())) {
      Alert.alert(
        t.duplicateSize,
        t.sizeAlreadyExists.replace("{size}", v)
      );
      return;
    }
    setSizes(sortSizeEntries([...sizes, { size: v, quantity: 0 }]));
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
      const cat = await CategoriesAPI.create(v,"");
      setCategories([...categories.filter((c) => c.id !== cat.id), cat]);
      setCategoryId(cat.id);
      setNewCatName("");
      setShowCatInput(false);
    } catch (e) {
      Alert.alert(t.error, t.couldNotCreateCategory);
    }
  };

  const handleSave = async () => {
    if (!nameEn.trim()) {
      Alert.alert(t.missingName, t.enterProductName);
      return;
    }
    const priceNum = parseFloat(price || "0") || 0;
    const qtyNum = parseInt(quantity || "0", 10) || 0;
    const payload = {
      name_en: nameEn.trim(),
      name_hi: (nameHi ?? "").trim(),
      price: priceNum,
      category_id: categoryId,
      image: images[0] ?? null,
      images,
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
      Alert.alert(t.error, t.couldNotSaveProduct);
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
        {/* Image gallery — horizontal thumbnails, first = cover, plus add tiles */}
        <View style={styles.imageSection}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.galleryRow}
          >
            {images.length === 0 ? (
              <View style={styles.imageEmpty} testID="image-preview">
                <ImagePlus size={36} color={colors.textMuted} strokeWidth={1.3} />
                <Text style={styles.imageHint}>{t.addProductImage}</Text>
              </View>
            ) : (
              images.map((img, idx) => (
                <View
                  key={`${img}-${idx}`}
                  style={styles.galleryThumb}
                  testID={`image-thumb-${idx}`}
                >
                  <TouchableOpacity
                    style={{ flex: 1 }}
                    activeOpacity={0.85}
                    disabled={idx === 0}
                    onPress={() => setAsCover(idx)}
                  >
                    <Image
                      source={{ uri: resolveImageUri(img) || "" }}
                      style={styles.galleryThumbImg}
                    />
                  </TouchableOpacity>
                  {idx === 0 ? (
                    <View style={styles.coverBadge} pointerEvents="none">
                      <Text style={styles.coverBadgeText}>{t.cover}</Text>
                    </View>
                  ) : null}
                  <TouchableOpacity
                    testID={`remove-image-${idx}`}
                    style={styles.removeImageBadge}
                    onPress={() => removeImageAt(idx)}
                    hitSlop={8}
                  >
                    <X size={12} color="#fff" strokeWidth={2.4} />
                  </TouchableOpacity>
                </View>
              ))
            )}
            <View style={styles.addTileGroup}>
              <TouchableOpacity
                testID="pick-image-gallery"
                style={styles.addTile}
                onPress={() => pickImage(false)}
                accessibilityLabel={t.chooseFromLibrary}
              >
                <ImagePlus size={20} color={colors.textMain} strokeWidth={1.6} />
              </TouchableOpacity>
              <TouchableOpacity
                testID="pick-image-camera"
                style={styles.addTile}
                onPress={() => pickImage(true)}
                accessibilityLabel={t.takePhoto}
              >
                <Camera size={20} color={colors.textMain} strokeWidth={1.6} />
              </TouchableOpacity>
            </View>
          </ScrollView>
          {images.length > 1 ? (
            <Text style={styles.imageHint}>{t.tapToSetCover}</Text>
          ) : null}
        </View>

        {/* Name Eng */}
        <Text style={styles.label}>Product Name</Text>
        <TextInput
          testID="name-input"
          style={styles.input}
          placeholder="e.g. Linen Shirt"
          placeholderTextColor={colors.textMuted}
          value={nameEn}
          onChangeText={setNameEn}
        />
        {/* Name Hindi */}
        <Text style={styles.label}>उत्पाद का नाम</Text>
        <TextInput
          testID="name-input"
          style={styles.input}
          placeholder="e.g. Linen Shirt"
          placeholderTextColor={colors.textMuted}
          value={nameHi}
          onChangeText={setNameHi}
        />

        {/* Price */}
        <Text style={styles.label}>{t.price}</Text>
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
        <Text style={styles.label}>{t.category}</Text>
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
              placeholder={t.newCategoryName}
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
            <Text style={styles.label}>{t.multipleSizes}</Text>
            <Text style={styles.helper}>
              {t.trackQuantityPerSize}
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
                placeholder={t.addSize}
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
            <Text style={styles.label}>{t.quantity}</Text>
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
          <Text style={styles.cancelText}>{t.cancel}</Text>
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
            <Text style={styles.saveText}>{isEdit ? t.saveChanges : t.addProduct}</Text>
          )}
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.background },
  imageSection: { marginBottom: 24, gap: 8 },
  galleryRow: { flexDirection: "row", gap: 12, paddingRight: 4 },
  galleryThumb: {
    width: 110,
    height: 140,
    borderRadius: radii.image,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
    position: "relative",
  },
  galleryThumbImg: { width: "100%", height: "100%" },
  imageEmpty: {
    width: 110,
    height: 140,
    borderRadius: radii.image,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  imageHint: { fontSize: 12, color: colors.textMuted },
  coverBadge: {
    position: "absolute",
    left: 6,
    bottom: 6,
    backgroundColor: "#00000099",
    borderRadius: radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  coverBadgeText: { color: "#fff", fontSize: 10, fontWeight: "700", letterSpacing: 0.5 },
  removeImageBadge: {
    position: "absolute",
    top: 8,
    right: 8,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#00000099",
    alignItems: "center",
    justifyContent: "center",
  },
  addTileGroup: { justifyContent: "center", gap: 8 },
  addTile: {
    width: 52,
    height: 52,
    borderRadius: 26,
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
