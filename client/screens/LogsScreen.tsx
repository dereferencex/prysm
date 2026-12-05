import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Alert,
  StyleSheet,
  View,
  FlatList,
  Share,
  Platform,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import * as FileSystemLegacy from "expo-file-system/legacy";
import * as Clipboard from "expo-clipboard";

import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { Spacing, BorderRadius } from "@/constants/theme";
import { TVFocusablePressable } from "@/components/TVFocusablePressable";
import {
  addLogcatCaptureStatusListener,
  getLogcatCaptureStatus,
  startLogcatCapture,
  type LogcatCaptureStatus,
} from "../../modules/logcat-reader/src";
import {
  appendLog,
  clearLogs,
  getLogs,
  levelAtLeast,
  subscribe,
  MAX_ENTRIES,
  LEVEL_ORDER,
  type LogEntry,
  type LogLevel,
  type LogSource,
} from "@/lib/logStore";

const isTV = Platform.isTV;
type ThemeColors = ReturnType<typeof useTheme>["theme"];

const LEVEL_COLORS: Record<LogLevel, string> = {
  debug: "#6B7280",
  info: "#9CA3AF",
  warn: "#FACC15",
  error: "#FF3B30",
  fatal: "#FF3B30",
};

const LEVEL_LABELS: Record<LogLevel, string> = {
  debug: "Debug",
  info: "Info",
  warn: "Warn",
  error: "Error",
  fatal: "Fatal",
};

const SOURCE_COLORS: Record<LogSource, string> = {
  js: "rgba(156,163,175,0.55)",
  native: "#38BDF8",
  crash: "#FF3B30",
  network: "#34D399",
};

const LEVEL_FILL: Record<LogLevel, string> = {
  debug: "rgba(107,114,128,0.25)",
  info: "rgba(156,163,175,0.25)",
  warn: "rgba(250,204,21,0.25)",
  error: "rgba(255,59,48,0.25)",
  fatal: "rgba(255,59,48,0.4)",
};

function formatTs(ts: number): string {
  const d = new Date(ts);
  const monthDay = `${(d.getMonth() + 1).toString().padStart(2, "0")}-${d
    .getDate()
    .toString()
    .padStart(2, "0")}`;
  const hh = d.getHours().toString().padStart(2, "0");
  const mm = d.getMinutes().toString().padStart(2, "0");
  const ss = d.getSeconds().toString().padStart(2, "0");
  const ms = d.getMilliseconds().toString().padStart(3, "0");
  return `${monthDay} ${hh}:${mm}:${ss}.${ms}`;
}

function buildPlainText(entries: LogEntry[]): string {
  const ordered = entries.slice().sort((a, b) => a.ts - b.ts);
  const body = ordered
    .map((e) => {
      const tag = e.tag ? ` [${e.tag}]` : "";
      return `${formatTs(e.ts)} ${e.level.toUpperCase().padEnd(5)} ${e.source}${tag} — ${e.message}`;
    })
    .join("\n");
  return [
    "Prysm log export",
    `Exported: ${new Date().toISOString()}`,
    `Entries: ${ordered.length}`,
    "",
    body,
  ].join("\n");
}

