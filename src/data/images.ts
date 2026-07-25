import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";

export const IMAGES_DIR =
  Platform.OS !== "web" && FileSystem.documentDirectory
    ? FileSystem.documentDirectory + "images/"
    : "";

let initialized = false;

export async function ensureImagesDir(): Promise<void> {
  if (Platform.OS === "web" || initialized || !IMAGES_DIR) return;
  const info = await FileSystem.getInfoAsync(IMAGES_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(IMAGES_DIR, { intermediates: true });
    // Drop a .nomedia file so Android galleries skip this folder
    await FileSystem.writeAsStringAsync(IMAGES_DIR + ".nomedia", "");
  }
  initialized = true;
}

function genId(): string {
  return (
    Date.now().toString(36) +
    Math.random().toString(36).slice(2, 10)
  );
}

/**
 * Saves a picked image into the app's private images folder.
 * On native, copies the file and returns the relative filename (e.g. "abc123.jpg").
 * On web, returns the provided base64 (or data URL).
 */
export async function saveImage(opts: {
  uri?: string;
  base64?: string;
  mimeHint?: string;
}): Promise<string | null> {
  if (Platform.OS === "web") {
    if (opts.base64) {
      return opts.base64.startsWith("data:")
        ? opts.base64
        : `data:${opts.mimeHint || "image/jpeg"};base64,${opts.base64}`;
    }
    return opts.uri || null;
  }
  if (!opts.uri) return null;
  await ensureImagesDir();
  const ext = (opts.uri.split(".").pop() || "jpg").toLowerCase().split("?")[0];
  const safeExt = ["jpg", "jpeg", "png", "webp", "heic"].includes(ext) ? ext : "jpg";
  const filename = `${genId()}.${safeExt}`;
  const dest = IMAGES_DIR + filename;
  await FileSystem.copyAsync({ from: opts.uri, to: dest });
  return filename;
}

export async function deleteImage(stored: string | null | undefined): Promise<void> {
  if (!stored || Platform.OS === "web") return;
  if (stored.startsWith("data:") || stored.startsWith("http")) return;
  // Looks like a filename only
  const path = IMAGES_DIR + stored;
  try {
    const info = await FileSystem.getInfoAsync(path);
    if (info.exists) await FileSystem.deleteAsync(path, { idempotent: true });
  } catch {
    /* ignore */
  }
}

export async function deleteImages(stored: (string | null | undefined)[]): Promise<void> {
  await Promise.all(stored.map((s) => deleteImage(s)));
}

/**
 * Returns a URI usable in <Image source={{ uri }} />.
 */
export function resolveImageUri(stored: string | null | undefined): string | null {
  if (!stored) return null;
  if (stored.startsWith("data:") || stored.startsWith("http") || stored.startsWith("file:")) {
    return stored;
  }
  // Legacy base64 string (no prefix) — treat as JPEG base64
  if (stored.length > 200 && !stored.includes("/") && !stored.includes(".")) {
    return `data:image/jpeg;base64,${stored}`;
  }
  if (Platform.OS === "web") return null;
  return IMAGES_DIR + stored;
}
