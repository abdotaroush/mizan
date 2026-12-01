import { useState } from "react";
import { Alert, Platform, Pressable, StyleSheet, View } from "react-native";
import { router } from "expo-router";
import Constants from "expo-constants";
import { ChevronLeft, Download, FolderTree, RotateCcw, Trash2, Upload, WalletCards } from "lucide-react-native";
import * as Sharing from "expo-sharing";
import * as DocumentPicker from "expo-document-picker";
import { CURRENCIES } from "@mizan/shared";
import { useTheme } from "@/core/theme/ThemeProvider";
import { layout, radius, spacing } from "@/core/theme/tokens";
import { t } from "@/core/i18n/strings";
import { AppText } from "@/components/ui/AppText";
import { Card } from "@/components/ui/Card";
import { Screen } from "@/components/ui/Screen";
import { TextField } from "@/components/ui/TextField";
import { useAppStore, notifyDataChanged } from "@/store/appStore";
import { getDb } from "@/db";
import { updateSettings } from "@/db/repositories/settings";
import { exportBackup, serializeBackup, restoreBackup, exportTransactionsCsv } from "@/db/backup";
import { resetAllData } from "@/db/maintenance";

export default function SettingsScreen() {
  const { colors } = useTheme();
  const settings = useAppStore((s) => s.settings);
  const setSettings = useAppStore((s) => s.setSettings);
  const [name, setName] = useState(settings.displayName ?? "");
  const appVersion = Constants.expoConfig?.version ?? "0.1.0";

  const save = async (patch: Parameters<typeof updateSettings>[1]) => {
    try {
      const next = await updateSettings(getDb(), patch);
      setSettings(next);
      notifyDataChanged();
    } catch (e) {
      Alert.alert(t.common.error, e instanceof Error ? e.message : t.errors.generic);
    }
  };

  const onSelectCurrency = (code: string) => {
    if (code === settings.currency) return;
    Alert.alert(t.settings.currencyChangeTitle, t.settings.currencyChangeBody, [
      { text: t.common.cancel, style: "cancel" },
      { text: t.settings.currencyChangeConfirm, onPress: () => void save({ currency: code }) },
    ]);
  };

  const saveFile = async (name: string, content: string, mimeType: string) => {
    if (Platform.OS === "web") {
      const blob = new Blob([content], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }
    const { File, Paths } = await import("expo-file-system");
    const file = new File(Paths.cache, name);
    file.create({ overwrite: true });
    await file.write(content);
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: name });
    } else {
      Alert.alert(t.common.done, file.uri);
    }
  };

  const onExportCsv = async () => {
    try {
      const csv = await exportTransactionsCsv(getDb());
      await saveFile(`mizan-transactions-${Date.now()}.csv`, csv, "text/csv;charset=utf-8");
    } catch (e) {
      Alert.alert(t.common.error, e instanceof Error ? e.message : t.errors.generic);
    }
  };

  const onBackup = async () => {
    try {
      const backup = await exportBackup(getDb());
      await saveFile(`mizan-backup-${Date.now()}.json`, serializeBackup(backup), "application/json");
    } catch (e) {
      Alert.alert(t.common.error, e instanceof Error ? e.message : t.errors.generic);
    }
  };

  const onRestore = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: ["application/json", "*/*"], copyToCacheDirectory: true });
      if (result.canceled) return;
      const asset = result.assets[0];
      if (!asset) return;
      Alert.alert(t.settings.restoreConfirmTitle, t.settings.restoreConfirmBody, [
        { text: t.common.cancel, style: "cancel" },
        {
          text: t.settings.restore,
          style: "destructive",
          onPress: async () => {
            try {
              let text = "";
              if (Platform.OS === "web") {
                const res = await fetch(asset.uri);
                text = await res.text();
              } else {
                const { File } = await import("expo-file-system");
                text = await new File(asset.uri).text();
              }
              await restoreBackup(getDb(), JSON.parse(text));
              const next = await updateSettings(getDb(), {});
              setSettings(next);
              notifyDataChanged();
              Alert.alert(t.common.done, t.settings.restoreDone);
            } catch (e) {
              Alert.alert(t.common.error, e instanceof Error ? e.message : t.settings.restoreFailed);
            }
          },
        },
      ]);
    } catch (e) {
      Alert.alert(t.common.error, e instanceof Error ? e.message : t.errors.generic);
    }
  };

  const onReset = () => {
    Alert.alert(t.settings.resetTitle, t.settings.resetBody, [
      { text: t.common.cancel, style: "cancel" },
      {
        text: t.settings.resetConfirm,
        style: "destructive",
        onPress: async () => {
          try {
            await resetAllData(getDb());
            const next = await updateSettings(getDb(), { onboardingCompleted: false });
            setSettings(next);
            notifyDataChanged();
          } catch (e) {
            Alert.alert(t.common.error, e instanceof Error ? e.message : t.errors.generic);
          }
        },
      },
    ]);
  };

  return (
    <Screen contentStyle={styles.content}>
        <AppText variant="h1">{t.settings.title}</AppText>

        <Card style={styles.section}>
          <AppText variant="h3" style={styles.sectionTitle}>{t.settings.profile}</AppText>
          <TextField
            label={t.settings.displayName}
            value={name}
            onChangeText={setName}
            onBlur={() => save({ displayName: name.trim() || null })}
            placeholder={t.settings.displayNamePlaceholder}
          />
        </Card>

        <Card style={styles.section}>
          <AppText variant="h3" style={styles.sectionTitle}>{t.settings.financial}</AppText>
          <ActionRow icon={<WalletCards size={18} color={colors.primary} />} label={t.budget.title} hint={t.budget.totalHint} onPress={() => router.push("/budget/index")} />
          <ActionRow icon={<FolderTree size={18} color={colors.primary} />} label={t.categories.title} hint={t.categories.expenses} onPress={() => router.push("/category/index")} />
          <AppText variant="label" color="textSecondary" style={{ marginBottom: spacing.sm }}>{t.settings.currency}</AppText>
          <View style={styles.chips}>
            {CURRENCIES.slice(0, 8).map((c) => {
              const active = c.code === settings.currency;
              return (
                <Pressable
                  key={c.code}
                  onPress={() => onSelectCurrency(c.code)}
                  style={[styles.chip, { backgroundColor: active ? colors.primarySoft : colors.surfaceMuted, borderColor: active ? colors.primary : "transparent" }]}
                >
                  <AppText variant="label" style={{ color: active ? colors.primary : colors.text }}>{c.code}</AppText>
                </Pressable>
              );
            })}
          </View>
          <AppText variant="label" color="textSecondary" style={{ marginTop: spacing.lg, marginBottom: spacing.sm }}>{t.settings.monthStartDay}</AppText>
          <View style={styles.chips}>
            {[1, 25, 28].map((day) => {
              const active = settings.monthStartDay === day;
              return (
                <Pressable key={day} onPress={() => save({ monthStartDay: day })} style={[styles.chip, { backgroundColor: active ? colors.primarySoft : colors.surfaceMuted, borderColor: active ? colors.primary : "transparent" }]}>
                  <AppText variant="label" style={{ color: active ? colors.primary : colors.text }}>{day}</AppText>
                </Pressable>
              );
            })}
          </View>
        </Card>

        <Card style={styles.section}>
          <AppText variant="h3" style={styles.sectionTitle}>{t.settings.appearance}</AppText>
          <View style={styles.chips}>
            {([
              ["system", t.settings.themeSystem],
              ["light", t.settings.themeLight],
              ["dark", t.settings.themeDark],
            ] as const).map(([value, label]) => {
              const active = settings.theme === value;
              return (
                <Pressable key={value} onPress={() => save({ theme: value })} style={[styles.chip, { backgroundColor: active ? colors.primarySoft : colors.surfaceMuted, borderColor: active ? colors.primary : "transparent" }]}>
                  <AppText variant="label" style={{ color: active ? colors.primary : colors.text }}>{label}</AppText>
                </Pressable>
              );
            })}
          </View>

          <AppText variant="label" color="textSecondary" style={{ marginTop: spacing.lg, marginBottom: spacing.sm }}>
            {t.settings.numerals}
          </AppText>
          <View style={styles.chips}>
            {([
              ["latn", t.settings.numeralsLatn],
              ["arab", t.settings.numeralsArab],
            ] as const).map(([value, label]) => {
              const active = settings.numeralStyle === value;
              return (
                <Pressable
                  key={value}
                  onPress={() => save({ numeralStyle: value })}
                  style={[styles.chip, { backgroundColor: active ? colors.primarySoft : colors.surfaceMuted, borderColor: active ? colors.primary : "transparent" }]}
                >
                  <AppText variant="label" direction={value === "latn" ? "ltr" : "rtl"} style={{ color: active ? colors.primary : colors.text }}>
                    {label}
                  </AppText>
                </Pressable>
              );
            })}
          </View>
        </Card>

        <Card style={styles.section}>
          <AppText variant="h3" style={styles.sectionTitle}>{t.settings.data}</AppText>
          <ActionRow icon={<Download size={18} color={colors.primary} />} label={t.settings.exportCsv} hint={t.settings.exportCsvHint} onPress={onExportCsv} />
          <ActionRow icon={<Upload size={18} color={colors.primary} />} label={t.settings.backup} hint={t.settings.backupHint} onPress={onBackup} />
          <ActionRow icon={<RotateCcw size={18} color={colors.primary} />} label={t.settings.restore} hint={t.settings.restoreHint} onPress={onRestore} />
          <ActionRow last icon={<Trash2 size={18} color={colors.expense} />} label={t.settings.reset} hint={t.settings.resetHint} onPress={onReset} danger />
        </Card>

        <AppText variant="caption" color="textMuted" align="center">
          {t.settings.privacy} — {t.appName} v{appVersion}
        </AppText>
    </Screen>
  );
}

