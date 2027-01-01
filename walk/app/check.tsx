import { Linking, View } from 'react-native';

import { colors, spacing, themed, useTheme } from '@/theme';
import { dayKey } from '@/utils/time';

import { batteryAdvice, closedBy, mayBeStopped, useCondition } from '../src/condition';
import { useDailySteps, useSources } from '../src/daily';
import { ENOUGH_BOUNCE } from '../src/feel';
import { useHistory } from '../src/store';
import { Button, Card, Divider, Screen, ScreenHeader, Text } from '../src/ui';
import { stepsOn } from '../src/walks';

const number = (n: number) => n.toLocaleString('en');
const time = (at: number) => new Date(at).toLocaleTimeString('en', { hour: '2-digit', minute: '2-digit' });
const day = (at: number) => (dayKey(new Date(at)) === dayKey() ? '' : `${new Date(at).toLocaleDateString('en', { day: 'numeric', month: 'short' })}, `);

function Line({ name, value, wrong = false }: { name: string; value: string; wrong?: boolean }) {
  return (
    <View style={styles.line}>
      <Text variant="body" color={colors.textDim}>
        {name}
      </Text>
      <Text variant="bodyStrong" color={wrong ? colors.warn : colors.text} style={styles.value}>
        {value}
      </Text>
    </View>
  );
}

const STATUS = { starting: 'Not yet', counting: 'Yes', refused: 'No, not allowed', 'no-sensor': 'No step sensor' } as const;

/** Everything that decides whether steps are counted, on one screen that fits one screenshot. */
export default function CheckScreen() {
  useTheme();
  const { status, allDay } = useDailySteps();
  const { phone, phoneAt, felt, bounce, record } = useSources();
  const today = stepsOn(useHistory(), dayKey());
  const c = useCondition();
  const atRisk = c !== null && mayBeStopped(c);
  return (
    <Screen>
      <ScreenHeader title="Step check" back />
      <View style={styles.stack}>
        <Card style={styles.card}>
          <Text variant="heading">Walk 30 steps with this open</Text>
          {c ? <Line name="Movement now" value={`${bounce.toFixed(1)}, ${bounce >= ENOUGH_BOUNCE ? 'enough' : 'too still'}`} /> : null}
          <Line name="Felt" value={c ? number(felt) : 'Not needed'} />
          <Line name="Counted by the phone" value={`${number(phone)}${phoneAt ? `, ${time(phoneAt)}` : ''}`} />
          <Line name="Phone’s record today" value={record === null ? '…' : typeof record === 'number' ? number(record) : 'None'} wrong={typeof record === 'string'} />
          <Divider />
          <Line name="Today in ALLI Walk" value={number(today)} />
        </Card>
        <Card style={styles.card}>
          <Text variant="heading">What it depends on</Text>
          <Line name="Counting" value={STATUS[status]} wrong={status !== 'counting'} />
          {c ? (
            <>
              <Line name="While closed" value={c.serviceSince ? `Yes, since ${time(c.serviceSince)}` : allDay ? 'Stopped' : 'Off in Settings'} wrong={!c.serviceSince} />
              <Line name="Battery" value={c.restricted ? 'Restricted' : c.unrestricted ? 'Unrestricted' : 'Optimised'} wrong={atRisk} />
              {atRisk ? (
                <Text variant="caption" color={colors.textDim}>
                  {batteryAdvice(c)}
                </Text>
              ) : null}
            </>
          ) : (
            <Text variant="caption" color={colors.textDim}>
              The phone counts by itself, also while ALLI Walk is closed.
            </Text>
          )}
          <Button label="Open phone settings" variant="secondary" onPress={() => void Linking.openSettings()} />
        </Card>
        {c ? (
          <Card style={styles.card}>
            <Text variant="heading">This phone</Text>
            <Line name="Phone" value={`${c.maker} ${c.model}`} />
            <Line name="Version" value={`Android ${c.android}, ALLI Walk ${c.app}`} />
            <Line name="Sensor" value={c.sensor ?? 'None'} />
            {c.closed.slice(0, 3).map((x) => (
              <Line key={x.at} name={`Closed ${day(x.at)}${time(x.at)}`} value={closedBy(x.reason)} />
            ))}
            {typeof record === 'string' || c.recordMissing ? <Line name="Record" value={typeof record === 'string' ? record : `Google Play services: ${c.recordMissing}`} /> : null}
          </Card>
        ) : null}
      </View>
    </Screen>
  );
}

const styles = themed(() => ({
  stack: { gap: spacing.lg },
  card: { gap: spacing.sm },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.lg },
  value: { flexShrink: 1, textAlign: 'right' },
}));
