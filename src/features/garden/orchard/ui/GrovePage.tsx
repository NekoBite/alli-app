import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { BottomSheet, Button, Card, Pill, ProgressBar, Row, Text, toast } from '@/components';
import { colors, spacing, themed } from '@/theme';
import { formatToken } from '@/utils/format';
import { groveTitle, lockLabel, lockProgress, plaqueTier } from '../rules';
import { useOrchardStore } from '../store';
import type { Grove } from '../types';
import { GroveScene } from './GroveScene';

const TIER_COLOR = { bronze: '#B87333', silver: '#A8B0B8', gold: '#D4AF37' } as const;
const when = (ms: number | null) => (ms ? new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '');

/** One grove: the scene, its plaque, the lock vine, what it returns, and the buttons (pick, grow, sell). */
export function GrovePage({ grove, width, now }: { grove: Grove; width: number; now: number }) {
  const router = useRouter();
  const { pick, pickAll, dew, busy } = useOrchardStore();
  const [reveal, setReveal] = useState<{ amount: number; balance: number } | null>(null);
  const tier = plaqueTier(grove.trees);
  const quiet = busy !== undefined;

  const pickOne = async () => {
    try {
      const r = await pick(grove.id);
      setReveal({ amount: r.amount, balance: r.balance });
    } catch (error) {
      toast((error as Error).message, 'error');
    }
  };
  const pickEverything = async () => {
    try {
      const r = await pickAll();
      setReveal({ amount: r.amount, balance: r.balance });
    } catch (error) {
      toast((error as Error).message, 'error');
    }
  };
  const water = async () => {
    try {
      const grown = await dew();
      toast(grown > 0 ? 'Morning dew: your seeds grew into trees' : 'Morning dew done for today', 'ok');
    } catch (error) {
      toast((error as Error).message, 'error');
    }
  };

  return (
    <ScrollView style={{ width }} showsVerticalScrollIndicator={false}>
      <GroveScene grove={grove} width={width} onPickFruit={() => void pickOne()} busy={quiet} />
      <View style={styles.body}>
        <View style={styles.plaqueRow}>
          <View style={[styles.plaque, { borderColor: TIER_COLOR[tier] }]} accessibilityLabel={`${groveTitle(grove)}, ${tier} plaque`}>
            <Text variant="bodyStrong">{groveTitle(grove)}</Text>
          </View>
          {grove.status === 'pending_approval' ? <Pill label="Waiting for approval" /> : null}
        </View>

        {grove.note ? (
          <Text variant="caption" color={colors.textDim}>
            {grove.note}
          </Text>
        ) : null}

        <Card style={styles.card}>
          <View style={styles.vineHead}>
            <Text variant="captionStrong" color={colors.textDim}>
              Locked until {when(grove.lockUntil)}
            </Text>
            <Text variant="captionStrong" color={grove.canSell ? colors.ok : colors.textDim}>
              {lockLabel(grove.lockUntil, now)}
            </Text>
          </View>
          <ProgressBar progress={lockProgress(grove.plantedAt, grove.lockUntil, now)} color={grove.canSell ? colors.ok : undefined} />
          <Row label="Sells back for" value={grove.alliReturnedOnSale === null ? '–' : `${formatToken(grove.alliReturnedOnSale)} ALLI`} />
          <Row label="Picked in the last 30 days" value={`${formatToken(grove.picked30d)} USDT`} />
          <Row label="Picked in total" value={`${formatToken(grove.pickedTotal)} USDT`} />
          <Text variant="caption" color={colors.textFaint}>
            Fruit amounts vary with sales and are not guaranteed. Selling back pays ALLI, fixed on the day this was planted.
          </Text>
        </Card>

        {grove.stage === 'seed' ? (
          <Button label="Water your seeds to grow them" variant="secondary" onPress={() => void water()} disabled={quiet} />
        ) : null}
        <Button
          label={grove.fruit.ripe > 0 ? `Pick all ripe fruit (${grove.fruit.ripe > 99 ? '99+' : grove.fruit.ripe})` : 'No fruit is ripe yet'}
          onPress={() => void pickEverything()}
          disabled={quiet || grove.fruit.ripe === 0}
          loading={busy === 'all'}
        />
        {grove.canSell ? (
          <Button label={`Sell ${grove.trees === 1 ? 'tree' : `${grove.trees} trees`} · returns ${formatToken(grove.alliReturnedOnSale ?? 0)} ALLI`} variant="secondary" onPress={() => router.push({ pathname: '/garden/sell/[id]', params: { id: grove.id } })} />
        ) : null}
      </View>

      <BottomSheet
        visible={reveal !== null}
        title="Fruit picked"
        onClose={() => setReveal(null)}
        actions={<Button label="Nice" onPress={() => setReveal(null)} style={styles.flex} />}
      >
        <Text variant="title" center color={colors.ok}>
          +{formatToken(reveal?.amount ?? 0)} USDT
        </Text>
        <Text variant="body" center color={colors.textDim}>
          Added to your balance. It is now {formatToken(reveal?.balance ?? 0)} USDT.
        </Text>
      </BottomSheet>
    </ScrollView>
  );
}

const styles = themed(() => ({
  body: { padding: spacing.gutter, gap: spacing.md },
  plaqueRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  plaque: { borderWidth: 3, borderRadius: 12, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, backgroundColor: colors.surface },
  card: { gap: spacing.sm },
  vineHead: { flexDirection: 'row', justifyContent: 'space-between' },
  flex: { flex: 1 },
}));
