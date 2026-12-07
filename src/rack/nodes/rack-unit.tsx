
import { memo } from 'react';

import { Handle, Position } from '@xyflow/react';

import { cn } from '../../ui/cn';

import { useFocusState } from '../lib/focus-context';
import { NODE_WIDTH, RACK_UNIT_HEIGHT } from '../lib/graph-layout';
import {
  HEALTH_COLORS,
  HEALTH_LABELS,
  formatInterval,
  formatRelativeCompact,
} from '../lib/node-health';
import {
  type DataGraphNodeProps,
  NodeIcon,
  describeKind,
} from './data-graph-node';

/**
 * One data-graph node drawn as a 1U faceplate. Handles stay on the left/right border, which is where the port
 * jacks are drawn, so cables plug straight into them.
 */
export const RackUnit = memo(({ id, data }: DataGraphNodeProps) => {
  const { node } = data;
  const { dimmed, isFocusRoot } = useFocusState(id);
  const health = node.run.health;
  const color = HEALTH_COLORS[health];

  const issue = node.run.issues[0] ?? null;
  const status = node.isLogicalView
    ? 'live view'
    : [
        node.members ? `${node.members.length} exports` : null,
        formatInterval(node.scheduleIntervalMinutes) ?? node.triggerKind,
        formatRelativeCompact(node.run.lastRunAt) ?? 'never run',
      ]
        .filter(Boolean)
        .join(' · ');

  return (
    <div
      className={cn(
        'relative flex items-center rounded-[3px] border border-zinc-600 bg-gradient-to-b from-zinc-700 via-zinc-800 to-zinc-900 text-zinc-100 shadow-[inset_0_1px_0_rgb(255_255_255/0.12)]',
        dimmed ? 'opacity-20' : 'opacity-100',
        isFocusRoot && 'ring-2 ring-sky-400/80',
      )}
      style={{ width: NODE_WIDTH, height: RACK_UNIT_HEIGHT }}
      title={node.run.issues.join('\n') || HEALTH_LABELS[health]}
    >
      {/* Handles sit on the mounting ears, so cables plug into the front
          of the unit rather than its side, without jacks eating into the
          text width. */}
      <Handle
        id="in"
        type="target"
        position={Position.Left}
        style={{ left: PORT_INSET }}
      />
      <Handle
        id="out"
        type="source"
        position={Position.Right}
        style={{ right: PORT_INSET }}
      />

      <RackEar />

      {/* Status LED — glows so it reads even zoomed out. */}
      <span
        aria-label={HEALTH_LABELS[health]}
        className={cn(
          'mr-2 ml-1 size-2 shrink-0 rounded-full',
          health === 'failing' && 'animate-pulse',
        )}
        style={{
          backgroundColor: color,
          boxShadow: `0 0 6px 1px ${color}`,
        }}
      />

      <span className="mr-2 flex size-6 shrink-0 items-center justify-center rounded-sm bg-zinc-100/95">
        <NodeIcon node={node} size={18} />
      </span>

      <div className="flex min-w-0 flex-1 flex-col font-mono leading-tight">
        <span className="truncate text-[0.875rem] font-semibold">
          {node.name}
        </span>
        <span
          className="text-2xs truncate"
          style={{ color: issue ? color : undefined }}
        >
          {issue ?? (
            <span className="text-muted-foreground">
              {describeKind(node)} · {status}
            </span>
          )}
        </span>
      </div>

      {/* Vent slats. */}
      <span
        aria-hidden
        className="mx-2 h-6 w-7 shrink-0 rounded-sm"
        style={{
          backgroundImage:
            'repeating-linear-gradient(to right, #09090b 0 2px, transparent 2px 5px)',
        }}
      />

      <RackEar />
    </div>
  );
});

RackUnit.displayName = 'RackUnit';

/** Centre of the 14px mounting ear, where the cable plugs in. */
const PORT_INSET = 7;

/** Mounting ear with two screws; sits over the cabinet rail. */
function RackEar() {
  return (
    <span
      aria-hidden
      className="flex h-full w-[14px] shrink-0 flex-col items-center justify-around border-x border-zinc-600/60 bg-zinc-700/60 py-1.5"
    >
      <span className="size-[5px] rounded-full bg-zinc-400 shadow-[inset_0_-1px_0_#27272a]" />
      <span className="size-[5px] rounded-full bg-zinc-400 shadow-[inset_0_-1px_0_#27272a]" />
    </span>
  );
}
