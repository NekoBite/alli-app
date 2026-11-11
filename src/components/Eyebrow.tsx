import { colors } from '@/theme';
import { Text } from './Text';

type Props = {
  label: string;
  color?: string;
};

/** A short coloured line over a title or a group. */
export function Eyebrow({ label, color = colors.accent }: Props) {
  return (
    <Text variant="eyebrow" color={color} numberOfLines={1}>
      {label}
    </Text>
  );
}
