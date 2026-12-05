import React, { ReactNode } from "react";
import {
  StyleSheet,
  Pressable,
  ViewStyle,
  TextStyle,
  StyleProp,
  ActivityIndicator,
  Platform,
} from "react-native";
import { createAnimatedComponent } from "react-native-reanimated";

import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { usePressMotion } from "@/hooks/usePressMotion";
import { BorderRadius, Spacing } from "@/constants/theme";

const isTV = Platform.isTV;

interface ButtonProps {
  onPress?: () => void;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  disabled?: boolean;
  loading?: boolean;
  variant?: "primary" | "secondary";
  hasTVPreferredFocus?: boolean;
}

const AnimatedPressable = createAnimatedComponent(Pressable);

export function Button({
  onPress,
  children,
  style,
  textStyle,
  disabled = false,
  loading = false,
  variant = "primary",
  hasTVPreferredFocus,
}: ButtonProps) {
  const { theme } = useTheme();
  const motion = usePressMotion({ focusScale: 1.05, pressScale: 0.97 });

  const isDisabled = disabled || loading;

  const tvProps: any = {};
  if (isTV && hasTVPreferredFocus) {
    tvProps.hasTVPreferredFocus = true;
  }

  return (
    <AnimatedPressable
      onPress={isDisabled ? undefined : onPress}
      onPressIn={motion.onPressIn}
      onPressOut={motion.onPressOut}
      onFocus={motion.onFocus}
      onBlur={motion.onBlur}
      disabled={isDisabled}
      focusable={!isDisabled}
      accessibilityRole="button"
      {...tvProps}
      style={
        [
          styles.button,
          {
            backgroundColor:
              variant === "primary" ? theme.primary : theme.backgroundSecondary,
            opacity: isDisabled ? 0.5 : 1,
          },
          motion.isFocused && [
            styles.buttonFocused,
            {
              backgroundColor: theme.primary + "20",
              shadowColor: theme.primary,
            },
          ],
          style,
          motion.animatedStyle,
        ] as ViewStyle[]
      }
    >
      {loading ? (
        <ActivityIndicator
          size="small"
          color={variant === "primary" ? theme.buttonText : theme.text}
        />
      ) : (
        <ThemedText
          type="body"
          style={[
            styles.buttonText,
            {
              color: variant === "primary" ? theme.buttonText : theme.text,
            },
            textStyle,
          ]}
        >
          {children}
        </ThemedText>
      )}
    </AnimatedPressable>
  );
}

const styles = StyleSheet.create({
  button: {
    height: Spacing.buttonHeight,
    borderRadius: BorderRadius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonFocused: {
    borderWidth: 2,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.5,
    shadowRadius: 8,
    elevation: 8,
  },
  buttonText: {
    fontWeight: "600",
    fontFamily: "Rubik_600SemiBold",
  },
});
