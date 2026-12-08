import { useLocalSearchParams, useRouter } from 'expo-router';
import { goBack } from '@/utils/back';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';

import {
  Card,
  Chips,
  EmptyState,
  Gradient,
  Row,
  Screen,
  ScreenHeader,
  Segmented,
  Text,
  Toggle,
  comingSoon,
} from '@/components';
import { isAllirun } from '@/config/env';
import { useAuthStore } from '@/features/auth/store';
import { useReferralStore } from '@/features/referrals/store';
import type { DownlineMember, ReferralProgramId } from '@/features/referrals/types';
import { buildForest, type TreeNode } from '@/features/referrals/genealogy';
import { standInDetail, teamCounts, visibleTeam } from '@/features/referrals/standIn';
import { GenealogyTree, TierBadge } from '@/features/referrals/ui';
import { SHOES } from '@/features/run/shoes';
import { colors, fonts, themed, useTheme } from '@/theme';
import { showAlert } from '@/utils/alert';

type TreeProgram = Exclude<ReferralProgramId, 'card'>;
const PROGRAMS: { value: TreeProgram; label: string }[] = [
  { value: 'run', label: 'Run' },
  { value: 'garden', label: 'Garden' },
  { value: 'market', label: 'Market' },
];

/** 6.6 Team members (list) and 6.6b (org chart) — one tree per program. */
function DownlineScreen() {
  useTheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ program: string }>();
  const initial = (PROGRAMS.find((p) => p.value === params.program)?.value ?? 'run') as TreeProgram;
  const [program, setProgram] = useState<TreeProgram>(initial);
  const [gen, setGen] = useState<string>('all');
  const { downlines, loadDownline, treeView, setTreeView } = useReferralStore();
  const downline = downlines[program];
  const user = useAuthStore((s) => s.user);

  useEffect(() => {
    void loadDownline(program);
  }, [program, loadDownline]);

  // The old AURA RUN team is hidden every time the page opens; ticking the switch shows it for this visit only.
  const [showOld, setShowOld] = useState(false);
  const all = useMemo(() => downline?.members ?? [], [downline]);
  const members = useMemo(() => visibleTeam(all, showOld), [all, showOld]);
  const counts = teamCounts(all, downline?.total ?? 0);
  // The list in tree order: everyone straight under the member above them.
  const ordered = useMemo(() => {
    const out: DownlineMember[] = [];
    const walk = (nodes: TreeNode[]) => nodes.forEach((n) => (out.push(n.member), walk(n.children)));
    walk(buildForest(members));
    return out;
  }, [members]);
  const maxGen = Math.max(1, ...members.map((m) => m.generation));

  const detail = (m: DownlineMember) =>
    m.standIn
      ? showAlert(m.handle, `Old AURA RUN team · Gen ${m.generation}\n${m.note}\n\n${standInDetail(m.standIn)}`)
      : showAlert(
      m.handle,
      `${isAllirun ? (m.qualified ? 'Active' : 'No active membership') : SHOES[m.tier].name} · Gen ${m.generation}\n${m.note}${
        m.qualified
          ? ''
          : program === 'run'
            ? '\n\nMembership lapsed — their share stays with ALLI until they renew.'
            : '\n\nNot qualified — their share rolls up to the next qualified member above.'
      }`,
    );

  return (
    <Screen>
      <ScreenHeader
        eyebrow={`${downline?.total ?? '…'} members`}
        title="Team Members"
        back={() => goBack(router)}
        right={
          <Segmented
            options={[
              { value: 'chart', label: 'Tree' },
              { value: 'list', label: 'List' },
            ]}
            value={treeView}
            onChange={setTreeView}
            style={styles.viewToggle}
          />
        }
      />

      {isAllirun ? null : <Segmented options={PROGRAMS} value={program} onChange={setProgram} />}

      {counts.old > 0 ? (
        <Card style={styles.counts}>
          <Row label="Current team members" value={String(counts.current)} />
          <Row label="With AURA RUN team members" value={`${counts.current} + ${counts.old}`} />
          <Row
            label={`Show my old AURA RUN team (${counts.old})`}
            right={<Toggle value={showOld} onChange={setShowOld} label="Show my old AURA RUN team" />}
          />
        </Card>
      ) : null}

      {members.length === 0 ? (
        <EmptyState icon="users" title="No team yet" body="Share your invite link — people who join through it show up here." />
      ) : treeView === 'list' ? (
        <>
          <View style={styles.chips}>
            <Chips
              options={[
                { value: 'all', label: 'All' },
                ...Array.from({ length: maxGen }, (_, i) => ({ value: String(i + 1), label: `Gen ${i + 1}` })),
              ]}
              value={gen}
              onChange={setGen}
            />
          </View>
          <Card style={styles.list}>
            {ordered
              .filter((m) => gen === 'all' || m.generation === Number(gen))
              .map((m, i) => (
                <MemberRow key={m.id} m={m} indent={gen === 'all' ? m.generation - 1 : 0} first={i === 0} onPress={() => detail(m)} />
              ))}
          </Card>
          <Text variant="caption" color={colors.textFaint} style={styles.note}>
            You see your team by username. You can’t message them or see their balances.
          </Text>
        </>
      ) : (
        <GenealogyTree
          key={program}
          members={members}
          you={user?.username ?? null}
          inactiveLabel={isAllirun ? 'No active membership' : program === 'run' ? 'Not earning' : 'Rolls up'}
        />
      )}
    </Screen>
  );
}

