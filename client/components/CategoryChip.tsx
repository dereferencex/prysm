import React from "react";
import {
  StyleSheet,
  Pressable,
  useWindowDimensions,
  Platform,
  ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { createAnimatedComponent } from "react-native-reanimated";
import * as Haptics from "expo-haptics";

import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { usePressMotion } from "@/hooks/usePressMotion";
import { Spacing, BorderRadius } from "@/constants/theme";

interface CategoryChipProps {
  label: string;
  isActive: boolean;
  onPress: () => void;
  count?: number;
  isFavorite?: boolean;
  onFavoritePress?: () => void;
  showFavoriteButton?: boolean;
}

const AnimatedPressable = createAnimatedComponent(Pressable);

export function CategoryChip({
  label,
  isActive,
  onPress,
  count,
  isFavorite = false,
  onFavoritePress,
  showFavoriteButton = false,
}: CategoryChipProps) {
  const { theme } = useTheme();
  const { height } = useWindowDimensions();
  const motion = usePressMotion({ focusScale: 1.04, pressScale: 0.97 });

  const isCompact = height < 500;

  const handlePress = () => {
    if (!Platform.isTV) Haptics.selectionAsync();
    onPress();
  };

  const handleFavoritePress = () => {
    if (!Platform.isTV) Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    onFavoritePress?.();
  };

  return (
    <AnimatedPressable
      onPress={handlePress}
      onPressIn={motion.onPressIn}
      onPressOut={motion.onPressOut}
      onFocus={motion.onFocus}
      onBlur={motion.onBlur}
      focusable={true}
      style={
        [
          styles.chip,
          isCompact && styles.chipCompact,
          {
            backgroundColor: isActive
              ? theme.primary
              : theme.backgroundSecondary,
            borderColor: motion.isFocused
              ? theme.primary
              : isActive
                ? theme.primary
                : isFavorite
                  ? theme.primary + "60"
                  : "transparent",
          },
          motion.isFocused && {
            borderWidth: 2,
            backgroundColor: theme.primary + "30",
          },
          motion.animatedStyle,
        ] as ViewStyle[]
      }
      testID={`category-chip-${label}`}
    >
      {isFavorite && !isActive ? (
        <Ionicons
          name="star"
          size={isCompact ? 10 : 12}
          color={theme.primary}
          style={styles.favoriteIcon}
        />
      ) : null}
      <ThemedText
        type="small"
        style={[
          styles.label,
          isCompact && styles.labelCompact,
          {
            color: isActive ? theme.buttonText : theme.text,
          },
        ]}
      >
        {label}
      </ThemedText>
      {count !== undefined && count > 0 ? (
        <ThemedText
          type="small"
          style={[
            styles.count,
            isCompact && styles.countCompact,
            {
              color: isActive ? theme.buttonText : theme.textSecondary,
            },
          ]}
        >
          {count}
        </ThemedText>
      ) : null}
      {showFavoriteButton && label !== "All" ? (
        <Pressable
          onPress={handleFavoritePress}
          hitSlop={8}
          style={styles.favoriteButton}
        >
          <Ionicons
            name={isFavorite ? "star" : "star-outline"}
            size={isCompact ? 12 : 14}
            color={
              isFavorite
                ? theme.primary
                : isActive
                  ? theme.buttonText
                  : theme.textSecondary
            }
          />
        </Pressable>
      ) : null}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: BorderRadius.full,
    marginRight: Spacing.sm,
    borderWidth: 1,
  },
  chipCompact: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    marginRight: Spacing.xs,
  },
  label: {
    fontWeight: "600",
    fontSize: 13,
  },
  labelCompact: {
    fontSize: 11,
  },
  count: {
    marginLeft: Spacing.xs,
    fontSize: 11,
    opacity: 0.7,
  },
  countCompact: {
    fontSize: 10,
  },
  favoriteIcon: {
    marginRight: 4,
  },
  favoriteButton: {
    marginLeft: Spacing.xs,
    padding: 2,
  },
});