export default function LogsScreen() {
  const { theme } = useTheme();

  // Selector for "show this level and above". Starts with "debug" (all).
  const [minLevel, setMinLevel] = useState<LogLevel>("debug");
  const [allEntries, setAllEntries] = useState<LogEntry[]>(getLogs);
  const [toast, setToast] = useState<string | null>(null);
  const [captureStatus, setCaptureStatus] = useState<LogcatCaptureStatus>(
    getLogcatCaptureStatus(),
  );
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const unsub = subscribe(() => setAllEntries(getLogs()));
    const unsubscribeStatus = addLogcatCaptureStatusListener(setCaptureStatus);
    return () => {
      unsub();
      unsubscribeStatus();
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const filteredEntries = useMemo<LogEntry[]>(
    () =>
      minLevel === "debug"
        ? allEntries
        : allEntries.filter((e) => levelAtLeast(e.level, minLevel)),
    [allEntries, minLevel],
  );
  // Newest first so fresh entries appear at the top of the list.
  const displayEntries = useMemo<LogEntry[]>(
    () => filteredEntries.slice().reverse(),
    [filteredEntries],
  );

  const showToast = useCallback((msg: string) => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToast(msg);
    toastTimer.current = setTimeout(() => {
      toastTimer.current = null;
      setToast(null);
    }, 2200);
  }, []);

  const handleRetryLogcat = useCallback(async () => {
    const started = await startLogcatCapture();
    showToast(
      started ? "Native logcat connected" : "Native logcat is unavailable",
    );
  }, [showToast]);

  const handleCopy = useCallback(async () => {
    if (filteredEntries.length === 0) {
      showToast("No log entries to copy");
      return;
    }
    try {
      await Clipboard.setStringAsync(buildPlainText(filteredEntries));
      showToast(`Copied ${filteredEntries.length} entries`);
    } catch {
      showToast("Could not copy logs");
    }
  }, [filteredEntries, showToast]);

  const handleSaveFile = useCallback(async () => {
    if (filteredEntries.length === 0) {
      showToast("No log entries to export");
      return;
    }
    const text = buildPlainText(filteredEntries);
    if (Platform.OS !== "android" || !FileSystemLegacy.StorageAccessFramework) {
      try {
        await Share.share({
          message: text,
          title: "Prysm logs",
        });
      } catch {
        showToast("Could not export logs");
      }
      return;
    }
    try {
      const SAF = FileSystemLegacy.StorageAccessFramework;
      const perms = await SAF.requestDirectoryPermissionsAsync();
      if (!perms.granted) {
        showToast("Export cancelled");
        return;
      }
      const ts = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
      const filename = `prysm-logs-${ts}.txt`;
      const fileUri = await SAF.createFileAsync(
        perms.directoryUri,
        filename,
        "text/plain",
      );
      await SAF.writeAsStringAsync(fileUri, text, {
        encoding: FileSystemLegacy.EncodingType.UTF8,
      });
      showToast(`Exported ${filename}`);
    } catch (e: any) {
      showToast(`Export failed: ${e?.message ?? "unknown error"}`);
    }
  }, [filteredEntries, showToast]);

  const handleClear = useCallback(() => {
    Alert.alert(
      "Clear all logs?",
      "This removes current and saved entries. Pending crash reports are kept.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Clear logs",
          style: "destructive",
          onPress: () => {
            clearLogs();
            appendLog({
              ts: Date.now(),
              level: "info",
              source: "js",
              tag: "LogsScreen",
              message: "Log buffer cleared",
            });
            showToast("Logs cleared");
          },
        },
      ],
    );
  }, [showToast]);

  const captureColor =
    captureStatus === "active"
      ? theme.success
      : captureStatus === "starting"
        ? theme.primary
        : theme.error;
  const captureLabel =
    captureStatus === "active"
      ? "LIVE"
      : captureStatus === "starting"
        ? "STARTING"
        : "UNAVAILABLE";
  const captureDescription =
    captureStatus === "active"
      ? "Native logcat, player, app and network events"
      : captureStatus === "starting"
        ? "Connecting to this app's native logcat"
        : Platform.OS === "android"
          ? "Native logcat unavailable; app and network logs still work"
          : "Native logcat is Android-only; app and network logs still work";
  const canRetryLogcat =
    captureStatus === "unavailable" && Platform.OS === "android";

  return (
    <View style={[styles.root, { backgroundColor: theme.backgroundRoot }]}>
      <View
        style={[
          styles.summaryCard,
          isTV && styles.summaryCardTv,
          { backgroundColor: theme.backgroundDefault },
        ]}
      >
        <View
          style={[styles.statusIcon, { backgroundColor: `${captureColor}20` }]}
        >
          <Ionicons name="pulse-outline" size={22} color={captureColor} />
        </View>
        <View style={styles.summaryCopy}>
          <ThemedText type="h4">Live diagnostics</ThemedText>
          <ThemedText
            type="caption"
            style={[styles.summaryDescription, { color: theme.textSecondary }]}
          >
            {captureDescription}
          </ThemedText>
        </View>
        {canRetryLogcat ? (
          <TVFocusablePressable
            onPress={handleRetryLogcat}
            accessibilityRole="button"
            accessibilityLabel="Retry native logcat"
            baseStyle={[
              styles.retryButton,
              { backgroundColor: `${theme.primary}20` },
            ]}
            focusedStyle={styles.actionButtonFocused}
          >
            <Ionicons name="refresh-outline" size={16} color={theme.primary} />
            <ThemedText style={[styles.retryText, { color: theme.primary }]}>
              Retry
            </ThemedText>
          </TVFocusablePressable>
        ) : (
          <View
            style={[
              styles.statusBadge,
              { backgroundColor: `${captureColor}20` },
            ]}
            accessibilityLabel={`Native logcat capture ${captureLabel.toLowerCase()}`}
          >
            <View
              style={[styles.statusDot, { backgroundColor: captureColor }]}
            />
            <ThemedText style={[styles.statusText, { color: captureColor }]}>
              {captureLabel}
            </ThemedText>
          </View>
        )}
      </View>

      <View style={styles.actionRow}>
        <ActionButton
          icon="copy-outline"
          label="Copy"
          detail="Clipboard"
          onPress={handleCopy}
          theme={theme}
          disabled={filteredEntries.length === 0}
        />
        <ActionButton
          icon="download-outline"
          label="Export"
          detail={Platform.OS === "android" ? "Save .txt" : "Share text"}
          onPress={handleSaveFile}
          theme={theme}
          disabled={filteredEntries.length === 0}
        />
        <ActionButton
          icon="trash-outline"
          label="Clear"
          detail="All logs"
          onPress={handleClear}
          theme={theme}
          destructive
          disabled={allEntries.length === 0}
        />
      </View>

      {/* Filter bar */}
      <View
        style={[
          styles.filterBar,
          {
            backgroundColor: theme.backgroundDefault,
            borderBottomColor: theme.backgroundSecondary,
          },
          isTV && styles.filterBarTv,
        ]}
      >
        {LEVEL_ORDER.map((lvl) => {
          return (
            <FilterChip
              key={lvl}
              label={LEVEL_LABELS[lvl]}
              color={LEVEL_COLORS[lvl]}
              fill={LEVEL_FILL[lvl]}
              onPress={() => setMinLevel(lvl)}
              selected={minLevel === lvl}
              theme={theme}
              hasTVPreferredFocus={isTV && lvl === "debug"}
            />
          );
        })}
        <View style={styles.countWrap}>
          <ThemedText
            style={[
              styles.countText,
              isTV && styles.countTextTv,
              { color: theme.textSecondary },
            ]}
          >
            {filteredEntries.length} shown · {allEntries.length}/{MAX_ENTRIES}
          </ThemedText>
        </View>
      </View>

      {/* Log list */}
      <FlatList
        style={styles.list}
        contentContainerStyle={[
          styles.listContent,
          isTV && styles.listContentTv,
        ]}
        data={displayEntries}
        keyExtractor={(item, idx) => `${item.ts}-${idx}`}
        initialNumToRender={20}
        maxToRenderPerBatch={40}
        windowSize={6}
        renderItem={({ item }) => (
          <View
            style={[
              styles.entry,
              isTV && styles.entryTv,
              { backgroundColor: theme.backgroundDefault },
            ]}
          >
            <View
              style={[
                styles.levelBar,
                isTV && styles.levelBarTv,
                { backgroundColor: LEVEL_COLORS[item.level] },
              ]}
            />
            <View style={styles.entryBody}>
              <View style={[styles.entryHead, isTV && styles.entryHeadTv]}>
                <ThemedText
                  style={[
                    styles.ts,
                    isTV && styles.tsTv,
                    { color: LEVEL_COLORS[item.level] },
                  ]}
                >
                  {formatTs(item.ts)}
                </ThemedText>
                <ThemedText
                  style={[
                    styles.levelChip,
                    isTV && styles.levelChipTv,
                    {
                      color: LEVEL_COLORS[item.level],
                      backgroundColor: LEVEL_FILL[item.level],
                    },
                  ]}
                >
                  {LEVEL_LABELS[item.level].toUpperCase()}
                </ThemedText>
                <ThemedText
                  style={[
                    styles.sourceChip,
                    isTV && styles.sourceChipTv,
                    {
                      color: SOURCE_COLORS[item.source] ?? theme.textSecondary,
                    },
                  ]}
                >
                  {item.source}
                  {item.tag ? ` · ${item.tag}` : ""}
                </ThemedText>
              </View>
              <ThemedText
                style={[
                  styles.entryText,
                  isTV && styles.entryTextTv,
                  { color: theme.text },
                ]}
                selectable
              >
                {item.message}
              </ThemedText>
            </View>
          </View>
        )}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons
              name="document-text-outline"
              size={40}
              color={theme.textSecondary}
            />
            <ThemedText
              style={[
                styles.emptyText,
                isTV && styles.emptyTextTv,
                { color: theme.textSecondary },
              ]}
              numberOfLines={isTV ? 3 : undefined}
            >
              No entries match this filter. Try a lower severity or reproduce
              the issue with the app open.
            </ThemedText>
          </View>
        }
      />

      {toast && (
        <View style={styles.toastWrap} pointerEvents="none">
          <View
            style={[
              styles.toast,
              { backgroundColor: theme.backgroundSecondary },
            ]}
          >
            <ThemedText style={[styles.toastText, { color: theme.text }]}>
              {toast}
            </ThemedText>
          </View>
        </View>
      )}
    </View>
  );
}

