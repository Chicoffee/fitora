import { useEffect, useState, type PropsWithChildren } from "react";
import {
  AccessibilityInfo,
  Animated,
  AppState,
  Platform,
  StyleSheet,
  View,
  type DimensionValue,
} from "react-native";

export type SkeletonVariant =
  "list" | "products" | "detail" | "product" | "dashboard" | "chips" | "banner";

function Block({
  width = "100%",
  height = 14,
  round = 7,
}: {
  width?: DimensionValue;
  height?: number;
  round?: number;
}) {
  return (
    <View
      style={{ width, height, borderRadius: round, backgroundColor: "#dfe9e3" }}
    />
  );
}
function Lines() {
  return (
    <View style={styles.lines}>
      <Block width="78%" />
      <Block width="95%" height={10} />
      <Block width="52%" height={10} />
    </View>
  );
}
function Card({ children }: PropsWithChildren) {
  return <View style={styles.card}>{children}</View>;
}

export function Skeleton({
  variant = "list",
  label = "Loading content",
}: {
  variant?: SkeletonVariant;
  label?: string;
}) {
  const [opacity] = useState(() => new Animated.Value(1));
  useEffect(() => {
    let active = true;
    let reduced = true;
    let foreground = AppState.currentState !== "background";
    let animation: Animated.CompositeAnimation | undefined;
    const update = () => {
      animation?.stop();
      opacity.setValue(1);
      if (!active || reduced || !foreground) return;
      const timing = (toValue: number) =>
        Animated.timing(opacity, {
          toValue,
          duration: 850,
          useNativeDriver: Platform.OS !== "web",
          isInteraction: false,
        });
      animation = Animated.loop(Animated.sequence([timing(0.45), timing(1)]));
      animation.start();
    };
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((value) => {
        if (active) {
          reduced = value;
          update();
        }
      })
      .catch(() => {});
    const motion = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      (value) => {
        reduced = value;
        update();
      },
    );
    const appState = AppState.addEventListener("change", (value) => {
      foreground = value === "active";
      update();
    });
    return () => {
      active = false;
      animation?.stop();
      motion.remove();
      appState.remove();
    };
  }, [opacity]);

  let content;
  if (variant === "chips")
    content = (
      <View style={styles.row}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={styles.flex}>
            <Block height={42} round={12} />
          </View>
        ))}
      </View>
    );
  else if (variant === "banner") content = <Block height={190} round={16} />;
  else if (variant === "products")
    content = (
      <View style={styles.grid}>
        {[0, 1, 2, 3].map((i) => (
          <View key={i} style={styles.product}>
            <Block height={200} round={12} />
            <View style={styles.productText}>
              <Lines />
              <Block width="45%" height={18} />
            </View>
          </View>
        ))}
      </View>
    );
  else if (variant === "dashboard")
    content = (
      <View style={styles.lines}>
        <View style={styles.grid}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={styles.stat}>
              <Block width="35%" height={32} />
              <Block width="80%" height={12} />
            </View>
          ))}
        </View>
        <Block width="45%" height={20} />
        {[0, 1].map((i) => (
          <Card key={i}>
            <Lines />
          </Card>
        ))}
      </View>
    );
  else if (variant === "product")
    content = (
      <View style={styles.lines}>
        <Block height={330} round={20} />
        <Block width="65%" height={24} />
        <Lines />
        <Block height={46} round={14} />
      </View>
    );
  else if (variant === "detail")
    content = (
      <View style={styles.lines}>
        <Card>
          <View style={styles.row}>
            <Block width={70} height={85} round={10} />
            <View style={styles.flex}>
              <Lines />
            </View>
          </View>
        </Card>
        {[0, 1, 2].map((i) => (
          <Card key={i}>
            <Block width="45%" height={18} />
            <Lines />
          </Card>
        ))}
      </View>
    );
  else
    content = (
      <View style={styles.lines}>
        {[0, 1, 2].map((i) => (
          <Card key={i}>
            <View style={styles.row}>
              <Block width={70} height={85} round={10} />
              <View style={styles.flex}>
                <Lines />
              </View>
            </View>
            <Block height={32} round={10} />
          </Card>
        ))}
      </View>
    );
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityState={{ busy: true }}
      aria-busy={true}
      testID={`skeleton-${variant}`}
      style={styles.container}
    >
      <Animated.View
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ opacity }}
      >
        {content}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { width: "100%", paddingVertical: 8 },
  lines: { gap: 14 },
  row: { flexDirection: "row", gap: 12, alignItems: "center" },
  flex: { flex: 1 },
  card: {
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#e4ebe7",
    gap: 18,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: 14,
  },
  product: {
    width: "48%",
    overflow: "hidden",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#e4ebe7",
  },
  productText: { padding: 12, gap: 20 },
  stat: {
    width: "48%",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#e4ebe7",
    padding: 16,
    gap: 16,
  },
});
