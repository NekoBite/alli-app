import { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, View, type LayoutChangeEvent } from 'react-native';

import { BottomSheet, Button, Field, Icon, Row, Text } from '@/components';
import { colors, fonts, radius, spacing, themed, useTheme } from '@/theme';
import {
  buildForest,
  collapseToFit,
  defaultCollapsed,
  findNode,
  layoutTree,
  pathTo,
  searchMembers,
  TOP_ID,
  type LaidOutNode,
} from '../genealogy';
import { STAND_IN_LEGEND, standInDetail } from '../standIn';
import type { DownlineMember } from '../types';

/** Avatar colours, picked by username so a member keeps theirs. */
const AVATAR = ['#F4A340', '#6C8EEF', '#E86C8E', '#4FB9A8', '#9B7BE0', '#F27A54', '#4DA3E0', '#8CBF4F'];
function avatarColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return AVATAR[h % AVATAR.length]!;
}

const SLOT = 100;
const ROW = 116;
const AVATAR_SIZE = 46;
const PAD = 16;
const VIEWPORT = 460;

type Props = {
  members: DownlineMember[];
  /** The viewer's username, on the top node. */
  you: string | null;
  /** What an inactive member is, in words: "No active membership", "Not qualified". */
  inactiveLabel: string;
};

/**
 * The genealogy chart: you on top, everyone in your team below the member they joined under, joined
 * by branch lines. Search finds a member and opens their branch; Reset goes back to the whole team.
 */