// ── Helper components ─────────────────────────────────────────────────────

function ActionButton({
  icon,
  label,
  detail,
  onPress,
  theme,
  destructive,
  disabled,
  hasTVPreferredFocus,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  detail: string;
  onPress: () => void;
  theme: ThemeColors;
  destructive?: boolean;
  disabled?: boolean;
  hasTVPreferredFocus?: boolean;
}) {
  const color = destructive ? theme.error : theme.primary;
  return (
    <TVFocusablePressable
      onPress={onPress}
      disabled={disabled}
      hasTVPreferredFocus={hasTVPreferredFocus}
      accessibilityRole="button"
      accessibilityHint={detail}
      baseStyle={[
        styles.actionButton,
        isTV && styles.actionButtonTv,
        {
          backgroundColor: theme.backgroundDefault,
          opacity: disabled ? 0.45 : 1,
        },
      ]}
      focusedStyle={{
        ...styles.actionButtonFocused,
        backgroundColor: theme.backgroundSecondary,
      }}
      accessibilityLabel={label}
      testID={`logs-action-${label.toLowerCase()}`}
    >
      <Ionicons name={icon} size={20} color={color} />
      <View style={styles.actionCopy}>
        <ThemedText style={[styles.actionLabel, { color }]}>{label}</ThemedText>
        <ThemedText
          type="caption"
          style={[styles.actionDetail, { color: theme.textSecondary }]}
        >
          {detail}
        </ThemedText>
      </View>
    </TVFocusablePressable>
  );
}

