import { useLocalSearchParams, useRouter } from 'expo-router';
import { goBack } from '@/utils/back';

import { EmptyState, Screen, comingSoon } from '@/components';
import { GAMES, isMinigameId, MinigameShell } from '@/features/garden/minigames';
import { useGardenStore } from '@/features/garden/store';
import { useTheme } from '@/theme';

function MinigameScreen() {
  useTheme();
  const router = useRouter();
  const { game, plotId } = useLocalSearchParams<{ game: string; plotId: string }>();
  const completeMinigame = useGardenStore((state) => state.completeMinigame);

  const Game = isMinigameId(game) ? GAMES[game] : undefined;
  if (!isMinigameId(game) || !Game || !plotId) {
    return (
      <Screen>
        <EmptyState
          title="No such minigame"
          body="This one is not built yet."
          actionLabel="Back to garden"
          onAction={() => goBack(router)}
        />
      </Screen>
    );
  }

  return <MinigameShell game={game} Game={Game} onWon={() => completeMinigame(plotId, game)} />;
}

export default comingSoon(MinigameScreen, {
  title: 'Garden',
  blurb: 'Grow a tree, keep its water, sun and soil above the line, and collect the stars it leaves on its branches every night.',
});