export function GenealogyTree({ members, you, inactiveLabel }: Props) {
  useTheme();
  const forest = useMemo(() => buildForest(members), [members]);
  const [collapsed, setCollapsed] = useState<Set<string>>(() => defaultCollapsed(forest));
  const [focus, setFocus] = useState<string | null>(null);
  const [zoom, setZoom] = useState(1);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<DownlineMember[] | null>(null);
  const [selected, setSelected] = useState<LaidOutNode | null>(null);
  const hScroll = useRef<ScrollView>(null);
  const viewportW = useRef(0);
  /** After a branch opens or folds, the member to bring back to the middle. */
  const centreOn = useRef<string>(TOP_ID);
  const fitted = useRef(false);
  /** How many members fit across the screen at this zoom. */
  const slotsAcross = () => Math.max(1, Math.floor((viewportW.current - PAD * 2) / (SLOT * zoom)));

  const focusNode = focus ? findNode(forest, focus) : undefined;
  const layout = useMemo(
    () => (focusNode ? layoutTree(focusNode.children, collapsed, focusNode.member) : layoutTree(forest, collapsed, null)),
    [forest, focusNode, collapsed],
  );
  const crumbs = focus ? pathTo(forest, focus) : [];

  const slot = SLOT * zoom;
  const row = ROW * zoom;
  const avatar = AVATAR_SIZE * zoom;
  const contentW = layout.width * slot + PAD * 2;
  const contentH = (layout.depth + 1) * row + PAD * 2;
  const cx = (x: number) => PAD + x * slot + slot / 2;
  const top = (depth: number) => PAD + depth * row;
  /** Where a node's lines leave from: below its avatar and name. */
  const bottom = (depth: number) => top(depth) + avatar + 30 * zoom;

  const centre = useCallback(() => {
    const t = layout.nodes.find((n) => n.id === centreOn.current) ?? layout.nodes.find((n) => n.id === TOP_ID);
    if (!t || !viewportW.current) return;
    hScroll.current?.scrollTo({ x: Math.max(0, cx(t.x) - viewportW.current / 2), animated: false });
    // cx depends on zoom only through slot, which is read at call time.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout, zoom]);

  const onViewport = (e: LayoutChangeEvent) => {
    viewportW.current = e.nativeEvent.layout.width;
    // The first time the width is known: open as many rows as fit across it.
    if (!fitted.current) {
      fitted.current = true;
      setCollapsed(collapseToFit(forest, slotsAcross()));
    }
    centre();
  };

  const toggle = (id: string) => {
    centreOn.current = id;
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openBranch = (id: string) => {
    const node = findNode(forest, id);
    centreOn.current = TOP_ID;
    // Their branch opens with as many rows as fit.
    if (node) setCollapsed(collapseToFit(node.children, slotsAcross()));
    setFocus(id);
    setSelected(null);
    setResults(null);
  };

  const goTo = (id: string | null) => {
    centreOn.current = TOP_ID;
    const node = id ? findNode(forest, id) : undefined;
    setCollapsed(collapseToFit(node ? node.children : forest, slotsAcross()));
    setFocus(id);
  };

  const search = () => {
    const found = searchMembers(members, query);
    if (found.length === 1) openBranch(found[0]!.id);
    else setResults(found);
  };

  const reset = () => {
    setQuery('');
    setResults(null);
    setZoom(1);
    goTo(null);
  };

  // The lines: for every parent, a stem down, a bar across its children, and a drop to each child.
  const byId = new Map(layout.nodes.map((n) => [n.id, n]));
  const kids = new Map<string, LaidOutNode[]>();
  for (const l of layout.links) {
    const child = byId.get(l.to);
    if (child) kids.set(l.from, [...(kids.get(l.from) ?? []), child]);
  }
  const lines: { key: string; left: number; top: number; width: number; height: number }[] = [];
  const W = 1.5;
  for (const [parentId, children] of kids) {
    const p = byId.get(parentId);
    if (!p || !children.length) continue;
    const y0 = bottom(p.depth);
    const y1 = top(p.depth + 1) - 10 * zoom;
    const mid = (y0 + y1) / 2;
    lines.push({ key: `${parentId}-stem`, left: cx(p.x) - W / 2, top: y0, width: W, height: mid - y0 });
    const xs = children.map((c) => cx(c.x));
    const left = Math.min(...xs, cx(p.x));
    const right = Math.max(...xs, cx(p.x));
    if (right > left) lines.push({ key: `${parentId}-bar`, left, top: mid - W / 2, width: right - left, height: W });
    for (const c of children) lines.push({ key: `${parentId}-${c.id}`, left: cx(c.x) - W / 2, top: mid, width: W, height: y1 - mid });
  }

  return (
    <View style={styles.wrap}>
      <Field
        icon="search"
        value={query}
        onChangeText={setQuery}
        placeholder="Search user"
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        onSubmitEditing={search}
      />
      <View style={styles.toolbar}>
        <Button label="Search user" size="sm" disabled={!query.trim()} onPress={search} style={styles.flex} />
        <Button label="Reset" size="sm" variant="outline" onPress={reset} style={styles.flex} />
      </View>

      {results ? (
        <View style={styles.results}>
          {results.length === 0 ? (
            <Text variant="caption" color={colors.textDim}>
              No one in your team is called “{query.trim()}”.
            </Text>
          ) : (
            results.slice(0, 8).map((m) => (
              <Pressable key={m.id} accessibilityRole="button" onPress={() => openBranch(m.id)} style={styles.result}>
                <Text variant="captionStrong">@{m.handle}</Text>
                <Text variant="label" color={colors.textFaint}>
                  Gen {m.generation}
                </Text>
              </Pressable>
            ))
          )}
        </View>
      ) : null}

      <View style={styles.crumbs}>
        <Pressable accessibilityRole="button" onPress={() => goTo(null)} disabled={!focus}>
          <Text variant="captionStrong" color={focus ? colors.accent : colors.text}>
            You
          </Text>
        </Pressable>
        {crumbs.map((m, i) => (
          <View key={m.id} style={styles.crumb}>
            <Icon name="chevronRight" size={12} color={colors.textFaint} />
            <Pressable accessibilityRole="button" onPress={() => goTo(m.id)} disabled={i === crumbs.length - 1}>
              <Text variant="captionStrong" color={i === crumbs.length - 1 ? colors.text : colors.accent}>
                {m.handle}
              </Text>
            </Pressable>
          </View>
        ))}
        <View style={styles.flex} />
        <Text variant="label" color={colors.textFaint}>
          {layout.nodes.length - 1} shown
        </Text>
      </View>

      <View style={styles.canvas} onLayout={onViewport}>
        <View style={styles.zoom}>
          {[
            { g: '+', a: 'Zoom in', f: () => setZoom((z) => Math.min(1.6, +(z + 0.15).toFixed(2))) },
            { g: '−', a: 'Zoom out', f: () => setZoom((z) => Math.max(0.5, +(z - 0.15).toFixed(2))) },
          ].map((b) => (
            <Pressable key={b.g} accessibilityRole="button" accessibilityLabel={b.a} onPress={b.f} style={styles.zoomBtn}>
              <Text variant="bodyStrong">{b.g}</Text>
            </Pressable>
          ))}
        </View>
        <ScrollView ref={hScroll} horizontal onContentSizeChange={centre} contentContainerStyle={{ minWidth: '100%' }}>
          <ScrollView nestedScrollEnabled style={{ height: VIEWPORT }} contentContainerStyle={{ alignItems: 'center' }}>
            <View style={{ width: contentW, height: contentH }}>
              {lines.map((l) => (
                <View key={l.key} style={[styles.line, { left: l.left, top: l.top, width: l.width, height: l.height }]} />
              ))}
              {layout.nodes.map((n) => (
                <TreeNodeView
                  key={n.id}
                  node={n}
                  you={you}
                  zoom={zoom}
                  left={cx(n.x) - slot / 2}
                  top={top(n.depth)}
                  width={slot}
                  onPress={() => (n.id === TOP_ID ? focus && goTo(crumbs.length > 1 ? crumbs[crumbs.length - 2]!.id : null) : setSelected(n))}
                  onToggle={() => toggle(n.id)}
                />
              ))}
            </View>
          </ScrollView>
        </ScrollView>
      </View>

      <View style={styles.legend}>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: colors.ok }]} />
          <Text variant="label" color={colors.textDim}>
            Active
          </Text>
        </View>
        <View style={styles.legendItem}>
          <View style={[styles.legendDot, { backgroundColor: colors.textFaint }]} />
          <Text variant="label" color={colors.textDim}>
            {inactiveLabel}
          </Text>
        </View>
        {members.some((m) => m.standIn) ? (
          <View style={styles.legendItem}>
            <View style={[styles.legendDot, styles.legendStandIn]} />
            <Text variant="label" color={colors.textDim}>
              {STAND_IN_LEGEND}
            </Text>
          </View>
        ) : null}
        <Text variant="label" color={colors.textFaint} style={styles.flex}>
          Drag to move · tap a member for details
        </Text>
      </View>

      <BottomSheet
        visible={!!selected?.member}
        title={selected?.member ? (selected.member.standIn ? selected.member.handle : `@${selected.member.handle}`) : ''}
        onClose={() => setSelected(null)}
        actions={
          selected?.member ? (
            <View style={styles.sheetActions}>
              {selected.childCount > 0 ? <Button label="View their branch" onPress={() => openBranch(selected.id)} /> : null}
              <Button label="Close" variant="secondary" onPress={() => setSelected(null)} />
            </View>
          ) : null
        }
      >
        {selected?.member?.standIn ? (
          <View style={styles.sheetRows}>
            <Row label="Your old AURA RUN team" value={`Generation ${selected.member.generation}`} />
            <Row label="Now" value={selected.member.note} />
            <Text variant="caption" color={colors.textDim}>
              {standInDetail(selected.member.standIn)}
            </Text>
          </View>
        ) : selected?.member ? (
          <View style={styles.sheetRows}>
            <Row label="In your team" value={`Generation ${selected.member.generation}`} />
            <Row
              label="Status"
              value={selected.member.qualified ? 'Active' : inactiveLabel}
              valueColor={selected.member.qualified ? colors.ok : colors.textDim}
            />
            <Row label="Invited directly" value={String(selected.childCount)} />
            <Row label="Team under them" value={String(selected.teamSize)} />
            {selected.member.note ? <Row label="" value={selected.member.note} /> : null}
          </View>
        ) : null}
      </BottomSheet>
    </View>
  );
}

