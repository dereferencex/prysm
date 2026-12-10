import React, { useCallback, useEffect, useState } from "react";
import { Platform, StatusBar, StyleSheet, View } from "react-native";
import { useNavigation, useRoute, RouteProp } from "@react-navigation/native";
import { NativeStackNavigationProp } from "@react-navigation/native-stack";
import * as Haptics from "expo-haptics";

import { AdvancedVideoPlayer } from "@/components/AdvancedVideoPlayer";
import { usePlaylist } from "@/context/PlaylistContext";
import { RootStackParamList } from "@/navigation/RootStackNavigator";

type Route = RouteProp<RootStackParamList, "VodPlayer">;
type Nav = NativeStackNavigationProp<RootStackParamList, "VodPlayer">;

export interface VodPlayItem {
  url: string;
  title: string;
  subtitle?: string;
  poster?: string;
  /** Request headers the stream needs (from the M3U entry). */
  headers?: Record<string, string>;
}

const isTV = Platform.isTV;

async function setNavBarHidden(hidden: boolean) {
  if (Platform.OS !== "android") return;
  try {
    const NavigationBar = require("expo-navigation-bar");
    await NavigationBar.setVisibilityAsync(hidden ? "hidden" : "visible");
    if (hidden) await NavigationBar.setBehaviorAsync("overlay-swipe");
  } catch {}
}

/** Plays a movie, or an episode with next/previous through its season. */
export default function VodPlayerScreen() {
  const navigation = useNavigation<Nav>();
  const { params } = useRoute<Route>();
  const { settings } = usePlaylist();
  const items = params.items;
  const [index, setIndex] = useState(
    Math.min(Math.max(params.index ?? 0, 0), Math.max(items.length - 1, 0)),
  );
  const item = items[index];

  useEffect(() => {
    setNavBarHidden(true);
    return () => {
      setNavBarHidden(false);
    };
  }, []);

  const handleBack = useCallback(() => {
    if (!isTV) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    navigation.goBack();
  }, [navigation]);

  const handleError = useCallback((error: string) => {
    console.error("VOD playback error:", error);
  }, []);

  const hasNext = index < items.length - 1;
  const hasPrevious = index > 0;

  if (!item) return null;

  return (
    <View style={styles.container}>
      <StatusBar hidden />
      <AdvancedVideoPlayer
        key={item.url}
        source={item.url}
        title={item.title}
        subtitle={item.subtitle}
        poster={item.poster}
        autoPlay={true}
        onError={handleError}
        onBack={handleBack}
        onNext={hasNext ? () => setIndex((i) => i + 1) : undefined}
        onPrevious={hasPrevious ? () => setIndex((i) => i - 1) : undefined}
        backgroundPlay={settings.backgroundPlay}
        playerEngine={settings.playerEngine}
        isLive={false}
        headers={item.headers}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#000000" },
});
