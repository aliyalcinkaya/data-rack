
import { memo } from 'react';

import type { Edge, EdgeProps } from '@xyflow/react';

import type { CableRoute } from '../lib/cable-routing';

export type CableEdgeType = Edge<{ route: CableRoute }, 'cable'>;

const CORNER_RADIUS = 6;

/**
 * Rack-view edge: a dressed patch cable. The route (manager tracks and tray
 * level) is planned for every cable at once in `routeCables`; this only draws
 * it — port → right manager → up to the tray → across → down the target's
 * left manager → port — as straight runs with rounded bends.
 *
 * Color and opacity come in through `style`, exactly as the card view's edges
 * receive them, so focus/dimming logic is shared.
 */
export const CableEdge = memo(
  ({
    sourceX,
    sourceY,
    targetX,
    targetY,
    style,
    data,
  }: EdgeProps<CableEdgeType>) => {
    if (!data?.route) return null;
    const { exitX, trayY, entryX } = data.route;

    const path = roundedPath([
      [sourceX, sourceY],
      [exitX, sourceY],
      [exitX, trayY],
      [entryX, trayY],
      [entryX, targetY],
      [targetX, targetY],
    ]);

    const stroke = (style?.stroke as string | undefined) ?? '#71717a';
    const width = Number(style?.strokeWidth ?? 1.5);

    return (
      <g style={{ opacity: style?.opacity }}>
        <path
          d={path}
          fill="none"
          stroke="#09090b"
          strokeOpacity={0.5}
          strokeWidth={width + 1.5}
          strokeLinejoin="round"
        />
        <path
          d={path}
          fill="none"
          stroke={stroke}
          strokeWidth={width}
          strokeLinejoin="round"
        />
        <Plug x={sourceX} y={sourceY} color={stroke} />
        <Plug x={targetX} y={targetY} color={stroke} />
      </g>
    );
  },
);

CableEdge.displayName = 'CableEdge';

/** RJ45 plug seated in the port. */
function Plug({ x, y, color }: { x: number; y: number; color: string }) {
  return (
    <rect
      x={x - 4}
      y={y - 3}
      width={8}
      height={6}
      rx={1}
      fill={color}
      stroke="#09090b"
      strokeWidth={0.75}
    />
  );
}

/**
 * Orthogonal polyline with each corner replaced by a quarter-curve. The
 * radius shrinks on short segments so two close bends never overlap.
 */
function roundedPath(points: Array<[number, number]>): string {
  const parts = [`M ${points[0]![0]} ${points[0]![1]}`];

  for (let i = 1; i < points.length - 1; i++) {
    const [px, py] = points[i - 1]!;
    const [cx, cy] = points[i]!;
    const [nx, ny] = points[i + 1]!;

    const inLength = Math.hypot(cx - px, cy - py);
    const outLength = Math.hypot(nx - cx, ny - cy);
    const radius = Math.min(CORNER_RADIUS, inLength / 2, outLength / 2);

    if (radius < 0.5) {
      parts.push(`L ${cx} ${cy}`);
      continue;
    }

    const before = [
      cx - ((cx - px) / inLength) * radius,
      cy - ((cy - py) / inLength) * radius,
    ];
    const after = [
      cx + ((nx - cx) / outLength) * radius,
      cy + ((ny - cy) / outLength) * radius,
    ];
    parts.push(
      `L ${before[0]} ${before[1]}`,
      `Q ${cx} ${cy} ${after[0]} ${after[1]}`,
    );
  }

  const last = points[points.length - 1]!;
  parts.push(`L ${last[0]} ${last[1]}`);
  return parts.join(' ');
}