function TreeNodeView({
  node,
  you,
  zoom,
  left,
  top,
  width,
  onPress,
  onToggle,
}: {
  node: LaidOutNode;
  you: string | null;
  zoom: number;
  left: number;
  top: number;
  width: number;
  onPress: () => void;
  onToggle: () => void;
}) {
  const isTop = node.id === TOP_ID;
  const name = node.member ? node.member.handle : you ?? 'You';
  const active = isTop || !!node.member?.qualified;
  const standIn = !!node.member?.standIn;
  const size = AVATAR_SIZE * zoom;
  const bg = isTop && !node.member ? colors.primary : standIn ? colors.surface2 : active ? avatarColor(name) : '#B9BEC5';
  return (
    <View style={[styles.node, { left, top, width }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={isTop && !node.member ? 'You' : `${name}${standIn ? `, old AURA RUN team: ${node.member?.note}` : active ? '' : ', not active'}`}
        onPress={onPress}
        style={styles.nodeHit}
      >
        <View
          style={[styles.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: bg }, isTop && styles.avatarTop, standIn && styles.avatarStandIn]}
        >
          <Text style={[styles.avatarText, { fontSize: 18 * zoom }, standIn && styles.avatarTextStandIn]}>{(name[0] ?? '?').toUpperCase()}</Text>
          {!isTop && !standIn ? <View style={[styles.statusDot, { backgroundColor: active ? colors.ok : colors.textFaint }]} /> : null}
        </View>
        <View style={[styles.pill, isTop && styles.pillTop, { maxWidth: width - 6 }]}>
          <Text numberOfLines={1} style={[styles.pillText, { fontSize: 11.5 * zoom }, !active && styles.pillTextOff]}>
            {isTop && !node.member ? (you ? `You · ${you}` : 'You') : name}
          </Text>
        </View>
      </Pressable>
      {!isTop && node.childCount > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={node.collapsed ? `Show ${node.teamSize} under ${name}` : `Hide the team under ${name}`}
          onPress={onToggle}
          hitSlop={6}
          style={[styles.toggle, node.collapsed && styles.toggleOpen]}
        >
          <Text style={[styles.toggleText, node.collapsed && styles.toggleTextOpen]}>
            {node.collapsed ? `+${node.teamSize}` : '−'}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = themed(() => ({
  flex: { flex: 1 },
  wrap: { marginTop: spacing.md, gap: spacing.sm },
  toolbar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  results: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  result: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  crumbs: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4, minHeight: 22 },
  crumb: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  canvas: {
    height: VIEWPORT,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    borderStyle: 'dashed',
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  zoom: { position: 'absolute', right: 10, top: 10, gap: 6, zIndex: 2 },
  zoomBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  line: { position: 'absolute', backgroundColor: colors.borderStrong },
  node: { position: 'absolute', alignItems: 'center' },
  nodeHit: { alignItems: 'center', gap: 6 },
  avatar: { alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: '#FFFFFF' },
  avatarTop: { borderColor: colors.primarySoft, borderWidth: 3 },
  avatarText: { fontFamily: fonts.bold, color: '#FFFFFF' },
  avatarStandIn: { borderStyle: 'dashed', borderColor: colors.borderStrong },
  avatarTextStandIn: { color: colors.textFaint },
  statusDot: { position: 'absolute', right: 0, bottom: 0, width: 11, height: 11, borderRadius: 6, borderWidth: 2, borderColor: '#FFFFFF' },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.border },
  pillTop: { backgroundColor: colors.primarySoft, borderColor: colors.primarySoft },
  pillText: { fontFamily: fonts.semiBold, color: colors.text },
  pillTextOff: { color: colors.textFaint },
  toggle: {
    marginTop: 4,
    minWidth: 22,
    height: 18,
    paddingHorizontal: 6,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.borderStrong,
    backgroundColor: colors.surface,
  },
  toggleOpen: { backgroundColor: colors.primary, borderColor: colors.primary },
  toggleText: { fontFamily: fonts.bold, fontSize: 11, color: colors.textDim },
  toggleTextOpen: { color: colors.onPrimary },
  legend: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, flexWrap: 'wrap' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 9, height: 9, borderRadius: 5 },
  legendStandIn: { borderWidth: 1, borderStyle: 'dashed', borderColor: colors.textFaint, backgroundColor: 'transparent' },
  sheetActions: { gap: spacing.sm, alignSelf: 'stretch' },
  sheetRows: { gap: 2 },
}));
