import React, { useState, useCallback } from "react";
import { StyleSheet, View, Pressable, Platform, ViewStyle } from "react-native";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import { useRecyclingState } from "@shopify/flash-list";
import { createAnimatedComponent } from "react-native-reanimated";

import { ThemedText } from "@/components/ThemedText";
import { EpgBadge } from "@/components/EpgBadge";
import { useTheme } from "@/hooks/useTheme";
import { usePressMotion } from "@/hooks/usePressMotion";
import { Spacing, BorderRadius } from "@/constants/theme";
import { Channel } from "@/types/playlist";
import type { EpgNowNext } from "@/types/epg";
import { TextSizeOption } from "@/lib/storage";

const isTV = Platform.isTV;
const AnimatedPressable = createAnimatedComponent(Pressable);

interface ChannelCardHorizontalProps {
  channel: Channel;
  isFavorite: boolean;
  onPress: () => void;
  onFavoritePress: () => void;
  onLongPress?: () => void;
  cardWidth: number;
  isUltraWide: boolean;
  textSize: TextSizeOption;
  themeBackground: string;
  themeTextSecondary: string;
  epgNowNext?: EpgNowNext;
  showEpg?: boolean;
}

const placeholderImage = require("../../assets/images/placeholder-channel.png");

const getTextStyles = (textSize: TextSizeOption) => {
  switch (textSize) {
    case "small":
      return { name: 9, nameLine: 11, label: 7 };
    case "large":
      return { name: 14, nameLine: 18, label: 10 };
    default:
      return { name: 11, nameLine: 14, label: 8 };
  }
};

function ChannelCardHorizontalInner({
  channel,
  isFavorite,
  onPress,
  onFavoritePress,
  onLongPress,
  cardWidth,
  isUltraWide,
  textSize,
  themeBackground,
  themeTextSecondary,
  epgNowNext,
  showEpg,
}: ChannelCardHorizontalProps) {
  const { theme } = useTheme();
  const textStyles = getTextStyles(textSize);
  const motion = usePressMotion({ focusScale: 1.03 });
  // useRecyclingState resets logoError automatically when this cell is recycled
  // to show a different channel, preventing the previous channel's error state
  // from carrying over to the new channel
  const [logoError, setLogoError] = useRecyclingState(false, [channel.id]);
  const [isFavFocused, setIsFavFocused] = useState(false);

  const handlePress = useCallback(() => {
    onPress();
  }, [onPress]);

  const handleLongPress = useCallback(() => {
    onLongPress?.();
  }, [onLongPress]);

  const handleFavorite = useCallback(
    (e: any) => {
      e.stopPropagation();
      onFavoritePress();
    },
    [onFavoritePress],
  );

  const handleLogoError = useCallback(() => setLogoError(true), []);

  const logoHeight = isUltraWide ? cardWidth * 0.5 : cardWidth * 0.55;
  const logoSize = isUltraWide ? cardWidth * 0.35 : cardWidth * 0.4;
  const isCompact = cardWidth < 140;

  return (
    <AnimatedPressable
      onPress={handlePress}
      onLongPress={onLongPress ? handleLongPress : undefined}
      delayLongPress={isTV ? 500 : 400}
      onPressIn={motion.onPressIn}
      onPressOut={motion.onPressOut}
      onFocus={motion.onFocus}
      onBlur={motion.onBlur}
      focusable={true}
      style={[
        styles.card,
        {
          backgroundColor: motion.isFocused
            ? theme.primary + "25"
            : themeBackground,
          width: cardWidth - 4,
          margin: 2,
        },
        motion.animatedStyle,
      ]}
      testID={`channel-card-${channel.id}`}
    >
      <View style={[styles.logoContainer, { height: logoHeight }]}>
        <Image
          source={
            channel.logo && !logoError
              ? { uri: channel.logo }
              : placeholderImage
          }
          style={[styles.logo, { width: logoSize, height: logoSize }]}
          contentFit="contain"
          placeholder={placeholderImage}
          placeholderContentFit="contain"
          recyclingKey={channel.id}
          cachePolicy="memory-disk"
          onError={handleLogoError}
        />
        <Pressable
          onPress={handleFavorite}
          onFocus={() => setIsFavFocused(true)}
          onBlur={() => setIsFavFocused(false)}
          style={
            [
              styles.favoriteButton,
              isFavFocused && [
                styles.favoriteButtonFocused,
                { backgroundColor: theme.primary + "40" },
              ],
            ] as ViewStyle[]
          }
          hitSlop={8}
          focusable={!isTV}
          accessibilityLabel={
            isFavorite ? "Remove from favorites" : "Add to favorites"
          }
          accessibilityRole="button"
          testID={`favorite-btn-${channel.id}`}
        >
          <Ionicons
            name={isFavorite ? "star" : "star-outline"}
            size={isUltraWide ? 14 : 16}
            color={isFavorite ? theme.primary : "rgba(255,255,255,0.5)"}
          />
        </Pressable>
      </View>
      <View style={[styles.info, isCompact && styles.infoCompact]}>
        <ThemedText
          type="small"
          numberOfLines={2}
          style={[
            styles.name,
            {
              fontSize: textStyles.name,
              lineHeight: textStyles.nameLine,
            },
          ]}
        >
          {channel.name}
        </ThemedText>
        {showEpg && epgNowNext ? (
          <EpgBadge nowNext={epgNowNext} />
        ) : (
          <View style={styles.liveIndicator}>
            <View
              style={[
                styles.liveDot,
                isCompact && styles.liveDotCompact,
                { backgroundColor: theme.success },
              ]}
            />
            <ThemedText
              type="caption"
              style={[
                styles.category,
                { fontSize: textStyles.label, color: themeTextSecondary },
              ]}
              numberOfLines={1}
            >
              LIVE
            </ThemedText>
          </View>
        )}
      </View>
    </AnimatedPressable>
  );
}

export const ChannelCardHorizontal = React.memo(
  ChannelCardHorizontalInner,
  (prev, next) =>
    prev.channel.id === next.channel.id &&
    prev.isFavorite === next.isFavorite &&
    prev.cardWidth === next.cardWidth &&
    prev.isUltraWide === next.isUltraWide &&
    prev.textSize === next.textSize &&
    prev.themeBackground === next.themeBackground &&
    prev.showEpg === next.showEpg &&
    prev.epgNowNext?.now?.id === next.epgNowNext?.now?.id &&
    prev.epgNowNext?.next?.id === next.epgNowNext?.next?.id &&
    prev.onPress === next.onPress &&
    prev.onFavoritePress === next.onFavoritePress &&
    prev.onLongPress === next.onLongPress,
);

const styles = StyleSheet.create({
  card: {
    borderRadius: 0,
    borderWidth: 0,
    borderColor: "transparent",
  },
  logoContainer: {
    width: "100%",
    backgroundColor: "rgba(255,255,255,0.05)",
    justifyContent: "center",
    alignItems: "center",
    position: "relative",
  },
  logo: {},
  favoriteButton: {
    position: "absolute",
    top: Spacing.xs,
    right: Spacing.xs,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 2,
    borderColor: "transparent",
  },
  favoriteButtonFocused: {
    transform: [{ scale: 1.2 }],
  },
  info: {
    padding: Spacing.sm,
  },
  infoCompact: {
    padding: Spacing.xs,
  },
  name: {
    fontWeight: "600",
    marginBottom: 2,
  },
  liveIndicator: {
    flexDirection: "row",
    alignItems: "center",
  },
  liveDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    marginRight: Spacing.xs,
  },
  liveDotCompact: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  category: {
    fontWeight: "600",
  },
});
