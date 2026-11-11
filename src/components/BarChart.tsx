import { Pressable, View } from 'react-native';

import { colors, radius, spacing, themed } from '@/theme';
import { Text } from './Text';

export type Bar = { key: string; label: string; value: number };

type Props = {
  bars: readonly Bar[];
  /** Index of the bar drawn at full strength with its value in a bubble. */
  selected: number;
  onSelect?: (index: number) => void;
  /** Top of the scale. Defaults to the tallest bar. */
  max?: number;
  /** How a value reads in the bubble and on the scale. */
  format?: (value: number) => string;
  /** Unit under the value in the bubble ("steps"). */
  unit?: string;
  height?: number;
  /** Draw the kit's scale down the left side. */
  axis?: boolean;
};

const short = (value: number) => (value >= 1000 ? `${Math.round(value / 100) / 10}k` : String(Math.round(value)));

/**
 * The kit's bar chart (Report › Statistics): round-topped bars, the chosen one at full strength
 * with its figure in a ring above it, the rest held back.
 */
export function BarChart({ bars, selected, onSelect, max, format = short, unit, height = 180, axis }: Props) {
  // An all-zero week still needs a scale to draw against.
  const top = Math.max(4, max ?? 0, ...bars.map((b) => b.value));
  const marks = [1, 0.75, 0.5, 0.25];
  return (
    <View style={styles.root}>
      {axis ? (
        <View style={[styles.axis, { height }]}>
          {marks.map((m) => (
            <Text key={m} variant="label" color={colors.textFaint}>
              {short(top * m)}
            </Text>
          ))}
        </View>
      ) : null}
      <View style={styles.plot}>
        <View style={[styles.bars, { height }]}>
          {bars.map((bar, i) => {
            const active = i === selected;
            const h = Math.max(6, (bar.value / top) * (height - 44));
            return (
              <Pressable
                key={bar.key}
                style={styles.col}
                disabled={!onSelect}
                onPress={() => onSelect?.(i)}
                accessibilityRole="button"
                accessibilityLabel={`${bar.label}: ${format(bar.value)}${unit ? ` ${unit}` : ''}`}
                accessibilityState={{ selected: active }}
              >
                {active ? (
                  <View style={styles.bubble}>
                    <Text variant="label" numberOfLines={1} style={styles.bubbleText}>
                      {format(bar.value)}
                    </Text>
                  </View>
                ) : null}
                <View style={[styles.bar, { height: h }, active ? styles.barActive : styles.barIdle]} />
              </Pressable>
            );
          })}
        </View>
        <View style={styles.labels}>
          {bars.map((bar, i) => (
            <Text key={bar.key} variant="label" color={i === selected ? colors.accent : colors.textDim} style={styles.label}>
              {bar.label}
            </Text>
          ))}
        </View>
      </View>
    </View>
  );
}

const styles = themed(() => ({
  root: { flexDirection: 'row', gap: spacing.sm },
  axis: { justifyContent: 'space-between', paddingTop: 36, paddingBottom: 2 },
  plot: { flex: 1, gap: spacing.sm },
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  col: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: '100%' },
  bar: { width: '100%', maxWidth: 34, borderTopLeftRadius: radius.pill, borderTopRightRadius: radius.pill },
  barActive: { backgroundColor: colors.primary },
  barIdle: { backgroundColor: colors.primary, opacity: 0.45 },
  bubble: {
    minWidth: 40,
    height: 36,
    paddingHorizontal: 4,
    borderRadius: 18,
    borderWidth: 3,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  bubbleText: { fontSize: 10, lineHeight: 14 },
  labels: { flexDirection: 'row', gap: spacing.sm },
  label: { flex: 1, textAlign: 'center' },
}));
