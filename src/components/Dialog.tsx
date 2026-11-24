import { type ReactNode } from 'react';
import { Modal, Pressable, View } from 'react-native';

import { colors, radius, spacing, themed } from '@/theme';
import { Burst } from './Burst';
import { Button } from './Button';
import { type IconName } from './Icon';
import { Text } from './Text';

type Action = { label: string; onPress: () => void; loading?: boolean };

type Props = {
  visible: boolean;
  /** The icon in the brand disc at the top. */
  icon?: IconName;
  /** Replaces the disc: a badge, a trophy. */
  art?: ReactNode;
  title: string;
  body?: string;
  primary: Action;
  /** A third, outlined action between the two (for example "Invite friends"). */
  extra?: Action;
  secondary?: Action;
  onClose: () => void;
};

/**
 * The kit's centred dialog: a brand disc, a title, a line or two, then a filled pill over a soft
 * one. Permission requests, "level up", sign-out.
 */
export function Dialog({ visible, icon, art, title, body, primary, extra, secondary, onClose }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.center}>
        <Pressable style={styles.scrim} onPress={onClose} accessibilityLabel="Close" />
        <View style={styles.card} accessibilityViewIsModal>
          {art ?? (icon ? <Burst icon={icon} /> : null)}
          <View style={styles.text}>
            <Text variant="title" center>
              {title}
            </Text>
            {body ? (
              <Text variant="body" center color={colors.textDim}>
                {body}
              </Text>
            ) : null}
          </View>
          <View style={styles.actions}>
            <Button label={primary.label} onPress={primary.onPress} loading={primary.loading} />
            {extra ? <Button label={extra.label} variant="outline" onPress={extra.onPress} loading={extra.loading} /> : null}
            {secondary ? <Button label={secondary.label} variant="secondary" onPress={secondary.onPress} /> : null}
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = themed(() => ({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xxl },
  scrim: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: colors.scrim },
  card: {
    width: '100%',
    maxWidth: 340,
    alignItems: 'center',
    gap: spacing.xl,
    backgroundColor: colors.modal,
    borderRadius: radius.xl,
    paddingTop: spacing.xxl,
    paddingHorizontal: spacing.xxl,
    paddingBottom: spacing.xxl,
  },
  text: { gap: spacing.sm, alignSelf: 'stretch' },
  actions: { alignSelf: 'stretch', gap: spacing.md },
}));
