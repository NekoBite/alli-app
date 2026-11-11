import { StyleSheet, View } from 'react-native';

import { colors, spacing } from '@/theme';
import { BottomSheet } from './BottomSheet';
import { Button } from './Button';
import { Divider } from './Divider';
import { Row } from './Row';
import { Text } from './Text';

type Line = { label: string; value: string; color?: string };

type Props = {
  visible: boolean;
  title: string;
  /** "BEP-20 transfer", "Wallet signature". */
  eyebrow?: string;
  lines: readonly Line[];
  total?: Line;
  note?: string;
  confirmLabel: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
};

/**
 * The wallet signature sheet: what is about to be signed, in full, before it is. Every purchase
 * and transfer goes through one (run packs, seeds, checkout, send).
 */
export function ConfirmSheet({
  visible,
  title,
  eyebrow = 'Wallet signature',
  lines,
  total,
  note,
  confirmLabel,
  busy,
  onConfirm,
  onCancel,
}: Props) {
  return (
    <BottomSheet
      visible={visible}
      title={title}
      onClose={onCancel}
      locked={busy}
      actions={
        <>
          <Button label="Cancel" variant="secondary" onPress={onCancel} disabled={busy} style={styles.flex} />
          <Button label={confirmLabel} onPress={onConfirm} loading={busy} style={styles.flex} />
        </>
      }
    >
      <View>
        <Text variant="label" color={colors.textFaint} center style={styles.eyebrow}>
          {eyebrow}
        </Text>
        {lines.map((l) => (
          <Row key={l.label} label={l.label} value={l.value} valueColor={l.color} />
        ))}
        {total ? (
          <View style={styles.total}>
            <Divider />
            <Row label={total.label} value={total.value} valueColor={total.color} emphasis />
          </View>
        ) : null}
        {note ? (
          <Text variant="caption" color={colors.textFaint} style={styles.note}>
            {note}
          </Text>
        ) : null}
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  eyebrow: { marginTop: -spacing.sm, marginBottom: spacing.sm },
  total: { marginTop: spacing.sm, gap: spacing.sm },
  note: { marginTop: spacing.sm },
});
