import { Stack } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { colors } from "@/src/theme";
import { LanguageProvider } from "@/src/translations/LanguageContext";

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <LanguageProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.background },
          headerTintColor: colors.textMain,
          headerTitleStyle: { fontWeight: "600" },
          contentStyle: { backgroundColor: colors.background },
          headerShadowVisible: false,
        }}
      >
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="categories" options={{ title: "Categories" }} />
        <Stack.Screen name="backups" options={{ title: "Backups" }} />
        <Stack.Screen
          name="product/new"
          options={{ title: "Add Product", presentation: "modal" }}
        />
        <Stack.Screen
          name="product/edit/[id]"
          options={{ title: "Edit Product", presentation: "modal" }}
        />
        <Stack.Screen name="product/[id]" options={{ title: "" }} />
      </Stack>
      </LanguageProvider>
    </SafeAreaProvider>
  );
}
