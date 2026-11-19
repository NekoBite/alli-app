import { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';

import { Card, EmptyState, Icon, Screen, ScreenHeader, Text } from '@/components';
import { cycleAmount, cycleEntryTitle, isTeamGift, type RunCycleEntry } from '@/features/run/cycleHistory';
import { useRunStore } from '@/features/run/store';
import { runApi } from '@/services/api';
import { colors, radius, spacing, themed, useTheme } from '@/theme';

/**
 * Run cycle history: free cycles, runs started, and cycles the ALLI Run team added or removed, with
 * the note they wrote. Bought cycles are in the USDT balance history instead.
 */
export default function RunCycleHistoryScreen() {
  useTheme();
  const runsLeft = useRunStore((s) => s.entitlement.runsLeft);
  const refreshRun = useRunStore((s) => s.refresh);
  // No history on this back end: an empty list, not a spinner.
  const [rows, setRows] = useState<RunCycleEntry[] | null>(runApi.getCycleHistory ? null : []);
  const [error, setError] = useState<string>();
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    const get = runApi.getCycleHistory;
    if (!get) return;
    try {
      const next = await get();
      setRows(next);
      setError(undefined);
    } catch (e) {
      setError((e as Error).message);
    }
    void refreshRun();
  }, [refreshRun]);

  useEffect(() => {
    let live = true;
    runApi
      .getCycleHistory?.()
      .then((next) => {
        if (!live) return;
        setRows(next);
        setError(undefined);
      })
      .catch((e: Error) => live && setError(e.message));
    void refreshRun();
    return () => {
      live = false;
    };
  }, [refreshRun]);

  const pull = () => {
    setLoading(true);
    void load().finally(() => setLoading(false));
  };

  return (
    <Screen onRefresh={pull} refreshing={loading}>
      <ScreenHeader eyebrow="Run balance" title="Run cycle history" back />

      <Card tone="hero" style={styles.total}>
        <Text variant="label" color={colors.textFaint}>
          Run cycles now
        </Text>
        <Text style={styles.big}>{runsLeft}</Text>
        <Text variant="caption" color={colors.textDim}>
          Each star reward you earn on a run uses one.
        </Text>
      </Card>

      {error ? (
        <Text variant="caption" color={colors.danger} style={styles.gap}>
          {error}
        </Text>
      ) : null}

      {rows && rows.length === 0 ? (
        <EmptyState icon="history" title="Nothing yet" body="Free run cycles, cycles your runs used for stars, and cycles from the ALLI Run team show up here." />
      ) : (
        <Card style={styles.list}>
          {(rows ?? []).map((e, i) => {
            const gift = isTeamGift(e);
            return (
              <View key={e.id} style={[styles.row, i > 0 && styles.divider]}>
                <View style={[styles.icon, gift && styles.iconGift]}>
                  <Icon
                    name={e.kind === 'run' ? 'play' : e.kind === 'reward' ? 'star' : e.amount >= 0 ? 'ticketStar' : 'warning'}
                    size={18}
                    color={gift ? colors.onPrimary : colors.accent}
                  />
                </View>
                <View style={styles.flex}>
                  <Text variant="bodyStrong">{cycleEntryTitle(e)}</Text>
                  {e.note ? (
                    <Text variant="caption" color={colors.accent} style={styles.note}>
                      “{e.note}”
                    </Text>
                  ) : null}
                  <Text variant="label" color={colors.textFaint}>
                    {new Date(e.createdAt).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })} · {e.balanceAfter} after
                  </Text>
                </View>
                <Text variant="bodyStrong" color={e.amount >= 0 ? colors.ok : colors.textDim}>
                  {cycleAmount(e.amount)}
                </Text>
              </View>
            );
          })}
        </Card>
      )}

      <Text variant="caption" color={colors.textFaint} style={styles.gap}>
        Run cycles you buy, with a membership or as extra runs, are in your USDT balance history.
      </Text>
    </Screen>
  );
}

const styles = themed(() => ({
  flex: { flex: 1 },
  gap: { marginTop: spacing.md },
  total: { gap: 2, marginBottom: spacing.lg },
  big: { fontSize: 40, lineHeight: 46, fontWeight: '700', color: colors.text },
  list: { paddingVertical: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.md },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  icon: { width: 36, height: 36, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.primarySoft },
  iconGift: { backgroundColor: colors.primary },
  note: { marginVertical: 2 },
}));
