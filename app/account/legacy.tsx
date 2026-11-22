import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Screen, ScreenHeader, Text, toast } from '@/components';
import { canRequest, formatAmount } from '@/features/legacy/labels';
import { LegacyAccountCard } from '@/features/legacy/LegacyAccountCard';
import { LegacyConversation } from '@/features/legacy/LegacyConversation';
import { LegacyRequestForm } from '@/features/legacy/LegacyRequestForm';
import { WhatMoves } from '@/features/legacy/WhatMoves';
import { legacyApi, type LegacyStatus } from '@/services/api/legacy';
import { colors, spacing, themed, useTheme } from '@/theme';

/**
 * Account › Old AURA RUN account: the old account already moved, the one with this email waiting to be moved, the
 * request to the ALLI team and its conversation, or the form to start one.
 */
export default function LegacyAccountScreen() {
  useTheme();
  const [status, setStatus] = useState<LegacyStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);

  const loaded = useCallback((s: LegacyStatus) => {
    setStatus(s);
    setError(null);
    if (s.request?.unread) void legacyApi.markRead().catch(() => undefined);
  }, []);
  useEffect(() => {
    let live = true;
    legacyApi.status().then(
      (s) => live && loaded(s),
      (e: Error) => live && setError(e.message),
    );
    return () => {
      live = false;
    };
  }, [loaded]);
  const load = () => {
    legacyApi.status().then(loaded, (e: Error) => setError(e.message));
  };

  const claim = async () => {
    setBusy(true);
    try {
      const s = await legacyApi.claim();
      setStatus(s);
      toast(s.claimed ? `Moved: ${formatAmount(s.claimed.alli)} ALLI, ${formatAmount(s.claimed.usdt, 6)} USDT` : 'Sent to our team to check');
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <ScreenHeader title="Old AURA RUN account" back />
      <View style={styles.stack}>
        {error ? (
          <Card tone="warn" style={styles.gap}>
            <Text variant="body">{error}</Text>
            <Button label="Try again" variant="secondary" size="sm" onPress={load} />
          </Card>
        ) : null}

        {status?.claimed ? (
          <>
            <Text variant="body" color={colors.textDim}>
              Your old AURA RUN account was moved here on {status.claimed.movedAt.slice(0, 10)}: your team and your shoe. Old
              AURA RUN balances (ALLI and USDT) and the old wallet do not move; use your ALLI Run wallet.
            </Text>
            <LegacyAccountCard account={status.claimed} title="Moved from AURA RUN" />
          </>
        ) : null}

        {!status?.claimed && status?.match ? (
          <>
            <Text variant="body" color={colors.textDim}>
              This AURA RUN account has the same email as yours.
              {status.match.movesNow ? ' Move it here now.' : ' Our team checks it before moving it.'}
            </Text>
            <LegacyAccountCard account={status.match} title="Found on AURA RUN" />
            <WhatMoves freeMembershipDays={status.match.freeMembershipDays} />
            <Button label={status.match.movesNow ? 'Move it to this account' : 'Yes, this is mine'} loading={busy} onPress={() => void claim()} />
          </>
        ) : null}

        {status?.request ? <LegacyConversation request={status.request} onChange={setStatus} /> : null}

        {status && canRequest(status) && !status.match ? (
          asking ? (
            <LegacyRequestForm
              onDone={(s) => {
                setStatus(s);
                setAsking(false);
                toast('Sent to the ALLI team');
              }}
            />
          ) : (
            <Card style={styles.gap}>
              <Text variant="bodyStrong">Had an AURA RUN account under another email?</Text>
              <Text variant="body" color={colors.textDim}>
                Even one that was made up or never had an inbox. Tell us what you remember and our team will find it and
                move your team and your shoe here.
              </Text>
              <WhatMoves />
              <Button label="Ask the ALLI team to find it" onPress={() => setAsking(true)} />
            </Card>
          )
        ) : null}
      </View>
    </Screen>
  );
}

const styles = themed(() => ({
  stack: { gap: spacing.xl },
  gap: { gap: spacing.md },
}));
