import { Platform } from "react-native";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import * as DocumentPicker from "expo-document-picker";
import JSZip from "jszip";
import { storage } from "@/src/utils/storage";
import {
  exportSnapshot,
  importSnapshot,
  mergeSnapshot,
  type Product,
  type Category,
  type MergeResult,
} from "./store";
import { IMAGES_DIR, ensureImagesDir } from "./images";

const BACKUPS_DIR =
  Platform.OS !== "web" && FileSystem.documentDirectory
    ? FileSystem.documentDirectory + "backups/"
    : "";

const LAST_BACKUP_KEY = "nakoda:last_backup_at";
const MAX_DAILY_BACKUPS = 3;
const DAY_MS = 24 * 60 * 60 * 1000;

export type BackupEntry = {
  filename: string;
  uri: string;
  createdAt: string;
  sizeBytes: number;
};

async function ensureBackupsDir(): Promise<void> {
  if (Platform.OS === "web" || !BACKUPS_DIR) return;
  const info = await FileSystem.getInfoAsync(BACKUPS_DIR);
  if (!info.exists) {
    await FileSystem.makeDirectoryAsync(BACKUPS_DIR, { intermediates: true });
    await FileSystem.writeAsStringAsync(BACKUPS_DIR + ".nomedia", "");
  }
}

function tsForFilename(d = new Date()): string {
  const pad = (n: number) => n.toString().padStart(2, "0");
  return (
    d.getFullYear() +
    pad(d.getMonth() + 1) +
    pad(d.getDate()) +
    "-" +
    pad(d.getHours()) +
    pad(d.getMinutes()) +
    pad(d.getSeconds())
  );
}

async function listImageFiles(): Promise<string[]> {
  if (Platform.OS === "web" || !IMAGES_DIR) return [];
  await ensureImagesDir();
  try {
    const files = await FileSystem.readDirectoryAsync(IMAGES_DIR);
    return files.filter((f) => !f.startsWith("."));
  } catch {
    return [];
  }
}

export async function createBackup(): Promise<BackupEntry> {
  if (Platform.OS === "web") {
    throw new Error("Backups are only supported on mobile (Android/iOS)");
  }
  await ensureBackupsDir();
  const snapshot = await exportSnapshot();
  const zip = new JSZip();
  zip.file("data.json", JSON.stringify(snapshot, null, 2));

  const imgFiles = await listImageFiles();
  if (imgFiles.length > 0) {
    const imgFolder = zip.folder("images");
    for (const fname of imgFiles) {
      try {
        const b64 = await FileSystem.readAsStringAsync(IMAGES_DIR + fname, {
          encoding: FileSystem.EncodingType.Base64,
        });
        imgFolder?.file(fname, b64, { base64: true });
      } catch {
        /* skip unreadable files */
      }
    }
  }

  const zipB64 = await zip.generateAsync({ type: "base64" });
  const filename = `nakoda-backup-${tsForFilename()}.zip`;
  const uri = BACKUPS_DIR + filename;
  await FileSystem.writeAsStringAsync(uri, zipB64, {
    encoding: FileSystem.EncodingType.Base64,
  });
  const info = await FileSystem.getInfoAsync(uri);
  await storage.setItem(LAST_BACKUP_KEY, new Date().toISOString());
  await pruneOldBackups();
  return {
    filename,
    uri,
    createdAt: new Date().toISOString(),
    sizeBytes: info.exists && "size" in info ? info.size : 0,
  };
}

export async function listBackups(): Promise<BackupEntry[]> {
  if (Platform.OS === "web" || !BACKUPS_DIR) return [];
  await ensureBackupsDir();
  const files = await FileSystem.readDirectoryAsync(BACKUPS_DIR);
  const entries: BackupEntry[] = [];
  for (const f of files) {
    if (!f.endsWith(".zip")) continue;
    const uri = BACKUPS_DIR + f;
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists) continue;
    const createdAt =
      info.modificationTime
        ? new Date(info.modificationTime * 1000).toISOString()
        : new Date().toISOString();
    entries.push({
      filename: f,
      uri,
      createdAt,
      sizeBytes: "size" in info ? info.size : 0,
    });
  }
  entries.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  return entries;
}

async function pruneOldBackups(): Promise<void> {
  const all = await listBackups();
  if (all.length <= MAX_DAILY_BACKUPS) return;
  const toRemove = all.slice(MAX_DAILY_BACKUPS);
  for (const e of toRemove) {
    await FileSystem.deleteAsync(e.uri, { idempotent: true });
  }
}