function ActionRow({ icon, label, hint, onPress, danger, last }: { icon: React.ReactNode; label: string; hint: string; onPress: () => void; danger?: boolean; last?: boolean }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.actionRow,
        { borderBottomColor: colors.border },
        last && styles.actionRowLast,
      ]}
    >
      <View style={[styles.actionIcon, { backgroundColor: danger ? colors.expenseSoft : colors.primarySoft }]}>{icon}</View>
      <View style={styles.actionBody}>
        <AppText variant="bodyMedium" style={danger ? { color: colors.expense } : undefined}>{label}</AppText>
        <AppText variant="caption" color="textMuted">{hint}</AppText>
      </View>
      <ChevronLeft size={18} color={colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { gap: spacing.lg, paddingTop: spacing.sm },
  section: { gap: spacing.sm },
  sectionTitle: { marginBottom: spacing.sm },
  chips: { flexDirection: "row-reverse", flexWrap: "wrap", gap: spacing.sm },
  chip: {
    minHeight: 44,
    justifyContent: "center",
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  actionRow: {
    minHeight: 64,
    flexDirection: "row-reverse",
    alignItems: "center",
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: spacing.md,
  },
  actionRowLast: { borderBottomWidth: 0 },
  actionIcon: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center" },
  actionBody: { flex: 1, alignItems: "flex-end", gap: 2 },
});
