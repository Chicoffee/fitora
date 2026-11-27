import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type ComponentRef,
} from "react";
import {
  Animated,
  PanResponder,
  Pressable,
  ScrollView,
  View,
} from "react-native";

export function ProductSheet({
  height,
  topInset,
  bottomInset,
  fontScale,
  summary,
  children,
  footer,
}: {
  height: number;
  topInset: number;
  bottomInset: number;
  fontScale: number;
  summary: (expand: () => void) => ReactNode;
  children: ReactNode;
  footer: ReactNode;
}) {
  const maximum = Math.max(240, height - Math.max(topInset + 64, height * 0.2));
  const minimum = Math.min(
    maximum,
    Math.max(height * 0.28, 280 * fontScale + bottomInset),
  );
  const [animatedHeight] = useState(() => new Animated.Value(minimum));
  const current = useRef(minimum);
  const start = useRef(minimum);
  const scrollTop = useRef(0);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const [expanded, setExpanded] = useState(false);
  const openRef = useRef(false);
  useEffect(() => {
    const listener = animatedHeight.addListener(({ value }) => {
      current.current = value;
    });
    return () => animatedHeight.removeListener(listener);
  }, [animatedHeight]);
  useEffect(() => {
    animatedHeight.setValue(openRef.current ? maximum : minimum);
  }, [animatedHeight, minimum, maximum]);
  const snap = (open: boolean) => {
    openRef.current = open;
    if (!open) {
      scroll.current?.scrollTo({ y: 0, animated: false });
      scrollTop.current = 0;
    }
    setExpanded(open);
    Animated.spring(animatedHeight, {
      toValue: open ? maximum : minimum,
      useNativeDriver: false,
      damping: 28,
      stiffness: 260,
      mass: 0.8,
      overshootClamping: true,
    }).start();
  };
  // Intercept upward swipes while collapsed; once open, allow normal content
  // scrolling. A downward swipe at the top hands control back to the sheet.
  // PanResponder registers these callbacks; refs are read only during gestures.
  // eslint-disable-next-line react-hooks/refs
  const pan = PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, g) =>
      Math.abs(g.dy) > 8 &&
      Math.abs(g.dy) > Math.abs(g.dx) &&
      (!expanded || (scrollTop.current <= 0 && g.dy > 0)),
    onPanResponderGrant: () => {
      animatedHeight.stopAnimation();
      start.current = current.current;
    },
    onPanResponderMove: (_, g) =>
      animatedHeight.setValue(
        Math.max(minimum, Math.min(maximum, start.current - g.dy)),
      ),
    onPanResponderRelease: (_, g) =>
      snap(
        Math.abs(g.dy) > 35
          ? g.dy < 0
          : current.current > (minimum + maximum) / 2,
      ),
    onPanResponderTerminate: () => snap(expanded),
  });
  // The render prop attaches expand to tab onPress handlers; it never invokes it.
  // eslint-disable-next-line react-hooks/refs
  const header = summary(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
    scrollTop.current = 0;
    snap(true);
  });
  return (
    <Animated.View
      testID="product-details-sheet"
      {...pan.panHandlers}
      style={{
        position: "absolute",
        bottom: 0,
        left: 0,
        right: 0,
        height: animatedHeight,
        backgroundColor: "white",
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        overflow: "hidden",
        shadowColor: "#10251c",
        shadowOpacity: 0.15,
        shadowRadius: 16,
        elevation: 12,
      }}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          expanded ? "Collapse product details" : "Expand product details"
        }
        accessibilityHint="Swipe up or down, or tap to change the sheet height"
        accessibilityState={{ expanded }}
        onPress={() => snap(!expanded)}
        style={{ height: 28, alignItems: "center", justifyContent: "center" }}
      >
        <View
          style={{
            width: 44,
            height: 5,
            borderRadius: 4,
            backgroundColor: "#b9c6bf",
          }}
        />
      </Pressable>
      <View style={{ paddingHorizontal: 20 }}>{header}</View>
      <ScrollView
        ref={scroll}
        style={{ flex: 1 }}
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 20 }}
        scrollEnabled={expanded}
        showsVerticalScrollIndicator={false}
        bounces={false}
        accessibilityElementsHidden={!expanded}
        importantForAccessibility={expanded ? "auto" : "no-hide-descendants"}
        pointerEvents={expanded ? "auto" : "none"}
        scrollEventThrottle={16}
        onScroll={(e) => {
          scrollTop.current = e.nativeEvent.contentOffset.y;
        }}
      >
        {expanded && children}
      </ScrollView>
      <View
        style={{
          paddingHorizontal: 20,
          paddingTop: 10,
          paddingBottom: Math.max(bottomInset, 12),
          borderTopWidth: 1,
          borderTopColor: "#edf1ee",
          backgroundColor: "white",
        }}
      >
        {footer}
      </View>
    </Animated.View>
  );
}