function Initial({ handle, size = 32 }: { handle: string; size?: number }) {
  return (
    <Gradient style={[styles.initial, { width: size, height: size, borderRadius: size / 2 }]}>
      <Text variant="bodyStrong" style={{ fontSize: size * 0.4 }}>
        {handle[0]?.toUpperCase()}
      </Text>
    </Gradient>
  );
}

function MemberRow({ m, indent, first, onPress }: { m: DownlineMember; indent: number; first: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={m.standIn ? `${m.handle}, old AURA RUN team, generation ${m.generation}, ${m.note}` : `${m.handle}, generation ${m.generation}, ${m.tier}`}
      onPress={onPress}
      style={[styles.member, { paddingLeft: indent * 22 }, !first && indent === 0 && styles.divider]}
    >
      {indent > 0 ? (
        <Text variant="data" color={colors.textFaint}>
          └
        </Text>
      ) : null}
      {m.standIn ? (
        <View style={styles.initialStandIn}>
          <Text variant="bodyStrong" color={colors.textFaint} style={styles.initialStandInText}>
            {m.handle[0]?.toUpperCase()}
          </Text>
        </View>
      ) : (
        <Initial handle={m.handle} />
      )}
      <View style={styles.flex}>
        <Text style={[styles.handle, m.standIn && styles.handleStandIn]} numberOfLines={1}>
          {m.handle}
        </Text>
        <Text variant="caption" color={m.standIn ? colors.textFaint : m.qualified ? colors.textDim : colors.warn} style={styles.sub}>
          Gen {m.generation} · {m.standIn ? `Old team · ${m.note}` : m.note}
        </Text>
      </View>
      {isAllirun || m.standIn ? null : <TierBadge tier={m.tier} />}
    </Pressable>
  );
}

const styles = themed(() => ({
  flex: { flex: 1 },
  viewToggle: { width: 130 },
  chips: { marginVertical: 14 },
  counts: { gap: 10, marginBottom: 12 },
  list: { gap: 4, paddingVertical: 8 },
  member: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  divider: { borderTopWidth: 1, borderTopColor: colors.border, marginTop: 4, paddingTop: 12 },
  initial: { alignItems: 'center', justifyContent: 'center' },
  initialStandIn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface2,
  },
  initialStandInText: { fontSize: 13 },
  handleStandIn: { color: colors.textDim },
  handle: { fontFamily: fonts.semiBold, fontSize: 13, color: colors.text },
  sub: { fontSize: 11 },
  note: { marginTop: 14 },
}));

/** On the live site only the ALLI RUN program pays today; the others open with their feature. */
const DownlineScreenSoon = comingSoon(DownlineScreen, {
  title: 'Referral program',
  blurb: 'This program opens when its feature launches. Your ALLI RUN referrals already pay, in USDT, the moment your team buys.',
});

export default function DownlineScreenRoute() {
  const { program } = useLocalSearchParams<{ program: string }>();
  return isAllirun && program !== 'run' ? <DownlineScreenSoon /> : <DownlineScreen />;
}
