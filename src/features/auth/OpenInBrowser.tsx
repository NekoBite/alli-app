/** In place of "Continue with Google" inside another app's browser, where Google refuses to work. */
import * as Clipboard from 'expo-clipboard';
import { View } from 'react-native';

import { Button, Text, toast } from '@/components';
import { colors, spacing, themed } from '@/theme';

import { exitUrl, goTo, type InAppBrowser, signInAddress } from './inAppBrowser';

export function OpenInBrowser({ browser, referralCode }: { browser: InAppBrowser; referralCode?: string }) {
  const address = signInAddress(referralCode);
  const exit = exitUrl(browser, address);
  const copy = () =>
    Clipboard.setStringAsync(address).then(
      () => toast('Link copied. Paste it in Chrome or Safari.', 'ok'),
      () => toast(`Open ${address} in Chrome or Safari.`),
    );
  return (
    <View style={styles.box}>
      <Text variant="caption" color={colors.textDim} center>
        {`Google sign-in does not work inside ${browser}. Use your email above, or open this page in ${exit ? 'your browser' : 'Safari: tap the menu (•••), then Open in browser'}.`}
      </Text>
      {exit ? <Button label="Open in my browser" variant="outline" onPress={() => goTo(exit)} /> : null}
      <Button label="Copy link" variant={exit ? 'ghost' : 'outline'} onPress={() => void copy()} />
    </View>
  );
}

const styles = themed(() => ({ box: { gap: spacing.sm } }));