export async function deleteBackup(uri: string): Promise<void> {
  if (Platform.OS === "web") return;
  await FileSystem.deleteAsync(uri, { idempotent: true });
}

export async function shareBackup(uri: string): Promise<void> {
  if (Platform.OS === "web") return;
  const can = await Sharing.isAvailableAsync();
  if (!can) throw new Error("Sharing not available on this device");
  await Sharing.shareAsync(uri, {
    mimeType: "application/zip",
    dialogTitle: "Save Nakoda backup",
    UTI: "public.zip-archive",
  });
}

export type RestoreResult = {
  images: number;
  imagesSkipped: number;
  merge?: MergeResult;
  // Only present when mode === "replace"
  products?: number;
  categories?: number;
};

export async function restoreFromBackup(
  uri: string,
  mode: "merge" | "replace" = "merge"
): Promise<RestoreResult> {
  if (Platform.OS === "web") throw new Error("Restore not supported on web");
  await ensureImagesDir();

  const b64 = await FileSystem.readAsStringAsync(uri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  const zip = await JSZip.loadAsync(b64, { base64: true });
  const dataEntry = zip.file("data.json");
  if (!dataEntry) throw new Error("Backup is missing data.json");
  const json = await dataEntry.async("string");
  const snapshot = JSON.parse(json) as {
    products: Product[];
    categories: Category[];
  };

  let imageCount = 0;
  let imagesSkipped = 0;

  if (mode === "replace") {
    // Full wipe-and-restore (destructive, kept for explicit "start fresh" use)
    try {
      const existing = await FileSystem.readDirectoryAsync(IMAGES_DIR);
      for (const f of existing) {
        if (f.startsWith(".")) continue;
        await FileSystem.deleteAsync(IMAGES_DIR + f, { idempotent: true });
      }
    } catch {
      /* ignore */
    }
  }

  // Restore images: only write files that don't already exist locally, so a
  // merge never clobbers a newer local image with a stale one from the backup.
  const localFiles = new Set(await listImageFiles());
  const imgFolder = zip.folder("images");
  if (imgFolder) {
    const pairs: { name: string; file: JSZip.JSZipObject }[] = [];
    imgFolder.forEach((relPath, file) => {
      if (!file.dir) pairs.push({ name: relPath, file });
    });
    for (const { name, file } of pairs) {
      if (mode === "merge" && localFiles.has(name)) {
        imagesSkipped += 1;
        continue;
      }
      const data = await file.async("base64");
      await FileSystem.writeAsStringAsync(IMAGES_DIR + name, data, {
        encoding: FileSystem.EncodingType.Base64,
      });
      imageCount += 1;
    }
  }

  if (mode === "replace") {
    await importSnapshot(snapshot);
    return {
      products: (snapshot.products || []).length,
      categories: (snapshot.categories || []).length,
      images: imageCount,
      imagesSkipped,
    };
  }

  const merge = await mergeSnapshot(snapshot);
  return { images: imageCount, imagesSkipped, merge };
}

export async function pickAndRestoreBackup(
  mode: "merge" | "replace" = "merge"
): Promise<RestoreResult | null> {
  if (Platform.OS === "web") throw new Error("Restore not supported on web");
  const res = await DocumentPicker.getDocumentAsync({
    type: ["application/zip", "application/x-zip-compressed"],
    copyToCacheDirectory: true,
  });
  if (res.canceled || !res.assets?.[0]) return null;
  return restoreFromBackup(res.assets[0].uri, mode);
}

// ----------------- Auto backup -----------------
export async function getLastBackupAt(): Promise<string | null> {
  return await storage.getItem<string>(LAST_BACKUP_KEY, "");
}

export async function runAutoBackupIfDue(): Promise<boolean> {
  if (Platform.OS === "web") return false;
  const last = await storage.getItem<string>(LAST_BACKUP_KEY, "");
  const now = Date.now();
  if (last) {
    const lastMs = new Date(last).getTime();
    if (!Number.isNaN(lastMs) && now - lastMs < DAY_MS) return false;
  }
  // Only auto-backup if there is data
  const snap = await exportSnapshot();
  if (snap.products.length === 0 && snap.categories.length === 0) {
    return false;
  }
  try {
    await createBackup();
    return true;
  } catch (e) {
    console.warn("Auto-backup failed", e);
    return false;
  }
}

export function formatBytes(n: number): string {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}
