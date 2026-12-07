
import { memo } from 'react';

import type { NodeProps } from '@xyflow/react';

export interface RackLaneData {
  label: string;
  count: number;
  [key: string]: unknown;
}

type Props = NodeProps & { data: RackLaneData };

/** Square punch-outs down a rack rail, one pair per 1U-ish step. */
const RAIL_HOLES =
  'repeating-linear-gradient(to bottom, transparent 0 7px, #0a0a0b 7px 12px, transparent 12px 20px)';

/**
 * One category drawn as a server cabinet.
 * Always dark metal in both themes — it is a physical object, not a surface.
 * Decorative only: no handles, no pointer events.
 */
export const RackLane = memo(({ data }: Props) => (
  <div className="pointer-events-none relative size-full rounded-md border border-zinc-700 bg-zinc-950 shadow-[inset_0_0_0_3px_#27272a,0_10px_30px_-10px_rgb(0_0_0/0.6)]">
    {/* Top plate with an engraved label. */}
    <div className="flex h-[40px] items-center justify-between rounded-t-md border-b border-zinc-700 bg-gradient-to-b from-zinc-700 to-zinc-800 px-4">
      <span className="font-mono text-xs font-semibold tracking-[0.2em] text-zinc-200 uppercase">
        {data.label}
      </span>
      <span className="text-3xs rounded-sm border border-zinc-600 bg-zinc-900 px-1.5 py-0.5 font-mono leading-none text-emerald-400">
        {data.count} {data.count === 1 ? 'node' : 'nodes'}
      </span>
    </div>

    {/* Mounting rails, inset from the frame. */}
    {(['left-[6px]', 'right-[6px]'] as const).map((side) => (
      <div
        key={side}
        className={`absolute top-[44px] bottom-[14px] ${side} w-[14px] rounded-sm bg-zinc-800`}
      >
        <div
          className="absolute inset-x-[4px] inset-y-0"
          style={{ backgroundImage: RAIL_HOLES }}
        />
      </div>
    ))}

    {/* Plinth. */}
    <div className="absolute inset-x-0 bottom-0 h-[10px] rounded-b-md border-t border-zinc-700 bg-zinc-800" />
  </div>
));

RackLane.displayName = 'RackLane';