function FilterChip({
  label,
  color,
  fill,
  onPress,
  selected,
  theme,
  hasTVPreferredFocus,
}: {
  label: string;
  color: string;
  fill: string;
  onPress: () => void;
  selected: boolean;
  theme: ThemeColors;
  hasTVPreferredFocus?: boolean;
}) {
  return (
    <TVFocusablePressable
      onPress={onPress}
      baseStyle={[
        styles.filterChip,
        isTV && styles.filterChipTv,
        {
          backgroundColor: selected ? fill : "transparent",
          borderColor: selected ? color : theme.backgroundTertiary,
        },
      ]}
      focusedStyle={{ ...styles.filterChipFocused, borderColor: color }}
      accessibilityLabel={`Filter ${label}`}
      hasTVPreferredFocus={hasTVPreferredFocus}
    >
      <View
        style={[
          styles.filterDot,
          isTV && styles.filterDotTv,
          { backgroundColor: color },
        ]}
      />
      <ThemedText
        style={[
          styles.filterLabel,
          isTV && styles.filterLabelTv,
          {
            color: selected ? color : theme.textSecondary,
            fontWeight: selected ? "700" : "500",
          },
        ]}
      >
        {label}
      </ThemedText>
    </TVFocusablePressable>
  );
}

// ── Styles ─────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  summaryCard: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: 76,
    marginHorizontal: Spacing.md,
    marginTop: Spacing.md,
    padding: Spacing.md,
    borderRadius: BorderRadius.md,
    gap: Spacing.md,
  },
  summaryCardTv: {
    minHeight: 96,
    marginHorizontal: Spacing["2xl"],
    marginTop: Spacing.lg,
    padding: Spacing.lg,
  },
  statusIcon: {
    width: 42,
    height: 42,
    borderRadius: BorderRadius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  summaryCopy: {
    flex: 1,
    minWidth: 0,
  },
  summaryDescription: {
    marginTop: 2,
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    borderRadius: BorderRadius.full,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  statusText: {
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 0.6,
  },
  retryButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    minHeight: 40,
    paddingHorizontal: Spacing.sm,
    borderRadius: BorderRadius.full,
  },
  retryText: {
    fontSize: 12,
    fontWeight: "700",
  },
  actionRow: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginHorizontal: Spacing.md,
    marginTop: Spacing.sm,
    marginBottom: Spacing.md,
  },
  actionButton: {
    flex: 1,
    minHeight: 58,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    paddingHorizontal: Spacing.xs,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.sm,
  },
  actionButtonTv: {
    minHeight: 72,
    paddingHorizontal: Spacing.md,
    borderRadius: BorderRadius.md,
  },
  actionButtonFocused: {
    transform: [{ scale: 1.04 }],
  },
  actionCopy: {
    alignItems: "flex-start",
  },
  actionLabel: {
    fontSize: 13,
    fontWeight: "700",
  },
  actionDetail: {
    fontSize: 10,
    lineHeight: 14,
  },
  filterBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    flexWrap: "wrap",
  },
  filterBarTv: {
    paddingHorizontal: Spacing["2xl"],
    paddingVertical: Spacing.lg,
    gap: Spacing.md,
  },
  filterChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: BorderRadius.full,
    borderWidth: 1,
  },
  filterChipTv: {
    minHeight: 52,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    borderWidth: 2,
  },
  filterChipFocused: {
    transform: [{ scale: 1.05 }],
  },
  filterDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  filterDotTv: { width: 10, height: 10, borderRadius: 5 },
  filterLabel: {
    fontSize: 12,
    letterSpacing: 0.3,
  },
  filterLabelTv: { fontSize: 16 },
  countWrap: {
    marginLeft: "auto",
  },
  countText: {
    fontSize: 11,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  countTextTv: { fontSize: 14 },
  list: {
    flex: 1,
  },
  listContent: { paddingBottom: 24 },
  listContentTv: { paddingHorizontal: Spacing["2xl"] },
  entry: {
    flexDirection: "row",
    paddingVertical: 10,
    paddingHorizontal: Spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: "rgba(255,255,255,0.04)",
  },
  entryTv: { paddingVertical: Spacing.md, paddingHorizontal: Spacing.lg },
  levelBar: {
    width: 3,
    marginRight: 10,
    borderRadius: 2,
    alignSelf: "stretch",
  },
  levelBarTv: { width: 4, marginRight: Spacing.md },
  entryBody: {
    flex: 1,
  },
  entryHead: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    marginBottom: 2,
  },
  entryHeadTv: { marginBottom: Spacing.xs },
  ts: {
    fontSize: 11,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    fontFamily: "monospace",
  },
  tsTv: { fontSize: 14 },
  levelChip: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.6,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: BorderRadius.xs,
    overflow: "hidden",
  },
  levelChipTv: { fontSize: 12, paddingHorizontal: 8, paddingVertical: 3 },
  sourceChip: {
    fontSize: 10,
    fontWeight: "500",
    fontFamily: "monospace",
  },
  sourceChipTv: { fontSize: 13 },
  entryText: {
    fontSize: 12,
    lineHeight: 18,
    fontFamily: "monospace",
  },
  entryTextTv: { fontSize: 15, lineHeight: 22 },
  empty: {
    paddingTop: 60,
    alignItems: "center",
    paddingHorizontal: Spacing["2xl"],
  },
  emptyText: {
    marginTop: Spacing.md,
    textAlign: "center",
    fontSize: 13,
    lineHeight: 18,
  },
  emptyTextTv: { fontSize: 17, lineHeight: 24 },
  toastWrap: {
    position: "absolute",
    bottom: 24,
    left: 0,
    right: 0,
    alignItems: "center",
  },
  toast: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: BorderRadius.full,
  },
  toastText: {
    fontSize: 12,
    fontWeight: "500",
  },
});
