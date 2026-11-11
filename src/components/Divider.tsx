import { View } from 'react-native';

import { colors, spacing, themed } from '@/theme';
import { Text } from './Text';

/** The kit's hairline, optionally split by a word ("or"). */
export function Divider({ label }: { label?: string }) {
  if (!label) return <View style={styles.line} />;
  return (
    <View style={styles.row}>
      <View style={[styles.line, styles.flex]} />
      <Text variant="body" color={colors.textDim}>
        {label}
      </Text>
      <View style={[styles.line, styles.flex]} />
    </View>
  );
}

const styles = themed(() => ({
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg },
  line: { height: 1, backgroundColor: colors.border },
  flex: { flex: 1 },
}));
