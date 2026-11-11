import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { BottomSheet, Button, Icon, Radio, Screen, ScreenHeader, Text } from '@/components';
import { THEME_OPTIONS, useSettingsStore, type ThemePreference } from '@/features/settings/store';
import { colors, spacing, themed, useTheme } from '@/theme';

/**
 * App appearance, after the kit's settings page: one row that names the theme in force and opens
 * the "Choose theme" sheet. The choice is applied when OK is pressed, as the kit's is.
 */
export default function AppearanceScreen() {
  const { scheme } = useTheme();
  const preference = useSettingsStore((s) => s.themePreference);
  const setPreference = useSettingsStore((s) => s.setThemePreference);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<ThemePreference>(preference);

  const label = THEME_OPTIONS.find((o) => o.value === preference)?.label ?? '';

  return (
    <Screen plain>
      <ScreenHeader title="App Appearance" back />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Theme: ${label}`}
        onPress={() => {
          setDraft(preference);
          setOpen(true);
        }}
        style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}
      >
        <Text variant="heading" style={styles.flex}>
          Theme
        </Text>
        <Text variant="bodyStrong">{label}</Text>
        <Icon name="chevronRight" size={24} />
      </Pressable>
      <Text variant="caption" color={colors.textFaint}>
        {preference === 'system'
          ? `Following your phone, which is in ${scheme} mode now.`
          : 'Choose System default to follow your phone, including at night.'}
      </Text>

      <BottomSheet
        visible={open}
        title="Choose Theme"
        onClose={() => setOpen(false)}
        actions={
          <>
            <Button label="Cancel" variant="secondary" onPress={() => setOpen(false)} style={styles.flex} />
            <Button
              label="OK"
              onPress={() => {
                setPreference(draft);
                setOpen(false);
              }}
              style={styles.flex}
            />
          </>
        }
      >
        <View style={styles.options} accessibilityRole="radiogroup">
          {THEME_OPTIONS.map((option) => (
            <Radio key={option.value} label={option.label} selected={draft === option.value} onPress={() => setDraft(option.value)} />
          ))}
        </View>
      </BottomSheet>
    </Screen>
  );
}

const styles = themed(() => ({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  options: { gap: spacing.xl },
}));
