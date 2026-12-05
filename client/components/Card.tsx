import React from "react";
import { StyleSheet, Pressable, ViewStyle } from "react-native";
import { createAnimatedComponent } from "react-native-reanimated";

import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { usePressMotion } from "@/hooks/usePressMotion";
import { Spacing, BorderRadius } from "@/constants/theme";

interface CardProps {
  elevation?: number;
  title?: string;
  description?: string;
  children?: React.ReactNode;
  onPress?: () => void;
  style?: ViewStyle;
}

const getBackgroundColorForElevation = (
  elevation: number,
  theme: any,
): string => {
  switch (elevation) {
    case 1:
      return theme.backgroundDefault;
    case 2:
      return theme.backgroundSecondary;
    case 3:
      return theme.backgroundTertiary;
    default:
      return theme.backgroundRoot;
  }
};

const AnimatedPressable = createAnimatedComponent(Pressable);

export function Card({
  elevation = 1,
  title,
  description,
  children,
  onPress,
  style,
}: CardProps) {
  const { theme } = useTheme();
  const motion = usePressMotion({ focusScale: 1.03 });

  const cardBackgroundColor = getBackgroundColorForElevation(elevation, theme);

  return (
    <AnimatedPressable
      onPress={onPress}
      onPressIn={motion.onPressIn}
      onPressOut={motion.onPressOut}
      onFocus={motion.onFocus}
      onBlur={motion.onBlur}
      focusable={!!onPress}
      accessibilityRole={onPress ? "button" : undefined}
      style={
        [
          styles.card,
          {
            backgroundColor: cardBackgroundColor,
          },
          motion.isFocused && [
            styles.cardFocused,
            { backgroundColor: theme.primary + "30" },
          ],
          style,
          motion.animatedStyle,
        ] as ViewStyle[]
      }
    >
      {title ? (
        <ThemedText type="h4" style={styles.cardTitle}>
          {title}
        </ThemedText>
      ) : null}
      {description ? (
        <ThemedText type="small" style={styles.cardDescription}>
          {description}
        </ThemedText>
      ) : null}
      {children}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  card: {
    padding: Spacing.xl,
    borderRadius: BorderRadius["2xl"],
    borderWidth: 2,
    borderColor: "transparent",
  },
  cardFocused: {},
  cardTitle: {
    marginBottom: Spacing.sm,
  },
  cardDescription: {
    opacity: 0.7,
  },
});
