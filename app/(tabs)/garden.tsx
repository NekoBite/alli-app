import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, ScrollView, useWindowDimensions, View, type ViewToken } from 'react-native';

import { Button, Card, EmptyState, InviteBanner, Pill, Screen, ScreenHeader, Text } from '@/components';
import { groveTitle, rainLabel } from '@/features/garden/orchard/rules';
import { useOrchardStore } from '@/features/garden/orchard/store';
import type { Grove, Orchard } from '@/features/garden/orchard/types';
import { GrovePage } from '@/features/garden/orchard/ui';
import { useYouGet } from '@/features/referrals/ui';
import { colors, spacing, themed, useTheme } from '@/theme';

type Page = { key: string; grove?: Grove };

const VIEWABILITY = { itemVisiblePercentThreshold: 60 };

/**
 * The Garden: ALLI's staking, drawn as an orchard (docs/garden-staking-design.md). One page per grove, swiped sideways,
 * then a last page to plant more. Fruit hang on the trees with their amounts hidden until picked.
 */
export default function GardenScreen() {
  useTheme();
  const router = useRouter();
  const youGetGarden = useYouGet('garden');
  const { width } = useWindowDimensions();
  const { orchard, refresh, loading, error } = useOrchardStore();
  const [index, setIndex] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh]),
  );
  // Fruit ripen on the hour: look again once a minute, so a green fruit is seen to ripen.
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(Date.now());
      void refresh();
    }, 60_000);
    return () => clearInterval(timer);
  }, [refresh]);

  const active = useMemo(() => (orchard?.groves ?? []).filter((g) => g.status === 'active'), [orchard]);
  const pending = useMemo(() => (orchard?.groves ?? []).filter((g) => g.status === 'pending_approval'), [orchard]);
  const pages = useMemo<Page[]>(() => [...active.map((grove) => ({ key: grove.id, grove })), { key: 'plant' }], [active]);
  const ripeTotal = active.reduce((n, g) => n + g.fruit.ripe, 0);

  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: ViewToken[] }) => {
    const first = viewableItems[0];
    if (first && typeof first.index === 'number') setIndex(first.index);
  }, []);

  if (!orchard) {
    return (
      <Screen inTabs>
        <ScreenHeader eyebrow="Stake to earn" title="Garden" />
        {error ? <EmptyState title="The Garden could not load" body={error} actionLabel="Try again" onAction={() => void refresh()} /> : <Text variant="body" color={colors.textDim}>{loading ? 'Loading your orchard…' : ''}</Text>}
      </Screen>
    );
  }

  if (!orchard.enabled && active.length === 0 && pending.length === 0) {
    return (
      <Screen inTabs>
        <ScreenHeader eyebrow="Stake to earn" title="Garden" right={<Pill label="Coming soon" color={colors.accent} filled />} />
        <Card style={styles.soon}>
          <Text variant="title" center>The Garden is almost ready</Text>
          <Text variant="body" color={colors.textDim} center>
            Plant a tree and every ALLI APP sale sends a share of its profit to its owners, as fruit you pick. We will tell you the moment it opens.
          </Text>
        </Card>
      </Screen>
    );
  }

  return (
    <Screen inTabs scroll={false} style={styles.screen}>
      <View style={styles.top}>
        <ScreenHeader eyebrow="Stake to earn" title="Garden" right={<Button label="Statement" variant="secondary" size="sm" onPress={() => router.push('/garden/statement')} />} />
        <InviteBanner title="Invite gardeners" subtitle={youGetGarden} href="/referrals/garden" />
      </View>
      <View style={styles.header}>
        <Text variant="caption" color={colors.textDim}>
          {active.length} {active.length === 1 ? 'grove' : 'groves'} · {ripeTotal} ripe
        </Text>
        <Pill label={rainLabel(orchard.rain.ratio)} color={orchard.rain.ratio > 0 ? colors.ok : colors.textDim} />
      </View>
      {error ? (
        <Text variant="caption" color={colors.danger} style={styles.error}>
          {error}
        </Text>
      ) : null}

      <FlatList
        data={pages}
        keyExtractor={(page) => page.key}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        onViewableItemsChanged={onViewableItemsChanged}
        viewabilityConfig={VIEWABILITY}
        renderItem={({ item }) =>
          item.grove ? <GrovePage grove={item.grove} width={width} now={now} /> : <PlantPage orchard={orchard} pending={pending} width={width} first={active.length === 0} />
        }
      />

      <View style={styles.dots} accessibilityLabel={`Page ${index + 1} of ${pages.length}`}>
        {pages.map((page, i) => (
          <View key={page.key} style={[styles.dot, i === index && styles.dotActive]} />
        ))}
      </View>
    </Screen>
  );
}

function PlantPage({ orchard, pending, width, first }: { orchard: Orchard; pending: Grove[]; width: number; first: boolean }) {
  const router = useRouter();
  return (
    <ScrollView style={{ width }} contentContainerStyle={styles.plantPage}>
      <Card style={styles.plantCard}>
        <Text variant="title" center>
          {first ? 'Your orchard is empty' : 'Plant more'}
        </Text>
        <Text variant="body" color={colors.textDim} center>
          Every ALLI APP sale sends a share of its profit to tree owners, as fruit you pick. Amounts vary with sales and are not guaranteed.
        </Text>
        {orchard.cherry.open ? (
          <Button label={`Plant Cherries · ${orchard.cherry.pricePerTree} USDT each`} onPress={() => router.push('/garden/plant')} />
        ) : (
          <Text variant="caption" color={colors.textFaint} center>
            Planting Cherries is not open at the moment.
          </Text>
        )}
        <Text variant="caption" color={colors.textFaint} center>
          Mango trees are planted by the ALLI team for ALLI holders. Contact us.
        </Text>
      </Card>
      {pending.length > 0 ? (
        <Card style={styles.plantCard}>
          <Text variant="bodyStrong">Waiting for approval</Text>
          {pending.map((g) => (
            <Text key={g.id} variant="caption" color={colors.textDim}>
              {groveTitle(g)}
            </Text>
          ))}
        </Card>
      ) : null}
    </ScrollView>
  );
}

const styles = themed(() => ({
  screen: { paddingHorizontal: 0 },
  top: { paddingHorizontal: spacing.gutter, marginBottom: spacing.sm },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: spacing.gutter, paddingVertical: spacing.sm },
  error: { paddingHorizontal: spacing.gutter },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.textFaint },
  dotActive: { backgroundColor: colors.accent, width: 18 },
  plantPage: { paddingHorizontal: spacing.gutter, paddingTop: spacing.xl, gap: spacing.md, paddingBottom: spacing.xl },
  plantCard: { gap: spacing.md },
  soon: { gap: spacing.md, marginTop: spacing.xl },
}));
