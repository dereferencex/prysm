import React from "react";
import { StyleSheet, View, Pressable, Switch, ViewStyle } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { createAnimatedComponent } from "react-native-reanimated";

import { ThemedText } from "@/components/ThemedText";
import { useTheme } from "@/hooks/useTheme";
import { usePressMotion } from "@/hooks/usePressMotion";
import { Spacing, BorderRadius } from "@/constants/theme";

const AnimatedPressable = createAnimatedComponent(Pressable);

type IoniconsName = keyof typeof Ionicons.glyphMap;

interface SettingsRowProps {
  icon: IoniconsName;
  title: string;
  subtitle?: string;
  value?: string;
  isToggle?: boolean;
  toggleValue?: boolean;
  onToggle?: (value: boolean) => void;
  onPress?: () => void;
  showChevron?: boolean;
  destructive?: boolean;
  disabled?: boolean;
  rightComponent?: React.ReactNode;
}

export function SettingsRow({
  icon,
  title,
  subtitle,
  value,
  isToggle,
  toggleValue,
  onToggle,
  onPress,
  showChevron = false,
  destructive = false,
  disabled = false,
  rightComponent,
}: SettingsRowProps) {
  const { theme } = useTheme();
  const motion = usePressMotion({ focusScale: 1.02 });

  const content = (
    <View style={styles.container}>
      <View
        style={[
          styles.iconContainer,
          {
            backgroundColor: destructive
              ? theme.error + "20"
              : theme.primary + "20",
          },
        ]}
      >
        <Ionicons
          name={icon}
          size={20}
          color={destructive ? theme.error : theme.primary}
        />
      </View>
      <View style={styles.content}>
        <ThemedText
          type="body"
          style={[
            styles.title,
            {
              color: destructive
                ? theme.error
                : motion.isFocused
                  ? "#FFFFFF"
                  : theme.text,
            },
          ]}
          numberOfLines={1}
        >
          {title}
        </ThemedText>
        {subtitle ? (
          <ThemedText
            type="small"
            style={[
              styles.subtitle,
              { color: motion.isFocused ? theme.primary : theme.textSecondary },
            ]}
            numberOfLines={2}
          >
            {subtitle}
          </ThemedText>
        ) : null}
      </View>
      {isToggle ? (
        <Switch
          value={toggleValue}
          onValueChange={onToggle}
          trackColor={{
            false: theme.backgroundTertiary,
            true: theme.primary,
          }}
          thumbColor="#FFFFFF"
          testID={`toggle-${title.toLowerCase().replace(/\s/g, "-")}`}
        />
      ) : null}
      {value ? (
        <ThemedText
          type="small"
          style={[
            styles.value,
            { color: motion.isFocused ? "#FFFFFF" : theme.textSecondary },
          ]}
          numberOfLines={1}
        >
          {value}
        </ThemedText>
      ) : null}
      {rightComponent ? rightComponent : null}
      {showChevron ? (
        <Ionicons
          name="chevron-forward"
          size={20}
          color={motion.isFocused ? theme.primary : theme.textSecondary}
          style={styles.chevron}
        />
      ) : null}
    </View>
  );

  if (onPress || isToggle) {
    return (
      <AnimatedPressable
        onPress={
          disabled
            ? undefined
            : onPress || (isToggle ? () => onToggle?.(!toggleValue) : undefined)
        }
        onPressIn={motion.onPressIn}
        onPressOut={motion.onPressOut}
        onFocus={motion.onFocus}
        onBlur={motion.onBlur}
        focusable={true}
        accessibilityRole="button"
        accessibilityLabel={title}
        disabled={disabled}
        style={
          [
            styles.pressable,
            {
              backgroundColor: theme.backgroundDefault,
              opacity: disabled ? 0.5 : 1,
            },
            motion.isFocused && { backgroundColor: theme.primary + "25" },
            motion.animatedStyle,
          ] as ViewStyle[]
        }
        testID={`settings-row-${title.toLowerCase().replace(/\s/g, "-")}`}
      >
        {content}
      </AnimatedPressable>
    );
  }

  return (
    <View
      style={[styles.pressable, { backgroundColor: theme.backgroundDefault }]}
    >
      {content}
    </View>
  );
}

const styles = StyleSheet.create({
  pressable: {
    borderRadius: BorderRadius.sm,
    marginBottom: Spacing.sm,
  },
  container: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.lg,
  },
  iconContainer: {
    width: 36,
    height: 36,
    borderRadius: BorderRadius.xs,
    justifyContent: "center",
    alignItems: "center",
  },
  content: {
    flex: 1,
    marginLeft: Spacing.md,
  },
  title: {
    fontWeight: "500",
  },
  subtitle: {
    marginTop: 2,
  },
  value: {
    marginRight: Spacing.sm,
  },
  chevron: {
    marginLeft: Spacing.sm,
  },
});
