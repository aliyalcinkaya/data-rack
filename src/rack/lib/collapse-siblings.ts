/**
 * Collapse export nodes that deliver to the same destination into one card.
 *
 * A large account can have many exports to a handful of destinations — say
 * nine to one Mixpanel connection. Drawn individually they stack the destinations lane
 * far taller than the canvas is wide, which is what forces the fit-view zoom
 * down to the point where nothing is readable. One card per destination says
 * the same thing in a fraction of the height; which exports it stands for, and
 * how each is doing, lives in the detail panel.
 */
import type { LayoutEdgeRef } from './graph-layout';
import { type NodeHealth, type NodeRunState, isWorse } from './node-health';
import type { DataGraphNode } from '../types';

export interface GraphCardNode extends DataGraphNode {
  /**
   * The nodes this card stands for, when it collapses several. Absent on a
   * card that is a single pipeline node.
   */
  members?: DataGraphNode[];
}

export interface CollapseResult {
  nodes: GraphCardNode[];
  edges: LayoutEdgeRef[];
}

export function groupIdFor(groupKey: string): string {
  return `group:${groupKey}`;
}

/**
 * A single export is left exactly as it was — collapsing one node into a
 * "group of one" would only add a layer of indirection to click through.
 */
export function collapseSiblings(
  nodes: DataGraphNode[],
  edges: LayoutEdgeRef[],
): CollapseResult {
  const byGroup = new Map<string, DataGraphNode[]>();

  for (const node of nodes) {
    if (!node.groupKey) continue;
    const existing = byGroup.get(node.groupKey);
    if (existing) existing.push(node);
    else byGroup.set(node.groupKey, [node]);
  }

  const collapsible = [...byGroup.entries()].filter(
    ([, members]) => members.length > 1,
  );

  if (collapsible.length === 0) return { nodes, edges };

  const memberToGroup = new Map<string, string>();
  for (const [groupKey, members] of collapsible) {
    for (const member of members) {
      memberToGroup.set(member.id, groupIdFor(groupKey));
    }
  }

  const cards: GraphCardNode[] = [];
  const emitted = new Set<string>();

  for (const node of nodes) {
    const groupId = memberToGroup.get(node.id);

    if (!groupId) {
      cards.push(node);
      continue;
    }

    // The group takes the position of its first member, so the collapsed card
    // lands roughly where the reader last saw those exports.
    if (emitted.has(groupId)) continue;
    emitted.add(groupId);

    const members = byGroup.get(node.groupKey!)!;
    cards.push(buildGroupCard(groupId, members));
  }

  const rewired = new Map<string, LayoutEdgeRef>();
  for (const edge of edges) {
    const source = memberToGroup.get(edge.source) ?? edge.source;
    const target = memberToGroup.get(edge.target) ?? edge.target;

    // An edge between two members of the same group has nowhere to go.
    if (source === target) continue;

    rewired.set(`${source}->${target}`, { source, target });
  }

  return { nodes: cards, edges: [...rewired.values()] };
}

function buildGroupCard(
  groupId: string,
  members: DataGraphNode[],
): GraphCardNode {
  const first = members[0]!;

  return {
    ...first,
    id: groupId,
    name: groupName(members),
    // A group is paused only when every export in it is.
    state: members.some((member) => member.state === 'active')
      ? 'active'
      : first.state,
    // The group is one destination app; its page is where all the exports
    // into it are managed. Each member keeps its own link in the panel.
    href: first.groupHref,
    assetGraphError: null,
    run: rollUpRun(members),
    members,
  };
}

/**
 * The destination's own name from the app record. Falls back to the shared
 * suffix of the export names ("Unified Refunds -> Mixpanel" and "Unified
 * Purchases -> Mixpanel" both name Mixpanel), then to the first export's name.
 */
function groupName(members: DataGraphNode[]): string {
  const label = members.find((member) => member.groupLabel)?.groupLabel;
  if (label) return label;

  const suffixes = members.map((member) => {
    const parts = member.name.split(/\s*->\s*|\s*→\s*/);
    return parts.length > 1 ? parts[parts.length - 1]!.trim() : null;
  });

  const first = suffixes[0];
  if (first && suffixes.every((suffix) => suffix === first)) return first;

  return members[0]!.name;
}

function rollUpRun(members: DataGraphNode[]): NodeRunState {
  let health: NodeHealth = 'paused';
  let lastRunAt: string | null = null;
  const issues: string[] = [];

  for (const member of members) {
    if (isWorse(member.run.health, health)) health = member.run.health;

    if (
      member.run.lastRunAt &&
      (!lastRunAt || new Date(member.run.lastRunAt) > new Date(lastRunAt))
    ) {
      lastRunAt = member.run.lastRunAt;
    }
  }

  const failing = members.filter(
    (member) => member.run.health === 'failing',
  ).length;
  const warning = members.filter(
    (member) => member.run.health === 'warning',
  ).length;

  // One line for the card, rather than every member's error stacked up. The
  // panel has the per-export detail.
  if (failing > 0) {
    issues.push(
      failing === members.length
        ? `All ${failing} exports failing`
        : `${failing} of ${members.length} exports failing`,
    );
  } else if (warning > 0) {
    issues.push(`${warning} of ${members.length} exports need attention`);
  }

  return {
    health,
    issues,
    lastRunAt,
    lastRunStatus: null,
    lastRunDurationMs: null,
  };
}
