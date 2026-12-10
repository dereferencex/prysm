import React, { useState, useRef, useCallback } from "react";
import {
  View,
  StyleSheet,
  Pressable,
  Platform,
  Dimensions,
  findNodeHandle,
  ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Device from "expo-device";
import Animated, {
  createAnimatedComponent,
  FadeIn,
  FadeOut,
  useReducedMotion,
} from "react-native-reanimated";

import ChannelsScreen from "@/screens/ChannelsScreen";
import FavoritesScreen from "@/screens/FavoritesScreen";
import SettingsScreen from "@/screens/SettingsScreen";
import MoviesScreen from "@/screens/MoviesScreen";
import SeriesScreen from "@/screens/SeriesScreen";
import { useVodAvailability } from "@/hooks/useVod";
import { ThemedText } from "@/components/ThemedText";
import { useResponsive } from "@/hooks/useResponsive";
import { useTheme } from "@/hooks/useTheme";
import { usePressMotion } from "@/hooks/usePressMotion";
import { TvContainer } from "@/components/tv/TvContainer";
import { Spacing, BorderRadius } from "@/constants/theme";

const isTV = Platform.isTV;
const AnimatedPressable = createAnimatedComponent(Pressable);

export type MainTabParamList = {
  Channels: undefined;
  Movies: undefined;
  Series: undefined;
  Favorites: undefined;
  Settings: undefined;
};

type ScreenName = keyof MainTabParamList;

type IoniconsName = keyof typeof Ionicons.glyphMap;

interface TabDef {
  name: ScreenName;
  label: string;
  icon: IoniconsName;
  iconActive: IoniconsName;
}

const TAB_CHANNELS: TabDef = {
  name: "Channels",
  label: "Channels",
  icon: "grid-outline",
  iconActive: "grid",
};
const TAB_MOVIES: TabDef = {
  name: "Movies",
  label: "Movies",
  icon: "film-outline",
  iconActive: "film",
};
const TAB_SERIES: TabDef = {
  name: "Series",
  label: "Series",
  icon: "albums-outline",
  iconActive: "albums",
};
const TAB_FAVORITES: TabDef = {
  name: "Favorites",
  label: "Favorites",
  icon: "star-outline",
  iconActive: "star",
};
const TAB_SETTINGS: TabDef = {
  name: "Settings",
  label: "Settings",
  icon: "settings-outline",
  iconActive: "settings",
};

interface SidebarItemProps {
  icon: IoniconsName;
  iconActive: IoniconsName;
  label: string;
  isActive: boolean;
  onPress: () => void;
  compact: boolean;
  hasTVPreferredFocus?: boolean;
  itemRef?: React.RefObject<View | null>;
  nextFocusDown?: React.RefObject<View | null>;
  nextFocusUp?: React.RefObject<View | null>;
}

interface BottomTabItemProps {
  icon: IoniconsName;
  iconActive: IoniconsName;
  label: string;
  isActive: boolean;
  onPress: () => void;
  hasTVPreferredFocus?: boolean;
  itemRef?: React.RefObject<View | null>;
  nextFocusLeft?: React.RefObject<View | null>;
  nextFocusRight?: React.RefObject<View | null>;
}

function SidebarItem({
  icon,
  iconActive,
  label,
  isActive,
  onPress,
  compact,
  hasTVPreferredFocus,
  itemRef,
  nextFocusDown,
  nextFocusUp,
}: SidebarItemProps) {
  const { theme } = useTheme();
  const motion = usePressMotion({ focusScale: 1.04 });

  const tvProps: any = {};
  if (isTV) {
    if (hasTVPreferredFocus) tvProps.hasTVPreferredFocus = true;
    if (nextFocusDown?.current)
      tvProps.nextFocusDown = findNodeHandle(nextFocusDown.current);
    if (nextFocusUp?.current)
      tvProps.nextFocusUp = findNodeHandle(nextFocusUp.current);
  }

  return (
    <AnimatedPressable
      ref={itemRef}
      onPress={onPress}
      onPressIn={motion.onPressIn}
      onPressOut={motion.onPressOut}
      onFocus={motion.onFocus}
      onBlur={motion.onBlur}
      focusable={true}
      accessibilityLabel={label}
      accessibilityRole="button"
      {...tvProps}
      style={
        [
          styles.sidebarItem,
          isActive && { backgroundColor: theme.primary + "20" },
          motion.isFocused && {
            backgroundColor: theme.primary + "40",
          },
          motion.animatedStyle,
        ] as ViewStyle[]
      }
    >
      <Ionicons
        name={isActive ? iconActive : icon}
        size={compact ? 22 : 24}
        color={
          motion.isFocused
            ? theme.text
            : isActive
              ? theme.primary
              : theme.textSecondary
        }
      />
      {!compact ? (
        <ThemedText
          type="small"
          style={[
            styles.sidebarLabel,
            {
              color: motion.isFocused
                ? theme.text
                : isActive
                  ? theme.primary
                  : theme.textSecondary,
            },
          ]}
        >
          {label}
        </ThemedText>
      ) : null}
    </AnimatedPressable>
  );
}

function BottomTabItem({
  icon,
  iconActive,
  label,
  isActive,
  onPress,
  hasTVPreferredFocus,
  itemRef,
  nextFocusLeft,
  nextFocusRight,
}: BottomTabItemProps) {
  const { theme } = useTheme();
  const motion = usePressMotion({ focusScale: 1.04 });

  const tvProps: any = {};
  if (isTV) {
    if (hasTVPreferredFocus) tvProps.hasTVPreferredFocus = true;
    if (nextFocusLeft?.current)
      tvProps.nextFocusLeft = findNodeHandle(nextFocusLeft.current);
    if (nextFocusRight?.current)
      tvProps.nextFocusRight = findNodeHandle(nextFocusRight.current);
  }

  return (
    <AnimatedPressable
      ref={itemRef}
      onPress={onPress}
      onPressIn={motion.onPressIn}
      onPressOut={motion.onPressOut}
      onFocus={motion.onFocus}
      onBlur={motion.onBlur}
      focusable={true}
      accessibilityLabel={label}
      accessibilityRole="button"
      {...tvProps}
      style={
        [
          styles.bottomTabItem,
          motion.isFocused && {
            borderRadius: BorderRadius.sm,
            backgroundColor: theme.primary + "40",
          },
          motion.animatedStyle,
        ] as ViewStyle[]
      }
    >
      <Ionicons
        name={isActive ? iconActive : icon}
        size={24}
        color={
          motion.isFocused
            ? theme.text
            : isActive
              ? theme.primary
              : theme.textSecondary
        }
      />
      <ThemedText
        type="caption"
        style={[
          styles.bottomTabLabel,
          {
            color: motion.isFocused
              ? theme.text
              : isActive
                ? theme.primary
                : theme.textSecondary,
          },
        ]}
      >
        {label}
      </ThemedText>
    </AnimatedPressable>
  );
}

export default function MainTabNavigator() {
  const insets = useSafeAreaInsets();
  const { sidebarWidth, isExtraWide } = useResponsive();
  const { theme } = useTheme();
  const reducedMotion = useReducedMotion();
  const [selectedScreen, setCurrentScreen] = useState<ScreenName>("Channels");
  const vod = useVodAvailability();

  // Movies / Series appear only when the playlist actually has some.
  const tabs: TabDef[] = [
    TAB_CHANNELS,
    ...(vod.movies ? [TAB_MOVIES] : []),
    ...(vod.series ? [TAB_SERIES] : []),
    TAB_FAVORITES,
    TAB_SETTINGS,
  ];
  // Fall back to Channels if the selected tab disappears.
  const currentScreen = tabs.some((t) => t.name === selectedScreen)
    ? selectedScreen
    : "Channels";

  const channelsRef = useRef<View>(null);
  const moviesRef = useRef<View>(null);
  const seriesRef = useRef<View>(null);
  const favoritesRef = useRef<View>(null);
  const settingsRef = useRef<View>(null);
  const tabRefs: Record<ScreenName, React.RefObject<View | null>> = {
    Channels: channelsRef,
    Movies: moviesRef,
    Series: seriesRef,
    Favorites: favoritesRef,
    Settings: settingsRef,
  };
  const neighbour = (i: number) =>
    i >= 0 && i < tabs.length ? tabRefs[tabs[i].name] : undefined;

  const { width, height } = Dimensions.get("window");
  const isTVDevice =
    Platform.isTV || Device.deviceType === Device.DeviceType.TV;
  const isLandscape = width > height;
  const useSidebar = isLandscape || isTVDevice;
  const compact = sidebarWidth < 90 || isExtraWide;

  const handleScreenChange = useCallback((screen: ScreenName) => {
    setCurrentScreen(screen);
  }, []);

  if (isTVDevice) {
    return <TvContainer />;
  }

  const renderScreen = () => {
    switch (currentScreen) {
      case "Channels":
        return <ChannelsScreen />;
      case "Movies":
        return <MoviesScreen />;
      case "Series":
        return <SeriesScreen />;
      case "Favorites":
        return <FavoritesScreen />;
      case "Settings":
        return <SettingsScreen />;
      default:
        return <ChannelsScreen />;
    }
  };

  if (useSidebar) {
    return (
      <View
        style={[styles.container, { backgroundColor: theme.backgroundRoot }]}
      >
        <View
          style={[
            styles.sidebar,
            {
              width: sidebarWidth,
              marginLeft: insets.left,
              paddingTop: insets.top + Spacing.md,
              paddingBottom: insets.bottom + Spacing.md,
              paddingLeft: Spacing.xs,
              paddingRight: Spacing.xs,
              backgroundColor: theme.backgroundDefault,
            },
          ]}
        >
          <View style={styles.sidebarHeader}>
            <Ionicons
              name="tv"
              size={compact ? 26 : 30}
              color={theme.primary}
            />
            {!compact ? (
              <ThemedText
                type="h4"
                style={[styles.sidebarTitle, { color: theme.primary }]}
              >
                IPTV
              </ThemedText>
            ) : null}
          </View>

          <View style={styles.sidebarNav}>
            {tabs.map((tab, i) => (
              <SidebarItem
                key={tab.name}
                icon={tab.icon}
                iconActive={tab.iconActive}
                label={tab.label}
                isActive={currentScreen === tab.name}
                onPress={() => handleScreenChange(tab.name)}
                compact={compact}
                hasTVPreferredFocus={
                  tab.name === "Channels" && currentScreen === "Channels"
                }
                itemRef={tabRefs[tab.name]}
                nextFocusUp={neighbour(i - 1)}
                nextFocusDown={neighbour(i + 1)}
              />
            ))}
          </View>
        </View>

        <View style={[styles.content, { paddingLeft: insets.left }]}>
          <Animated.View
            key={currentScreen}
            entering={reducedMotion ? undefined : FadeIn.duration(180)}
            exiting={reducedMotion ? undefined : FadeOut.duration(120)}
            style={styles.contentTransition}
          >
            {renderScreen()}
          </Animated.View>
        </View>
      </View>
    );
  }

  return (
    <View
      style={[
        styles.container,
        { flexDirection: "column", backgroundColor: theme.backgroundRoot },
      ]}
    >
      <View style={[styles.content, { paddingBottom: 60 + insets.bottom }]}>
        <Animated.View
          key={currentScreen}
          entering={reducedMotion ? undefined : FadeIn.duration(180)}
          exiting={reducedMotion ? undefined : FadeOut.duration(120)}
          style={styles.contentTransition}
        >
          {renderScreen()}
        </Animated.View>
      </View>

      <View
        style={[
          styles.bottomTabBar,
          {
            paddingBottom: insets.bottom,
            paddingLeft: insets.left,
            paddingRight: insets.right,
            backgroundColor: theme.backgroundDefault,
            borderTopColor: theme.backgroundSecondary,
          },
        ]}
      >
        {tabs.map((tab, i) => (
          <BottomTabItem
            key={tab.name}
            icon={tab.icon}
            iconActive={tab.iconActive}
            label={tab.label}
            isActive={currentScreen === tab.name}
            onPress={() => handleScreenChange(tab.name)}
            hasTVPreferredFocus={
              tab.name === "Channels" && currentScreen === "Channels"
            }
            itemRef={tabRefs[tab.name]}
            nextFocusLeft={neighbour(i - 1)}
            nextFocusRight={neighbour(i + 1)}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    flexDirection: "row",
  },
  sidebar: {
    paddingHorizontal: Spacing.xs,
  },
  sidebarHeader: {
    alignItems: "center",
    marginBottom: Spacing["2xl"],
  },
  sidebarTitle: {
    marginTop: Spacing.sm,
    fontWeight: "700",
  },
  sidebarNav: {
    flex: 1,
    gap: Spacing.xs,
  },
  sidebarItem: {
    alignItems: "center",
    padding: Spacing.sm,
    borderRadius: BorderRadius.sm,
    gap: Spacing.xs,
  },
  sidebarLabel: {
    fontSize: 10,
    fontWeight: "500",
  },
  content: {
    flex: 1,
  },
  contentTransition: {
    flex: 1,
  },
  bottomTabBar: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    borderTopWidth: 1,
    paddingTop: Spacing.sm,
  },
  bottomTabItem: {
    flex: 1,
    alignItems: "center",
    gap: 4,
  },
  bottomTabLabel: {
    fontSize: 10,
    fontWeight: "500",
  },
});
