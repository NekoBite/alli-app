import { type ReactNode } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { colors, radius, spacing, themed } from '@/theme';
import { Divider } from './Divider';
import { Text } from './Text';

type Props = {
  visible: boolean;
  title: string;
  /** Red title, for a destructive choice ("Logout"). */
  danger?: boolean;
  children?: ReactNode;
  /** The button row under the second hairline. */
  actions?: ReactNode;
  onClose: () => void;
  /** Stops the scrim from closing the sheet while something is in flight. */
  locked?: boolean;
};

/**
 * The kit's bottom sheet: a grip, a centred title, a hairline, the content, a hairline, and a row
 * of two pill buttons.
 */
export function BottomSheet({ visible, title, danger, children, actions, onClose, locked }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.scrim} onPress={locked ? undefined : onClose} accessibilityLabel="Close" />
      <View style={[styles.sheet, { paddingBottom: insets.bottom + spacing.xl }]}>
        <View style={styles.grip} />
        <Text variant="title" center color={danger ? colors.danger : colors.text}>
          {title}
        </Text>
        <Divider />
        {children}
        {actions ? (
          <>
            <Divider />
            <View style={styles.actions}>{actions}</View>
          </>
        ) : null}
      </View>
    </Modal>
  );
}

const styles = themed(() => ({
  scrim: { flex: 1, backgroundColor: colors.scrim },
  sheet: {
    backgroundColor: colors.bgPlain,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    borderTopWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.sm,
    gap: 20,
  },
  grip: { alignSelf: 'center', width: 38, height: 3, borderRadius: 2, backgroundColor: colors.track },
  actions: { flexDirection: 'row', gap: spacing.lg },
}));
