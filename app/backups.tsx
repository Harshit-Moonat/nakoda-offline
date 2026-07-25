import { useCallback, useEffect, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  ActivityIndicator,
  Platform,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Database,
  Plus,
  Share2,
  Trash2,
  Upload,
  RotateCcw,
} from "lucide-react-native";
import { colors, radii, spacing } from "@/src/theme";
import {
  createBackup,
  deleteBackup,
  formatBytes,
  getLastBackupAt,
  listBackups,
  pickAndRestoreBackup,
  restoreFromBackup,
  shareBackup,
  type BackupEntry,
} from "@/src/data/backup";
import { confirmAction, notify } from "@/src/utils/dialog";

function fmtDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleString();
  } catch {
    return iso;
  }
}

export default function BackupsScreen() {
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<BackupEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [lastAt, setLastAt] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const list = await listBackups();
      setItems(list);
      const last = await getLastBackupAt();
      setLastAt(last);
    } catch (e) {
      console.warn(e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleBackupNow = async () => {
    setBusy(true);
    try {
      const e = await createBackup();
      await load();
      notify("Backup created", `${e.filename}\n${formatBytes(e.sizeBytes)}`);
    } catch (e: any) {
      notify("Backup failed", e?.message || "Could not create backup");
    } finally {
      setBusy(false);
    }
  };

  const handleShare = async (entry: BackupEntry) => {
    try {
      await shareBackup(entry.uri);
    } catch (e: any) {
      notify("Share failed", e?.message || "Could not share backup");
    }
  };

  const handleDelete = async (entry: BackupEntry) => {
    const ok = await confirmAction({
      title: "Delete Backup",
      message: entry.filename,
      confirmLabel: "Delete",
      destructive: true,
    });
    if (!ok) return;
    await deleteBackup(entry.uri);
    await load();
  };

  const handleRestore = async (entry: BackupEntry) => {
    const ok = await confirmAction({
      title: "Merge this backup?",
      message:
        "New and more-recently-updated products, categories and images from this backup will be added. Nothing already on this device will be lost.",
      confirmLabel: "Merge",
      destructive: false,
    });
    if (!ok) return;
    setBusy(true);
    try {
      const res = await restoreFromBackup(entry.uri, "merge");
      const p = res.merge?.products;
      const c = res.merge?.categories;
      notify(
        "Merged",
        `Products: +${p?.added ?? 0} added, ${p?.updated ?? 0} updated\n` +
          `Categories: +${c?.added ?? 0} added, ${c?.updated ?? 0} updated\n` +
          `Images: +${res.images} added${res.imagesSkipped ? `, ${res.imagesSkipped} already present` : ""}`
      );
    } catch (e: any) {
      notify("Restore failed", e?.message || "Could not restore backup");
    } finally {
      setBusy(false);
    }
  };

  const handleImportFile = async () => {
    const ok = await confirmAction({
      title: "Merge backup file?",
      message:
        "New and more-recently-updated products, categories and images from the chosen .zip will be added. Nothing already on this device will be lost.",
      confirmLabel: "Continue",
      destructive: false,
    });
    if (!ok) return;
    setBusy(true);
    try {
      const res = await pickAndRestoreBackup("merge");
      if (res) {
        const p = res.merge?.products;
        const c = res.merge?.categories;
        notify(
          "Merged",
          `Products: +${p?.added ?? 0} added, ${p?.updated ?? 0} updated\n` +
            `Categories: +${c?.added ?? 0} added, ${c?.updated ?? 0} updated\n` +
            `Images: +${res.images} added${res.imagesSkipped ? `, ${res.imagesSkipped} already present` : ""}`
        );
      }
    } catch (e: any) {
      notify("Restore failed", e?.message || "Could not restore");
    } finally {
      setBusy(false);
    }
  };

  if (Platform.OS === "web") {
    return (
      <View style={[styles.root, styles.center]} testID="backups-web-blocked">
        <View style={styles.heroIcon}>
          <Database size={42} color={colors.textMuted} strokeWidth={1.2} />
        </View>
        <Text style={styles.emptyTitle}>Backups run on your phone</Text>
        <Text style={styles.emptyHint}>
          Install the Android APK to enable automatic daily backups and ZIP exports.
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.root} testID="backups-screen">
      <View style={styles.summary}>
        <Text style={styles.summaryLabel}>Last backup</Text>
        <Text style={styles.summaryValue}>
          {lastAt ? fmtDate(lastAt) : "Never"}
        </Text>
        <Text style={styles.hint}>
          Auto-backup runs daily on app open. Keeps the latest 3.
        </Text>
      </View>

      <View style={styles.actionsRow}>
        <TouchableOpacity
          testID="backup-now-button"
          style={[styles.primaryBtn, busy && { opacity: 0.6 }]}
          onPress={handleBackupNow}
          disabled={busy}
        >
          {busy ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Plus size={18} color="#fff" strokeWidth={2} />
              <Text style={styles.primaryText}>Backup Now</Text>
            </>
          )}
        </TouchableOpacity>
        <TouchableOpacity
          testID="import-backup-button"
          style={styles.secondaryBtn}
          onPress={handleImportFile}
          disabled={busy}
        >
          <Upload size={18} color={colors.textMain} strokeWidth={1.8} />
          <Text style={styles.secondaryText}>Import .zip</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
        </View>
      ) : items.length === 0 ? (
        <View style={styles.center} testID="no-backups">
          <View style={styles.heroIcon}>
            <Database size={36} color={colors.textMuted} strokeWidth={1.2} />
          </View>
          <Text style={styles.emptyTitle}>No backups yet</Text>
          <Text style={styles.emptyHint}>
            Tap &ldquo;Backup Now&rdquo; to create your first backup
          </Text>
        </View>
      ) : (
        <FlatList
          testID="backups-list"
          data={items}
          keyExtractor={(b) => b.filename}
          contentContainerStyle={{
            padding: spacing.screen,
            paddingBottom: insets.bottom + 24,
            gap: 12,
          }}
          renderItem={({ item }) => (
            <View style={styles.row} testID={`backup-row-${item.filename}`}>
              <View style={styles.rowIcon}>
                <Database size={18} color={colors.primary} strokeWidth={1.6} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowName} numberOfLines={1}>
                  {item.filename}
                </Text>
                <Text style={styles.rowMeta}>
                  {fmtDate(item.createdAt)} • {formatBytes(item.sizeBytes)}
                </Text>
              </View>
              <View style={styles.rowActions}>
                <TouchableOpacity
                  testID={`restore-${item.filename}`}
                  style={styles.iconBtn}
                  onPress={() => handleRestore(item)}
                  hitSlop={6}
                >
                  <RotateCcw size={18} color={colors.textMain} strokeWidth={1.6} />
                </TouchableOpacity>
                <TouchableOpacity
                  testID={`share-${item.filename}`}
                  style={styles.iconBtn}
                  onPress={() => handleShare(item)}
                  hitSlop={6}
                >
                  <Share2 size={18} color={colors.textMain} strokeWidth={1.6} />
                </TouchableOpacity>
                <TouchableOpacity
                  testID={`delete-${item.filename}`}
                  style={styles.iconBtn}
                  onPress={() => handleDelete(item)}
                  hitSlop={6}
                >
                  <Trash2 size={18} color={colors.destructive} strokeWidth={1.6} />
                </TouchableOpacity>
              </View>
            </View>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32 },
  summary: {
    paddingHorizontal: spacing.screen,
    paddingTop: 16,
    paddingBottom: 8,
  },
  summaryLabel: {
    fontSize: 11,
    fontWeight: "700",
    color: colors.textMuted,
    letterSpacing: 1.6,
  },
  summaryValue: {
    fontSize: 18,
    fontWeight: "600",
    color: colors.textMain,
    marginTop: 4,
  },
  hint: { fontSize: 12, color: colors.textMuted, marginTop: 6 },
  actionsRow: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: spacing.screen,
    paddingVertical: 16,
  },
  primaryBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    height: 48,
    borderRadius: radii.pill,
    backgroundColor: colors.primary,
  },
  primaryText: { color: "#fff", fontWeight: "600", fontSize: 14 },
  secondaryBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingHorizontal: 18,
    height: 48,
    borderRadius: radii.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  secondaryText: { color: colors.textMain, fontWeight: "600", fontSize: 14 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surface,
    borderRadius: radii.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
    gap: 12,
  },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.background,
    alignItems: "center",
    justifyContent: "center",
  },
  rowName: { fontSize: 14, fontWeight: "600", color: colors.textMain },
  rowMeta: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  rowActions: { flexDirection: "row", gap: 4 },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  heroIcon: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  emptyTitle: { fontSize: 17, fontWeight: "600", color: colors.textMain, marginBottom: 6 },
  emptyHint: { fontSize: 14, color: colors.textMuted, textAlign: "center" },
});
