import { useLocalSearchParams, useRouter } from "expo-router";
import { ProductForm } from "@/src/components/ProductForm";

export default function EditProduct() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <ProductForm
      productId={id}
      onSaved={() => router.back()}
      onCancel={() => router.back()}
    />
  );
}
