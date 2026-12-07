/**
 * Cable routing for the rack view, modelled on a tidy real installation:
 * every patch cable leaves its unit's front port sideways into the vertical
 * cable manager beside the rack, climbs to the overhead tray, runs along it,
 * drops down the destination rack's manager, and plugs into the input port.
 *
 * Each cable gets its own track in every manager and a level in the tray, so
 * cables run parallel instead of piling onto one line. Track order is chosen
 * so cables don't cross inside a manager: a lower unit's cable runs further
 * out than the one above it, so its vertical never cuts across that cable's
 * horizontal run to the port.
 */
import { type LaneLayout, type LayoutEdgeRef, edgeKey } from './graph-layout';

/** Distance from the rack side to its cable manager. */
export const MANAGER_GAP = 6;
/** Width of a vertical cable manager; tracks are spread across it. */
export const MANAGER_WIDTH = 44;
/** Clearance between the tray and the top of the tallest rack. */
const TRAY_GAP = 18;
const TRAY_PADDING = 8;
/** Spacing between neighbouring cables in the tray. */
const TRAY_LEVEL_SPACING = 2.5;

export interface CableRoute {
  /** x of the source rack's right-hand manager track. */
  exitX: number;
  /** y of this cable's level in the overhead tray. */
  trayY: number;
  /** x of the target rack's left-hand manager track. */
  entryX: number;
}

export interface CableTray {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CablePlan {
  routes: Map<string, CableRoute>;
  tray: CableTray | null;
}

export function routeCables(
  layout: LaneLayout,
  edges: LayoutEdgeRef[],
): CablePlan {
  const nodeById = new Map(layout.nodes.map((node) => [node.id, node]));
  const cables = edges.flatMap((edge) => {
    const source = nodeById.get(edge.source);
    const target = nodeById.get(edge.target);
    if (!source || !target) return [];
    return [
      {
        key: edgeKey(edge.source, edge.target),
        sourceLane: source.laneIndex,
        targetLane: target.laneIndex,
        sourceY: source.y + source.height / 2,
        targetY: target.y + target.height / 2,
      },
    ];
  });

  if (cables.length === 0) return { routes: new Map(), tray: null };

  const laneLeft = (index: number) => layout.lanes[index]!.x;
  const laneRight = (index: number) =>
    layout.lanes[index]!.x + layout.lanes[index]!.width;
  const track = (position: number, count: number) =>
    ((position + 1) * MANAGER_WIDTH) / (count + 1);

  const exitX = new Map<string, number>();
  for (const group of groupBy(cables, (cable) => cable.sourceLane)) {
    group.sort((a, b) => a.sourceY - b.sourceY || a.targetY - b.targetY);
    group.forEach((cable, index) => {
      exitX.set(
        cable.key,
        laneRight(cable.sourceLane) + MANAGER_GAP + track(index, group.length),
      );
    });
  }

  const entryX = new Map<string, number>();
  for (const group of groupBy(cables, (cable) => cable.targetLane)) {
    group.sort((a, b) => a.targetY - b.targetY || a.sourceY - b.sourceY);
    group.forEach((cable, index) => {
      entryX.set(
        cable.key,
        laneLeft(cable.targetLane) - MANAGER_GAP - track(index, group.length),
      );
    });
  }

  // Inner tracks take the higher tray levels: a cable climbing further out
  // then stops below every horizontal run that passes over it.
  const byExit = [...cables].sort(
    (a, b) => exitX.get(a.key)! - exitX.get(b.key)!,
  );
  const trayHeight =
    TRAY_PADDING * 2 + (cables.length - 1) * TRAY_LEVEL_SPACING;
  const rackTop = Math.min(...layout.lanes.map((lane) => lane.y));
  const trayTop = rackTop - TRAY_GAP - trayHeight;

  const routes = new Map<string, CableRoute>();
  byExit.forEach((cable, level) => {
    routes.set(cable.key, {
      exitX: exitX.get(cable.key)!,
      entryX: entryX.get(cable.key)!,
      trayY: trayTop + TRAY_PADDING + level * TRAY_LEVEL_SPACING,
    });
  });

  const reach = MANAGER_GAP + MANAGER_WIDTH;
  return {
    routes,
    tray: {
      x: -reach,
      y: trayTop,
      width: layout.width + reach * 2,
      height: trayHeight,
    },
  };
}

function groupBy<T>(items: T[], keyOf: (item: T) => number): T[][] {
  const groups = new Map<number, T[]>();
  for (const item of items) {
    const key = keyOf(item);
    const group = groups.get(key);
    if (group) group.push(item);
    else groups.set(key, [item]);
  }
  return [...groups.values()];
}
