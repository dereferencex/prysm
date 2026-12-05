import { useCallback, useState } from "react";
import {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

interface PressMotionOptions {
  focusScale?: number;
  pressScale?: number;
}

const PRESS_SPRING = {
  damping: 18,
  mass: 0.35,
  stiffness: 220,
  overshootClamping: true,
};

export function usePressMotion({
  focusScale = 1.025,
  pressScale = 0.98,
}: PressMotionOptions = {}) {
  const reducedMotion = useReducedMotion();
  const [isFocused, setIsFocused] = useState(false);
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
  }));

  const animateScale = useCallback(
    (value: number) => {
      scale.set(reducedMotion ? 1 : withSpring(value, PRESS_SPRING));
    },
    [reducedMotion, scale],
  );

  const onFocus = useCallback(() => {
    setIsFocused(true);
    animateScale(focusScale);
  }, [animateScale, focusScale]);

  const onBlur = useCallback(() => {
    setIsFocused(false);
    animateScale(1);
  }, [animateScale]);

  const onPressIn = useCallback(() => {
    animateScale(pressScale);
  }, [animateScale, pressScale]);

  const onPressOut = useCallback(() => {
    animateScale(isFocused ? focusScale : 1);
  }, [animateScale, focusScale, isFocused]);

  return { isFocused, animatedStyle, onFocus, onBlur, onPressIn, onPressOut };
}
