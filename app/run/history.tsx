import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import { EmptyState, Screen, ScreenHeader } from '@/components';
import { useRunStore } from '@/features/run/store';
import { RunList } from '@/features/run/ui/RunList';
import { useTheme } from '@/theme';

/**
 * History, after the kit's: every recorded run, newest first, grouped by day. Runs are the
 * server's ledger of what was paid, so unlike the kit's list there is nothing to delete here.
 */
export default function HistoryScreen() {
  useTheme();
  const router = useRouter();
  const { history, refresh, loading } = useRunStore();

  useEffect(() => {
    void refresh();
  }, [refresh]);

  return (
    <Screen onRefresh={refresh} refreshing={loading}>
      <ScreenHeader title="History" back />
      {history.length === 0 ? (
        <EmptyState
          icon="history"
          title="No runs yet"
          body="Each finished run is listed here with its steps, time, stars and distance."
          actionLabel="Start a run"
          onAction={() => router.replace('/(tabs)/run')}
        />
      ) : (
        <RunList runs={history} />
      )}
    </Screen>
  );
}
