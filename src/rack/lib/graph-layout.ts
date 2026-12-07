/**
 * Lane layout for the data graph.
 *
 * The Overview swimlanes place cards in fixed rows in the order the loader
 * returned them, which is unrelated to what connects to what. On a large
 * account that forces edges to travel the height of the canvas in
 * shared corridors, passing behind cards they have nothing to do with — the
 * reason the graph is unreadable.
 *
 * This keeps four labelled lanes but reorders cards *within* each lane so
 * connected cards sit at the same height. It is the barycentre heuristic dagre
 * uses for crossing minimisation, applied per lane so the category structure
 * survives.
 */
import type { AssetCategory } from './categorize';
import { categorizeNode } from './categorize';

/**
 * Vendo functions sit BEFORE customer models, unlike the shared
 * `LANE_ORDER` the Overview uses. Identity resolution and channel grouping
 * are upstream of most customer models in practice, so putting them second
 * makes the arrows read left-to-right instead of doubling back. Deliberately a
 * local order — reordering the shared constant would reshape the Overview and
 * the Asset Graph lab too.
 */
export const LANE_ORDER: AssetCategory[] = [
  'sources',
  'vendo_functions',
  'models',
  'destinations',
];

export const NODE_WIDTH = 300;
/**
 * Rendered card heights. The card sets its own height from these, so the
 * layout's reservation and the drawn card cannot drift apart — when they did
 * (108 reserved for a ~78px card) every row carried ~30px of dead space.
 */
export const NODE_HEIGHT = 78;
/** Extra height for a card carrying an issue line. */
export const NODE_HEIGHT_WITH_ISSUE = 100;
/** A rack unit is one fixed height; its issue replaces the status line. */
export const RACK_UNIT_HEIGHT = 56;

export interface LaneMetrics {
  nodeHeight: number;
  nodeHeightWithIssue: number;
  rowGap: number;
  paddingX: number;
  header: number;
  top: number;
  /**
   * The gutter every edge between adjacent lanes travels through. Wide enough
   * that a bezier can bow clear of its neighbours instead of overlapping them.
   */
  laneGap: number;
  /**
   * `center` keeps short lanes beside the middle of tall ones; `top` stacks
   * from the top like units in a rack, each lane sized to its own contents.
   */
  align: 'center' | 'top';
}

export const CARD_METRICS: LaneMetrics = {
  nodeHeight: NODE_HEIGHT,
  nodeHeightWithIssue: NODE_HEIGHT_WITH_ISSUE,
  rowGap: 12,
  paddingX: 28,
  header: 44,
  top: 16,
  laneGap: 150,
  align: 'center',
};

/** Units sit almost flush like real 1U gear, ears overlapping the rails. */
export const RACK_METRICS: LaneMetrics = {
  nodeHeight: RACK_UNIT_HEIGHT,
  nodeHeightWithIssue: RACK_UNIT_HEIGHT,
  rowGap: 4,
  paddingX: 10,
  header: 52,
  top: 16,
  laneGap: 190,
  align: 'top',
};

const SWEEPS = 4;

export interface LayoutInputNode {
  id: string;
  nodeType: string;
  modelType: string | null;
  /** Cards with an issue line are taller; the layout must reserve for it. */
  tall?: boolean;
}

export interface LayoutEdgeRef {
  source: string;
  target: string;
}

export interface PositionedNode {
  id: string;
  x: number;
  y: number;
  height: number;
  category: AssetCategory;
  laneIndex: number;
  row: number;
}

export interface LaneBox {
  category: AssetCategory;
  x: number;
  y: number;
  width: number;
  height: number;
  count: number;
}

export interface LaneLayout {
  nodes: PositionedNode[];
  lanes: LaneBox[];
  width: number;
  height: number;
}

