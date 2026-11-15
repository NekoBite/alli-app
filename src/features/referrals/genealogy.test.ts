import { buildForest, collapseToFit, defaultCollapsed, findNode, layoutTree, pathTo, searchMembers, TOP_ID } from './genealogy';
import type { DownlineMember } from './types';

const m = (id: string, handle: string, generation: number, sponsorId: string | null): DownlineMember => ({
  id, handle, generation, sponsorId, tier: 'leather', qualified: true, note: '',
});

// You → demouser → (oliviaparker → ethan, sophia), (emma → isabella, mason → test)
//     → rajesh → liam, jackson
const TEAM: DownlineMember[] = [
  m('a', 'demouser', 1, null),
  m('b', 'rajesh', 1, null),
  m('c', 'oliviaparker', 2, 'a'),
  m('d', 'emmarussell', 2, 'a'),
  m('e', 'liamhayes', 2, 'b'),
  m('f', 'jacksonbennett', 2, 'b'),
  m('g', 'ethanmitchell', 3, 'c'),
  m('h', 'sophiaclark', 3, 'c'),
  m('i', 'isabellawhite', 3, 'd'),
  m('j', 'masonhayes', 3, 'd'),
  m('k', 'test', 4, 'j'),
];

describe('genealogy tree', () => {
  it('puts each member under the member they joined under', () => {
    const forest = buildForest(TEAM);
    expect(forest.map((n) => n.member.handle)).toEqual(['demouser', 'rajesh']);
    expect(findNode(forest, 'd')!.children.map((n) => n.member.handle)).toEqual(['isabellawhite', 'masonhayes']);
  });

  it('counts everyone under a member, at any depth', () => {
    const forest = buildForest(TEAM);
    expect(findNode(forest, 'a')!.teamSize).toBe(7);
    expect(findNode(forest, 'b')!.teamSize).toBe(2);
    expect(findNode(forest, 'k')!.teamSize).toBe(0);
  });

  it('draws a member with an unknown parent under you rather than losing them', () => {
    const forest = buildForest([...TEAM, m('z', 'orphan', 3, 'missing')]);
    expect(forest.map((n) => n.member.handle)).toContain('orphan');
  });

  it('survives a loop in bad data instead of hanging or dropping members', () => {
    const forest = buildForest([m('p', 'p', 1, 'q'), m('q', 'q', 2, 'p')]);
    const all = [...forest, ...forest.flatMap((n) => n.children)].map((n) => n.member.id);
    expect(all.sort()).toEqual(['p', 'q']);
  });

  it('never overlaps two members in the same row', () => {
    const { nodes } = layoutTree(buildForest(TEAM), new Set());
    const rows = new Map<number, number[]>();
    for (const n of nodes) rows.set(n.depth, [...(rows.get(n.depth) ?? []), n.x]);
    for (const xs of rows.values()) {
      const sorted = [...xs].sort((a, b) => a - b);
      for (let i = 1; i < sorted.length; i++) expect(sorted[i]! - sorted[i - 1]!).toBeGreaterThanOrEqual(1);
    }
  });

  it('centres a parent over its children and you over the whole team', () => {
    const { nodes } = layoutTree(buildForest(TEAM), new Set());
    const at = (id: string) => nodes.find((n) => n.id === id)!;
    expect(at('c').x).toBe((at('g').x + at('h').x) / 2);
    expect(at(TOP_ID).x).toBe((at('a').x + at('b').x) / 2);
    expect(at(TOP_ID).depth).toBe(0);
    expect(at('k').depth).toBe(4);
  });

  it('links every member to the one above them, and the first row to you', () => {
    const { links } = layoutTree(buildForest(TEAM), new Set());
    expect(links).toContainEqual({ from: TOP_ID, to: 'a' });
    expect(links).toContainEqual({ from: 'j', to: 'k' });
    expect(links).toHaveLength(TEAM.length);
  });

  it('folding a member hides everyone under them and frees their room', () => {
    const open = layoutTree(buildForest(TEAM), new Set());
    const folded = layoutTree(buildForest(TEAM), new Set(['a']));
    expect(folded.nodes.map((n) => n.id)).not.toContain('c');
    expect(folded.nodes.find((n) => n.id === 'a')).toMatchObject({ collapsed: true, teamSize: 7 });
    expect(folded.width).toBeLessThan(open.width);
  });

  it('opens a small team whole, and folds a big one below the second row', () => {
    expect(defaultCollapsed(buildForest(TEAM)).size).toBe(0);
    const big: DownlineMember[] = [];
    for (let i = 0; i < 5; i++) {
      big.push(m(`g1-${i}`, `one${i}`, 1, null));
      for (let j = 0; j < 4; j++) {
        big.push(m(`g2-${i}-${j}`, `two${i}${j}`, 2, `g1-${i}`));
        big.push(m(`g3-${i}-${j}`, `three${i}${j}`, 3, `g2-${i}-${j}`));
      }
    }
    const folded = defaultCollapsed(buildForest(big));
    expect(folded.has('g2-0-0')).toBe(true);
    expect(folded.has('g1-0')).toBe(false);
  });

  it('lays out one member’s branch with them on top', () => {
    const forest = buildForest(TEAM);
    const d = findNode(forest, 'd')!;
    const { nodes } = layoutTree(d.children, new Set(), d.member);
    expect(nodes.find((n) => n.id === TOP_ID)!.member!.handle).toBe('emmarussell');
    expect(nodes.map((n) => n.member?.handle)).toEqual(expect.arrayContaining(['isabellawhite', 'masonhayes', 'test']));
    expect(nodes.map((n) => n.id)).not.toContain('a');
  });

  it('finds members by username and the path down to them', () => {
    expect(searchMembers(TEAM, 'HAYES').map((x) => x.handle)).toEqual(['liamhayes', 'masonhayes']);
    expect(searchMembers(TEAM, '@test').map((x) => x.handle)).toEqual(['test']);
    expect(searchMembers(TEAM, '  ')).toEqual([]);
    expect(pathTo(buildForest(TEAM), 'k').map((x) => x.handle)).toEqual(['demouser', 'emmarussell', 'masonhayes', 'test']);
  });

  it('opens as many rows as fit the screen, and always the first', () => {
    const forest = buildForest(TEAM);
    // Wide enough for everything: nothing folds.
    expect(collapseToFit(forest, 100).size).toBe(0);
    // Three across: the first row (2 people) and their children (4) do not fit, so only row 1 shows.
    const three = collapseToFit(forest, 3);
    expect(layoutTree(forest, three).width).toBeLessThanOrEqual(3);
    expect([...three].sort()).toEqual(['a', 'b']);
    // Even one across shows the first row rather than nothing.
    expect(collapseToFit(forest, 1)).toEqual(new Set(['a', 'b']));
  });
});
