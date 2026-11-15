/**
 * The genealogy tree: who sits under whom, laid out top-down like an org chart. Pure (members in,
 * positions out), so the layout is tested without a screen (genealogy.test.ts).
 *
 * ALLI is not a binary plan: a member can have any number of people directly under them, so a
 * parent is centred over however many children it has, and there are no empty "+" slots.
 */
import type { DownlineMember } from './types';

export type TreeNode = {
  member: DownlineMember;
  children: TreeNode[];
  /** Everyone below this member, at any depth. */
  teamSize: number;
};

/** The forest under the viewer: members whose parent is the viewer (or unknown) are roots. */
export function buildForest(members: DownlineMember[]): TreeNode[] {
  const nodes = new Map<string, TreeNode>(members.map((m) => [m.id, { member: m, children: [], teamSize: 0 }]));
  const roots: TreeNode[] = [];
  for (const node of nodes.values()) {
    const parent = node.member.sponsorId ? nodes.get(node.member.sponsorId) : undefined;
    // A parent that is the node itself, or any loop in bad data, must not swallow the node.
    if (parent && parent !== node && !isAncestor(node, parent, nodes)) parent.children.push(node);
    else roots.push(node);
  }
  const count = (n: TreeNode): number => (n.teamSize = n.children.reduce((sum, c) => sum + 1 + count(c), 0));
  roots.forEach(count);
  return roots;
}

function isAncestor(node: TreeNode, candidate: TreeNode, nodes: Map<string, TreeNode>): boolean {
  const seen = new Set<string>();
  let cur: TreeNode | undefined = candidate;
  while (cur && !seen.has(cur.member.id)) {
    if (cur === node) return true;
    seen.add(cur.member.id);
    cur = cur.member.sponsorId ? nodes.get(cur.member.sponsorId) : undefined;
  }
  return false;
}

/** Finds a member's node anywhere in the forest. */
export function findNode(forest: TreeNode[], id: string): TreeNode | undefined {
  for (const n of forest) {
    if (n.member.id === id) return n;
    const hit = findNode(n.children, id);
    if (hit) return hit;
  }
  return undefined;
}

/** The members from the top of the viewer's tree down to `id`, for the breadcrumb. */
export function pathTo(forest: TreeNode[], id: string): DownlineMember[] {
  for (const n of forest) {
    if (n.member.id === id) return [n.member];
    const below = pathTo(n.children, id);
    if (below.length) return [n.member, ...below];
  }
  return [];
}

/** Usernames containing the query, case ignored, closest generation first. */
export function searchMembers(members: DownlineMember[], query: string): DownlineMember[] {
  const q = query.trim().toLowerCase().replace(/^@/, '');
  if (!q) return [];
  return members
    .filter((m) => m.handle.toLowerCase().includes(q))
    .sort((a, b) => a.generation - b.generation || a.handle.localeCompare(b.handle));
}

/**
 * Which members start folded: on a big team, everything below the second row folds, so the chart
 * opens readable and each branch opens with a tap. A small team shows whole.
 */
export function defaultCollapsed(forest: TreeNode[], { showAllUnder = 30, openDepth = 2 } = {}): Set<string> {
  const total = forest.reduce((sum, n) => sum + 1 + n.teamSize, 0);
  const folded = new Set<string>();
  if (total <= showAllUnder) return folded;
  const walk = (nodes: TreeNode[], depth: number) => {
    for (const n of nodes) {
      if (depth >= openDepth && n.children.length) folded.add(n.member.id);
      else walk(n.children, depth + 1);
    }
  };
  walk(forest, 1);
  return folded;
}

/**
 * The most the chart can show and still fit across `maxSlots`: every row open down to the deepest
 * depth that fits, everything below folded. At least the first row is always shown.
 */
export function collapseToFit(forest: TreeNode[], maxSlots: number): Set<string> {
  let depth = 0;
  const all = (nodes: TreeNode[], d: number): number => nodes.reduce((m, n) => Math.max(m, all(n.children, d + 1)), d);
  const deepest = all(forest, 0);
  let best = foldBelow(forest, 1);
  for (depth = 1; depth <= deepest; depth++) {
    const folded = foldBelow(forest, depth);
    if (layoutTree(forest, folded).width > Math.max(1, maxSlots)) break;
    best = folded;
  }
  return best;
}

/** Folds every member at `openDepth` (1 = the first row under you) who has people under them. */
export function foldBelow(forest: TreeNode[], openDepth: number): Set<string> {
  const folded = new Set<string>();
  const walk = (nodes: TreeNode[], depth: number) => {
    for (const n of nodes) {
      if (depth >= openDepth && n.children.length) folded.add(n.member.id);
      else walk(n.children, depth + 1);
    }
  };
  walk(forest, 1);
  return folded;
}

export type LaidOutNode = {
  /** The member, or null for the top node (the viewer, or the member whose branch is open). */
  member: DownlineMember | null;
  id: string;
  /** Centre x and top y, in slots and rows: multiply by the slot width and row height to draw. */
  x: number;
  depth: number;
  childCount: number;
  teamSize: number;
  /** Folded: its children are not drawn. */
  collapsed: boolean;
};

export type Link = { from: string; to: string };

export type TreeLayout = { nodes: LaidOutNode[]; links: Link[]; /** In slots. */ width: number; /** In rows. */ depth: number };

export const TOP_ID = '__top__';

/**
 * Lays a tree out under one top node: each visible leaf takes the next slot along, and a parent sits
 * centred over its first and last child, so no two nodes in a row ever overlap.
 */
export function layoutTree(top: TreeNode[], collapsed: Set<string>, topMember: DownlineMember | null = null): TreeLayout {
  const nodes: LaidOutNode[] = [];
  const links: Link[] = [];
  let slot = 0;
  let maxDepth = 0;

  const place = (n: TreeNode, depth: number): number => {
    maxDepth = Math.max(maxDepth, depth);
    const folded = collapsed.has(n.member.id) && n.children.length > 0;
    let x: number;
    if (folded || n.children.length === 0) {
      x = slot++;
    } else {
      const xs = n.children.map((c) => {
        links.push({ from: n.member.id, to: c.member.id });
        return place(c, depth + 1);
      });
      x = (xs[0]! + xs[xs.length - 1]!) / 2;
    }
    nodes.push({ member: n.member, id: n.member.id, x, depth, childCount: n.children.length, teamSize: n.teamSize, collapsed: folded });
    return x;
  };

  const xs = top.map((n) => {
    links.push({ from: TOP_ID, to: n.member.id });
    return place(n, 1);
  });
  const topX = xs.length ? (xs[0]! + xs[xs.length - 1]!) / 2 : 0;
  const teamSize = top.reduce((sum, n) => sum + 1 + n.teamSize, 0);
  nodes.push({ member: topMember, id: TOP_ID, x: topX, depth: 0, childCount: top.length, teamSize, collapsed: false });

  return { nodes, links, width: Math.max(1, slot), depth: maxDepth };
}
