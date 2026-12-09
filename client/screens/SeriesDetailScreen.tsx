import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  View,
} from "react-native";
import { useNavigation, useRoute, RouteProp } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { ThemedText } from "@/components/ThemedText";
import { ThemedView } from "@/components/ThemedView";
import { CategoryChip } from "@/components/CategoryChip";
import { useTheme } from "@/hooks/useTheme";
import { useVod } from "@/hooks/useVod";
import { BorderRadius, Spacing } from "@/constants/theme";
import {
  Episode,
  SeriesDetail,
  shortEpisodeTitle,
} from "@/lib/xtream-vod";
import { RootStackParamList } from "@/navigation/RootStackNavigator";

type Route = RouteProp<RootStackParamList, "SeriesDetail">;
type Nav = NativeStackNavigationProp<RootStackParamList, "SeriesDetail">;

const lastSeason = new Map<string, number>();

export default function SeriesDetailScreen() {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Route>();
  const { theme } = useTheme();
  const vod = useVod();

  const [detail, setDetail] = useState<SeriesDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [season, setSeason] = useState<number | null>(
    lastSeason.get(params.seriesId) ?? null,
  );
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!vod) return;
    let cancelled = false;
    setError(null);
    vod
      .seriesInfo(params.seriesId, params.name)
      .then((d) => {
        if (cancelled) return;
        setDetail(d);
        setSeason((cur) =>
          cur !== null && d.seasons.some((s) => s.season === cur)
            ? cur
            : (d.seasons[0]?.season ?? null),
        );
      })
      .catch((e) => !cancelled && setError(e?.message ?? String(e)));
    return () => {
      cancelled = true;
    };
  }, [vod, params.seriesId, params.name, reloadKey]);

  useEffect(() => {
    if (season !== null) lastSeason.set(params.seriesId, season);
  }, [season, params.seriesId]);

  const episodes = useMemo(
    () => detail?.seasons.find((s) => s.season === season)?.episodes ?? [],
    [detail, season],
  );

  const name = detail?.name || params.name;
  const cover = detail?.cover || params.cover;
  const plot = detail?.plot || params.plot;

  const play = useCallback(
    (index: number) => {
      if (!vod) return;
      navigation.navigate("VodPlayer", {
        items: episodes.map((e: Episode) => ({
          url: vod.episodeUrl(e),
          headers: e.headers,
          title: name,
          subtitle: `S${e.season}·E${e.episode}  ${shortEpisodeTitle(e.title, name)}`,
          poster: e.image || cover,
        })),
        index,
      });
    },
    [vod, navigation, episodes, name, cover],
  );

  const header = (
    <View style={styles.headerBlock}>
      <View style={styles.hero}>
        <View
          style={[styles.cover, { backgroundColor: theme.backgroundDefault }]}
        >
          {cover ? (
            <Image
              source={{ uri: cover }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
            />
          ) : (
            <Ionicons
              name="albums-outline"
              size={32}
              color={theme.textSecondary}
            />
          )}
        </View>
        <View style={styles.heroText}>
          <ThemedText type="h3">{name}</ThemedText>
          {[detail?.genre, detail?.releaseDate?.slice(0, 4)]
            .filter(Boolean)
            .join(" · ") ? (
            <ThemedText type="small" style={{ color: theme.textSecondary }}>
              {[detail?.genre, detail?.releaseDate?.slice(0, 4)]
                .filter(Boolean)
                .join(" · ")}
            </ThemedText>
          ) : null}
          {plot ? (
            <ThemedText
              type="small"
              numberOfLines={6}
              style={[styles.plot, { color: theme.textSecondary }]}
            >
              {plot}
            </ThemedText>
          ) : null}
        </View>
      </View>

      {detail && detail.seasons.length > 1 ? (
        <FlatList
          horizontal
          data={detail.seasons}
          keyExtractor={(s) => String(s.season)}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.seasonList}
          renderItem={({ item }) => (
            <CategoryChip
              label={item.season ? `Season ${item.season}` : "Extras"}
              count={item.episodes.length}
              isActive={item.season === season}
              onPress={() => setSeason(item.season)}
            />
          )}
        />
      ) : null}
    </View>
  );

  const renderEpisode = ({ item, index }: { item: Episode; index: number }) => (
    <Pressable
      onPress={() => play(index)}
      accessibilityRole="button"
      accessibilityLabel={`Play episode ${item.episode}`}
      style={({ pressed, focused }: any) => [
        styles.episode,
        { backgroundColor: theme.backgroundDefault },
        (pressed || focused) && { backgroundColor: theme.primary + "25" },
      ]}
    >
      <View
        style={[styles.epNumber, { backgroundColor: theme.primary + "20" }]}
      >
        <ThemedText
          type="small"
          style={{ color: theme.primary, fontWeight: "700" }}
        >
          {item.episode}
        </ThemedText>
      </View>
      <View style={styles.epText}>
        <ThemedText type="body" numberOfLines={2}>
          {shortEpisodeTitle(item.title, name)}
        </ThemedText>
        {item.duration ? (
          <ThemedText type="caption" style={{ color: theme.textSecondary }}>
            {item.duration.replace(/^00:/, "")}
          </ThemedText>
        ) : null}
      </View>
      <Ionicons name="play-circle" size={28} color={theme.primary} />
    </Pressable>
  );

  return (
    <ThemedView style={styles.container}>
      <View
        style={[
          styles.topBar,
          {
            paddingTop: insets.top + Spacing.xs,
            paddingLeft: insets.left + Spacing.sm,
          },
        ]}
      >
        <Pressable
          onPress={() => navigation.goBack()}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Back"
          style={styles.back}
        >
          <Ionicons name="arrow-back" size={26} color={theme.text} />
        </Pressable>
      </View>

      {error ? (
        <View style={styles.center}>
          <Ionicons name="alert-circle" size={36} color={theme.error} />
          <ThemedText type="body" style={styles.centerText}>
            {error}
          </ThemedText>
          <Pressable
            onPress={() => setReloadKey((k) => k + 1)}
            accessibilityRole="button"
            style={[styles.retry, { backgroundColor: theme.primary + "25" }]}
          >
            <ThemedText type="body" style={{ color: theme.primary }}>
              Try again
            </ThemedText>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={episodes}
          keyExtractor={(e) => e.id}
          renderItem={renderEpisode}
          ListHeaderComponent={header}
          ListEmptyComponent={
            <View style={styles.center}>
              {detail ? (
                <ThemedText type="body" style={{ color: theme.textSecondary }}>
                  No episodes available
                </ThemedText>
              ) : (
                <ActivityIndicator size="large" color={theme.primary} />
              )}
            </View>
          }
          contentContainerStyle={{
            paddingLeft: insets.left + Spacing.md,
            paddingRight: insets.right + Spacing.md,
            paddingBottom: insets.bottom + Spacing.xl,
            gap: Spacing.sm,
          }}
        />
      )}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topBar: { flexDirection: "row" },
  back: { padding: Spacing.sm },
  headerBlock: { gap: Spacing.md, marginBottom: Spacing.sm },
  hero: { flexDirection: "row", gap: Spacing.md },
  cover: {
    width: 120,
    height: 180,
    borderRadius: BorderRadius.sm,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  heroText: { flex: 1, gap: Spacing.xs },
  plot: { marginTop: Spacing.xs },
  seasonList: { gap: Spacing.sm },
  episode: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    padding: Spacing.md,
    borderRadius: BorderRadius.sm,
  },
  epNumber: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
  },
  epText: { flex: 1, gap: 2 },
  center: {
    alignItems: "center",
    justifyContent: "center",
    padding: Spacing.xl,
    gap: Spacing.md,
  },
  centerText: { textAlign: "center" },
  retry: {
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.full,
  },
});
