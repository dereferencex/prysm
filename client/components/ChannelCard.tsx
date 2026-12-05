import React, { useState, useCallback } from "react";
import { StyleSheet, View, Pressable, Platform, ViewStyle } from "react-native";
import { createAnimatedComponent } from "react-native-reanimated";
import { Image } from "expo-image";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";

import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { usePressMotion } from "@/hooks/usePressMotion";
import { Spacing, BorderRadius } from "@/constants/theme";
import { Channel } from "@/types/playlist";

interface ChannelCardProps {
  channel: Channel;
  isFavorite: boolean;
  onPress: () => void;
  onFavoritePress: () => void;
  themeBackground: string;
  themeTextSecondary: string;
}

const placeholderImage = require("../../assets/images/placeholder-channel.png");

const isTV = Platform.isTV;
const AnimatedPressable = createAnimatedComponent(Pressable);

function ChannelCardInner({
  channel,
  isFavorite,
  onPress,
  onFavoritePress,
  themeBackground,
  themeTextSecondary,
}: ChannelCardProps) {
  const { theme } = useTheme();
  const motion = usePressMotion({ focusScale: 1.03 });
  const [logoError, setLogoError] = useState(false);
  const [isFavFocused, setIsFavFocused] = useState(false);

  const handlePress = useCallback(() => {
    if (!isTV) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onPress();
  }, [onPress]);

  const handleFavorite = useCallback(() => {
    if (!isTV) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onFavoritePress();
  }, [onFavoritePress]);

  const handleLogoError = useCallback(() => setLogoError(true), []);

  return (
    <AnimatedPressable
      onPress={handlePress}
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
        },
        motion.animatedStyle,
      ]}
      testID={`channel-card-${channel.id}`}
    >
      <View style={styles.logoContainer}>
        <Image
          source={
            channel.logo && !logoError
              ? { uri: channel.logo }
              : placeholderImage
          }
          style={styles.logo}
          contentFit="contain"
          placeholder={placeholderImage}
          placeholderContentFit="contain"
          recyclingKey={channel.id}
          cachePolicy="memory-disk"
          onError={handleLogoError}
        />
      </View>
      <View style={styles.info}>
        <ThemedText type="small" numberOfLines={2} style={styles.name}>
          {channel.name}
        </ThemedText>
        <ThemedText
          type="small"
          style={[styles.category, { color: themeTextSecondary }]}
          numberOfLines={1}
        >
          {channel.group}
        </ThemedText>
      </View>
      <Pressable
        onPress={handleFavorite}
        onFocus={() => setIsFavFocused(true)}
        onBlur={() => setIsFavFocused(false)}
        style={
          [
            styles.favoriteButton,
            isFavFocused && [
              styles.favoriteButtonFocused,
              { backgroundColor: theme.primary + "20" },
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
          size={18}
          color={isFavorite ? theme.primary : themeTextSecondary}
          style={{ opacity: isFavorite ? 1 : 0.5 }}
        />
      </Pressable>
    </AnimatedPressable>
  );
}

export const ChannelCard = React.memo(
  ChannelCardInner,
  (prev, next) =>
    prev.channel.id === next.channel.id &&
    prev.isFavorite === next.isFavorite &&
    prev.themeBackground === next.themeBackground &&
    prev.onPress === next.onPress &&
    prev.onFavoritePress === next.onFavoritePress,
);

const styles = StyleSheet.create({
  card: {
    borderRadius: BorderRadius.sm,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 2,
    borderColor: "transparent",
  },
  logoContainer: {
    width: 50,
    height: 50,
    borderRadius: BorderRadius.xs,
    backgroundColor: "rgba(255,255,255,0.05)",
    justifyContent: "center",
    alignItems: "center",
    overflow: "hidden",
  },
  logo: {
    width: 40,
    height: 40,
  },
  info: {
    flex: 1,
    marginLeft: Spacing.md,
  },
  name: {
    fontWeight: "600",
  },
  category: {
    marginTop: 2,
    fontSize: 12,
  },
  favoriteButton: {
    padding: Spacing.sm,
    borderRadius: BorderRadius.xs,
    borderWidth: 2,
    borderColor: "transparent",
  },
  favoriteButtonFocused: {},
});
