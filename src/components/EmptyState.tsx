import { StyleSheet, View } from 'react-native';

import { colors, spacing } from '@/theme';
import { Button } from './Button';
import { type IconName } from './Icon';
import { IconTile } from './IconTile';
import { Text } from './Text';

type Props = {
  title: string;
  body: string;
  icon?: IconName;
  /** A single character, for callers that have no icon to give. */
  glyph?: string;
  actionLabel?: string;
  onAction?: () => void;
};

export function EmptyState({ title, body, icon, glyph, actionLabel, onAction }: Props) {
  return (
    <View style={styles.root}>
      {icon || glyph ? <IconTile icon={icon} glyph={glyph} size={72} /> : null}
      <Text variant="heading" center>
        {title}
      </Text>
      <Text variant="body" color={colors.textDim} center>
        {body}
      </Text>
      {actionLabel && onAction ? <Button label={actionLabel} onPress={onAction} variant="secondary" style={styles.action} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxl, paddingHorizontal: spacing.lg },
  action: { alignSelf: 'stretch', marginTop: spacing.md },
});
