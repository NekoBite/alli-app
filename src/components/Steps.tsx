import { View } from 'react-native';

import { colors, spacing, themed } from '@/theme';
import { Icon } from './Icon';
import { Text } from './Text';

export type StepItem = {
  title: string;
  detail?: string;
  /** Right-aligned note ("09:41", "today"). */
  note?: string;
};

type Props = {
  steps: readonly StepItem[];
  /** Index of the step in progress; everything before it is done. */
  current: number;
};

/**
 * Numbered-circle stepper (order tracking, card pairing): done steps get a green tick, the
 * current one a green ring and title, the rest stay faint.
 */
export function Steps({ steps, current }: Props) {
  return (
    <View style={styles.root}>
      {steps.map((step, i) => {
        const done = i < current;
        const active = i === current;
        return (
          <View key={step.title} style={styles.row}>
            {done ? (
              <View style={[styles.circle, styles.done]}>
                <Icon name="check" size={16} color={colors.onPrimary} />
              </View>
            ) : (
              <View style={[styles.circle, styles.ring, active && styles.ringActive]}>
                <Text variant="dataStrong" color={active ? colors.accent : colors.textFaint}>
                  {i + 1}
                </Text>
              </View>
            )}
            <View style={styles.stack}>
              <Text variant="bodyStrong" color={active ? colors.accent : done ? colors.text : colors.textDim}>
                {step.title}
              </Text>
              {step.detail ? (
                <Text variant="caption" color={colors.textFaint} style={styles.detail}>
                  {step.detail}
                </Text>
              ) : null}
            </View>
            {step.note ? (
              <Text variant="label" color={colors.textFaint}>
                {step.note}
              </Text>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

const styles = themed(() => ({
  root: { gap: spacing.md },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  circle: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  done: { backgroundColor: colors.primary },
  ring: { borderWidth: 1.5, borderColor: colors.borderStrong },
  ringActive: { borderColor: colors.primary },
  stack: { flex: 1 },
  detail: { marginTop: -2 },
}));