export function layoutLanes(
  inputNodes: LayoutInputNode[],
  edges: LayoutEdgeRef[],
  metrics: LaneMetrics = CARD_METRICS,
): LaneLayout {
  const { rowGap, paddingX, header, top, laneGap } = metrics;
  const laneWidth = NODE_WIDTH + paddingX * 2;

  const categoryOf = new Map<string, AssetCategory>(
    inputNodes.map((node) => [node.id, categorizeNode(node)]),
  );

  // Only edges whose ends both survive into the render can influence order.
  const known = new Set(inputNodes.map((node) => node.id));
  const realEdges = edges.filter(
    (edge) => known.has(edge.source) && known.has(edge.target),
  );

  const upstream = new Map<string, string[]>();
  const downstream = new Map<string, string[]>();
  for (const edge of realEdges) {
    push(upstream, edge.target, edge.source);
    push(downstream, edge.source, edge.target);
  }

  // Isolated cards contribute nothing to ordering and only push connected
  // ones apart, so they sink to the bottom of their lane and stay there.
  const isConnected = (id: string) =>
    (upstream.get(id)?.length ?? 0) + (downstream.get(id)?.length ?? 0) > 0;

  let lanes: string[][] = LANE_ORDER.map((category) => {
    const inLane = inputNodes.filter(
      (node) => categoryOf.get(node.id) === category,
    );
    return [
      ...inLane.filter((node) => isConnected(node.id)),
      ...inLane.filter((node) => !isConnected(node.id)),
    ].map((node) => node.id);
  });

  let bestLanes = lanes;
  let bestCrossings = countCrossings(lanes, realEdges);

  for (let sweep = 0; sweep < SWEEPS && bestCrossings > 0; sweep++) {
    lanes = orderPass(lanes, upstream, 'forward', isConnected);
    lanes = orderPass(lanes, downstream, 'backward', isConnected);

    const crossings = countCrossings(lanes, realEdges);
    if (crossings < bestCrossings) {
      bestCrossings = crossings;
      bestLanes = lanes;
    }
  }

  const heightOf = new Map(
    inputNodes.map((node) => [
      node.id,
      node.tall ? metrics.nodeHeightWithIssue : metrics.nodeHeight,
    ]),
  );

  // A zero-count lane is not topology — it is dead horizontal space. Keep
  // the canonical category order, but compact the drawn lanes so the first
  // and last populated categories can share the initial viewport.
  const activeLanes = bestLanes
    .map((ids, index) => ({
      category: LANE_ORDER[index]!,
      ids,
    }))
    .filter((lane) => lane.ids.length > 0);

  // Lane heights differ; centring each one keeps short lanes beside the middle
  // of tall ones rather than pinned to the top with a long diagonal edge.
  const laneHeights = activeLanes.map((lane) =>
    lane.ids.reduce(
      (total, id, index) =>
        total + (heightOf.get(id) ?? metrics.nodeHeight) + (index ? rowGap : 0),
      0,
    ),
  );
  const tallestLane = Math.max(...laneHeights, 0);

  const nodes: PositionedNode[] = [];
  const laneBoxes: LaneBox[] = [];

  activeLanes.forEach(({ category, ids }, laneIndex) => {
    const laneX = laneIndex * (laneWidth + laneGap);
    const laneContentTop =
      top +
      header +
      (metrics.align === 'center'
        ? (tallestLane - (laneHeights[laneIndex] ?? 0)) / 2
        : 0);

    let cursorY = laneContentTop;

    ids.forEach((id, row) => {
      const height = heightOf.get(id) ?? metrics.nodeHeight;

      nodes.push({
        id,
        x: laneX + paddingX,
        y: cursorY,
        height,
        category,
        laneIndex,
        row,
      });

      cursorY += height + rowGap;
    });

    laneBoxes.push({
      category,
      x: laneX,
      y: top,
      width: laneWidth,
      // Racks are sized to their own contents; centred lanes share one
      // height so their backgrounds line up.
      height:
        header +
        (metrics.align === 'top'
          ? Math.max(laneHeights[laneIndex] ?? 0, metrics.nodeHeight * 3)
          : tallestLane) +
        header / 2,
      count: ids.length,
    });
  });

  return {
    nodes,
    lanes: laneBoxes,
    width: Math.max(0, activeLanes.length * (laneWidth + laneGap) - laneGap),
    height: top + header + tallestLane + header / 2,
  };
}

/**
 * One barycentre pass. Each card moves to the average row of its neighbours in
 * the direction being swept; cards with no neighbour that way hold their place
 * so a pass never scrambles an already-good order.
 */
