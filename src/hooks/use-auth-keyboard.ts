import type { ComponentRef } from "react";
import { useCallback, useEffect, useRef } from "react";
import {
  Keyboard,
  ScrollView,
  View,
  type NativeSyntheticEvent,
  type NativeScrollEvent,
} from "react-native";

export function useAuthKeyboard() {
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const viewport = useRef<ComponentRef<typeof View>>(null);
  const focused = useRef<ComponentRef<typeof View> | null>(null);
  const offset = useRef(0);
  const keyboardTop = useRef<number | null>(null);
  const frame = useRef<number | null>(null);
  const reveal = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const field = focused.current;
      if (!field || !viewport.current) return;
      viewport.current.measureInWindow((_x, top, _width, height) => {
        field.measureInWindow((_fx, y, _fw, fieldHeight) => {
          if (focused.current !== field || !scroll.current) return;
          const bottom =
            Math.min(top + height, keyboardTop.current ?? Infinity) - 20;
          const delta =
            y + fieldHeight > bottom
              ? y + fieldHeight - bottom
              : y < top + 12
                ? y - top - 12
                : 0;
          if (delta)
            scroll.current.scrollTo({
              y: Math.max(0, offset.current + delta),
              animated: true,
            });
        });
      });
    });
  }, []);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", (event) => {
      keyboardTop.current = event.endCoordinates.screenY;
      reveal();
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => {
      keyboardTop.current = null;
      focused.current = null;
    });
    return () => {
      show.remove();
      hide.remove();
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    };
  }, [reveal]);
  return {
    scroll,
    viewport,
    onScroll: (event: NativeSyntheticEvent<NativeScrollEvent>) => {
      offset.current = event.nativeEvent.contentOffset.y;
    },
    reveal,
    focus: (field: ComponentRef<typeof View>) => {
      focused.current = field;
      reveal();
    },
  };
}
