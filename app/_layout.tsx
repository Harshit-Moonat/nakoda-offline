import { Stack } from "expo-router";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { colors } from "@/src/theme";
import { LanguageProvider } from "@/src/translations/LanguageContext";
import { useLanguage } from "@/src/translations/LanguageContext";

export default function RootLayout() {
 
  return (
    <SafeAreaProvider>
      <LanguageProvider>
        <AppNavigator/>
      </LanguageProvider>
    </SafeAreaProvider>
  );
}
function AppNavigator(){
  const {t}= useLanguage();
  return(
    <>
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
        <Stack.Screen name="categories" options={{ title: t.categories }} />
        <Stack.Screen name="backups" options={{ title: t.backups }} />
        <Stack.Screen name="trash" options={{ title: t.recentlyDeleted }} />
        <Stack.Screen
          name="product/new"
          options={{ title: t.addProduct, presentation: "modal" }}
        />
        <Stack.Screen
          name="product/edit/[id]"
          options={{ title: t.editProduct, presentation: "modal" }}
        />
        <Stack.Screen name="product/[id]" options={{ title: "" }} />
      </Stack>
    </>
  );
}
