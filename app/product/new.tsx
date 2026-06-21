import { useRouter } from "expo-router";
import { ProductForm } from "@/src/components/ProductForm";

export default function NewProduct() {
  const router = useRouter();
  return (
    <ProductForm
      onSaved={() => router.back()}
      onCancel={() => router.back()}
    />
  );
}