function orderPass(
  lanes: string[][],
  neighbours: Map<string, string[]>,
  direction: 'forward' | 'backward',
  isConnected: (id: string) => boolean,
): string[][] {
  const rowOf = buildRowIndex(lanes);
  const next = lanes.map((lane) => [...lane]);

  const order =
    direction === 'forward'
      ? [...next.keys()].slice(1)
      : [...next.keys()].slice(0, -1).reverse();

  for (const laneIndex of order) {
    const lane = next[laneIndex]!;

    const weighted = lane.map((id, index) => ({
      id,
      index,
      connected: isConnected(id),
      barycentre: barycentre(neighbours.get(id), rowOf, index),
    }));

    weighted.sort((a, b) => {
      // Isolated cards always sink below connected ones.
      if (a.connected !== b.connected) return a.connected ? -1 : 1;
      if (a.barycentre !== b.barycentre) return a.barycentre - b.barycentre;
      return a.index - b.index;
    });

    next[laneIndex] = weighted.map((entry) => entry.id);
  }

  return next;
}

function barycentre(
  neighbourIds: string[] | undefined,
  rowOf: Map<string, number>,
  fallback: number,
): number {
  if (!neighbourIds?.length) return fallback;

  let total = 0;
  let counted = 0;

  for (const id of neighbourIds) {
    const row = rowOf.get(id);
    if (row === undefined) continue;
    total += row;
    counted++;
  }

  return counted ? total / counted : fallback;
}

function buildRowIndex(lanes: string[][]): Map<string, number> {
  const rowOf = new Map<string, number>();
  for (const lane of lanes) {
    lane.forEach((id, row) => rowOf.set(id, row));
  }
  return rowOf;
}

/**
 * Edge crossings, counted as inversions between every pair of edges. Two edges
 * cross when one starts above the other and ends below it.
 */
export function countCrossings(
  lanes: string[][],
  edges: LayoutEdgeRef[],
): number {
  const rowOf = buildRowIndex(lanes);

  const pairs = edges
    .map((edge) => ({
      from: rowOf.get(edge.source),
      to: rowOf.get(edge.target),
    }))
    .filter(
      (pair): pair is { from: number; to: number } =>
        pair.from !== undefined && pair.to !== undefined,
    );

  let crossings = 0;
  for (let i = 0; i < pairs.length; i++) {
    for (let j = i + 1; j < pairs.length; j++) {
      const a = pairs[i]!;
      const b = pairs[j]!;
      if ((a.from - b.from) * (a.to - b.to) < 0) crossings++;
    }
  }

  return crossings;
}

// ─────────────────────────────────────────────
// Focus mode
// ─────────────────────────────────────────────

export interface FocusSet {
  nodeIds: Set<string>;
  /** Edge ids on the highlighted path, keyed `${source}->${target}`. */
  edgeKeys: Set<string>;
}

/**
 * Everything reachable from one card in either direction — its full lineage.
 * This is what makes a dense graph followable: the canvas dims to just the
 * path through the card you are pointing at.
 */
export function collectLineage(
  rootId: string,
  edges: LayoutEdgeRef[],
): FocusSet {
  const upstream = new Map<string, string[]>();
  const downstream = new Map<string, string[]>();
  for (const edge of edges) {
    push(upstream, edge.target, edge.source);
    push(downstream, edge.source, edge.target);
  }

  const nodeIds = new Set<string>([rootId]);
  const edgeKeys = new Set<string>();

  walk(rootId, upstream, nodeIds, edgeKeys, 'up');
  walk(rootId, downstream, nodeIds, edgeKeys, 'down');

  return { nodeIds, edgeKeys };
}

function walk(
  start: string,
  adjacency: Map<string, string[]>,
  nodeIds: Set<string>,
  edgeKeys: Set<string>,
  direction: 'up' | 'down',
) {
  const queue = [start];
  const seen = new Set<string>([start]);

  while (queue.length) {
    const current = queue.shift()!;

    for (const next of adjacency.get(current) ?? []) {
      edgeKeys.add(
        direction === 'up' ? edgeKey(next, current) : edgeKey(current, next),
      );
      nodeIds.add(next);

      if (seen.has(next)) continue;
      seen.add(next);
      queue.push(next);
    }
  }
}

export function edgeKey(source: string, target: string): string {
  return `${source}->${target}`;
}

function push<K, V>(map: Map<K, V[]>, key: K, value: V) {
  const existing = map.get(key);
  if (existing) existing.push(value);
  else map.set(key, [value]);
}
