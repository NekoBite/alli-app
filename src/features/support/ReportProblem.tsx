/**
 * "Report a problem": a small button on every screen of a signed-in member on the live app. It sends what they write,
 * an optional screenshot, the screen they are on and what had just failed (back office, Issue reports).
 */
import Constants from 'expo-constants';
import { usePathname, useSegments } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BottomSheet, Button, Field, Icon, Text, toast } from '@/components';
import { isAllirun } from '@/config/env';
import { sendIssue } from '@/services/api/issues';
import { recentErrors } from '@/services/recentErrors';
import { colors, spacing, themed } from '@/theme';

import { pickScreenshot } from './pickScreenshot';

/** Where the button would be in the way: during a run, in a game, and in the steps right after sign-in. */
const hidden = (path: string) => /^\/(run\/active|onboarding|garden\/minigame|account\/set-password)/.test(path);

const device = () =>
  Platform.OS === 'web' ? (typeof navigator === 'undefined' ? '' : navigator.userAgent) : `${Platform.OS} ${Platform.Version}`;

export function ReportProblem() {
  const path = usePathname();
  const inTabs = useSegments()[0] === '(tabs)';
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState(false);
  // The screen they were on when they pressed the button, even if the app moves them while they type.
  const [screen, setScreen] = useState('/');
  const [message, setMessage] = useState('');
  const [screenshot, setScreenshot] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isAllirun || (!open && hidden(path))) return null;

  const attach = async () => {
    try {
      const picked = await pickScreenshot();
      if (picked) setScreenshot(picked);
    } catch {
      setError('That picture could not be read. Try another one.');
    }
  };

  const send = async () => {
    setSending(true);
    setError(null);
    try {
      await sendIssue({
        message: message.trim(),
        screen,
        platform: Platform.OS,
        version: Constants.expoConfig?.version,
        device: device(),
        recentErrors: recentErrors(),
        screenshot: screenshot ?? undefined,
      });
      setOpen(false);
      setMessage('');
      setScreenshot(null);
      toast('Report sent. We will reply in your notifications.', 'ok');
    } catch (e) {
      // What they wrote stays in the box, to send again.
      setError(e instanceof Error ? e.message : 'The report could not be sent.');
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Report a problem"
        onPress={() => {
          setScreen(path);
          setError(null);
          setOpen(true);
        }}
        style={[styles.button, { bottom: insets.bottom + (inTabs ? 76 : 16) }]}
      >
        <Icon name="bug" size={20} color={colors.accent} />
      </Pressable>
      <BottomSheet
        visible={open}
        title="Report a problem"
        onClose={() => setOpen(false)}
        locked={sending}
        avoidKeyboard
        actions={
          <>
            <Button label="Cancel" variant="secondary" onPress={() => setOpen(false)} disabled={sending} style={styles.action} />
            <Button label="Send" onPress={send} loading={sending} disabled={message.trim().length < 5} style={styles.action} />
          </>
        }
      >
        <Field
          label="What went wrong on this screen?"
          value={message}
          onChangeText={setMessage}
          placeholder="What did you do, and what did you see?"
          multiline
          maxLength={2000}
          style={styles.input}
          error={error}
        />
        <View style={styles.attach}>
          <Button
            label={screenshot ? 'Remove screenshot' : 'Add a screenshot'}
            variant="outline"
            size="sm"
            onPress={screenshot ? () => setScreenshot(null) : attach}
            disabled={sending}
          />
          <Text variant="caption" color={colors.textFaint}>
            We also send the screen you are on, your device and any recent app errors.
          </Text>
        </View>
      </BottomSheet>
    </>
  );
}

const styles = themed(() => ({
  button: {
    position: 'absolute',
    right: spacing.md,
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    opacity: 0.92,
  },
  action: { flex: 1 },
  input: { minHeight: 96, textAlignVertical: 'top' },
  attach: { gap: spacing.sm },
}));
