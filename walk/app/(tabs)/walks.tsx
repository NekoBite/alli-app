import { useRouter } from 'expo-router';

import { useTheme } from '@/theme';

import { useWalkStore } from '../../src/store';
import { EmptyState, Screen, ScreenHeader } from '../../src/ui';
import { WalkList } from '../../src/WalkList';

export default function WalksScreen() {
  useTheme();
  const router = useRouter();
  const walks = useWalkStore((s) => s.walks);
  return (
    <Screen inTabs>
      <ScreenHeader title="Walks" />
      {walks.length === 0 ? (
        <EmptyState icon="run" title="No walks yet" body="Each walk you finish is kept here, with its route." actionLabel="Record a walk" onAction={() => router.push('/record')} />
      ) : (
        <WalkList walks={walks} />
      )}
    </Screen>
  );
}
