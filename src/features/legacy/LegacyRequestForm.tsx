import { useState } from 'react';
import { View } from 'react-native';

import { Button, Field, Text } from '@/components';
import { legacyApi, type LegacyStatus } from '@/services/api/legacy';
import { colors, spacing, themed, useTheme } from '@/theme';

const EMAIL_RE = /^[^\s@]+@[^\s@]+$/;
const WALLET_RE = /^0x[0-9a-fA-F]{40}$/;

/**
 * "I used a different email on AURA RUN": what the member remembers, for staff to find the old account. Many old
 * emails had no inbox, so the contact (phone or LINE) is how staff reach them; replies also come to their new email.
 */
export function LegacyRequestForm({ onDone, submitLabel = 'Send to the ALLI team' }: { onDone: (status: LegacyStatus) => void; submitLabel?: string }) {
  useTheme();
  const [oldEmail, setOldEmail] = useState('');
  const [oldWallet, setOldWallet] = useState('');
  const [oldSponsor, setOldSponsor] = useState('');
  const [contact, setContact] = useState('');
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const emailBad = oldEmail.trim() !== '' && !EMAIL_RE.test(oldEmail.trim());
  const walletBad = oldWallet.trim() !== '' && !WALLET_RE.test(oldWallet.trim());
  const ready = (oldEmail.trim() || oldWallet.trim()) && contact.trim() && !emailBad && !walletBad;

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      const status = await legacyApi.createRequest({
        oldEmail: oldEmail.trim() || undefined,
        oldWallet: oldWallet.trim() || undefined,
        oldSponsor: oldSponsor.trim() || undefined,
        contact: contact.trim(),
        details: details.trim() || undefined,
      });
      onDone(status);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.stack}>
      <Field
        label="Email you used on AURA RUN"
        icon="message"
        value={oldEmail}
        onChangeText={setOldEmail}
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        placeholder="even if it was made up"
        error={emailBad ? 'That does not look like an email address' : null}
      />
      <Field
        label="Your AURA RUN wallet address, to help us find you (optional)"
        icon="wallet"
        value={oldWallet}
        onChangeText={setOldWallet}
        autoCapitalize="none"
        autoCorrect={false}
        mono
        placeholder="0x…"
        error={walletBad ? 'A wallet address is 0x followed by 40 letters and numbers' : null}
      />
      <Field
        label="Who invited you to AURA RUN (optional)"
        icon="users"
        value={oldSponsor}
        onChangeText={setOldSponsor}
        autoCapitalize="none"
        autoCorrect={false}
        placeholder="their email or name"
      />
      <Field
        label="Phone or LINE ID"
        icon="message"
        value={contact}
        onChangeText={setContact}
        autoCorrect={false}
        placeholder="so our team can reach you"
      />
      <Field
        label="Anything else that shows it is yours (optional)"
        icon="document"
        value={details}
        onChangeText={setDetails}
        multiline
        placeholder="Your shoe, roughly how much ALLI you had, when you joined"
        style={styles.multi}
      />
      <Text variant="caption" color={colors.textDim}>
        Our team checks every request. They may ask for a photo of your ID or a screenshot of your old account before
        moving your team and your shoe. Old balances and the old wallet do not move. You will see their questions here and
        by email.
      </Text>
      {error ? (
        <Text variant="caption" color={colors.danger}>
          {error}
        </Text>
      ) : null}
      <Button label={submitLabel} loading={busy} disabled={!ready} onPress={() => void send()} />
    </View>
  );
}

const styles = themed(() => ({
  stack: { gap: spacing.lg },
  multi: { minHeight: 72, textAlignVertical: 'top' },
}));
