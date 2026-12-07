
import { X } from 'lucide-react';

import {
  HEALTH_COLORS,
  HEALTH_LABELS,
  type NodeHealth,
} from './lib/node-health';
import type { DataGraphNode } from './types';

/** Worst first: the states an operator needs to see lead the strip. */
export const LEGEND_ORDER: NodeHealth[] = [
  'failing',
  'warning',
  'unknown',
  'healthy',
  'paused',
];

interface GraphLegendProps {
  /**
   * Every pipeline node, NOT the collapsed cards. Health counts stay honest
   * about how many things are broken — collapsing nine failing exports into
   * one destination card must not read as one failure.
   */
  nodes: DataGraphNode[];
  /** Cards actually drawn, after sibling exports collapse. */
  cardCount: number;
  edgeCount: number;
  /** Name of the card focus is locked on, if any. */
  focusedName: string | null;
  onClearFocus: () => void;
}

/**
 * Health legend + card/connection counts, along the bottom edge of the
 * canvas — status context belongs with the graph it describes, not the page
 * header above it (that's where the interactive controls live now).
 */
export function GraphLegend({
  nodes,
  cardCount,
  edgeCount,
  focusedName,
  onClearFocus,
}: GraphLegendProps) {
  const counts = countByHealth(nodes);

  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t px-4 py-2.5 text-xs">
      <span className="text-muted-foreground font-medium md:hidden">
        Drag to explore the graph
      </span>

      {LEGEND_ORDER.filter((health) => counts[health] > 0).map((health) => (
        <span key={health} className="flex items-center gap-1.5">
          <span
            className="size-2.5 rounded-full"
            style={{ backgroundColor: HEALTH_COLORS[health] }}
          />
          <span className="text-muted-foreground">{HEALTH_LABELS[health]}</span>
          <span className="font-medium tabular-nums">{counts[health]}</span>
        </span>
      ))}

      <span className="text-muted-foreground/70">
        {cardCount} {cardCount === 1 ? 'card' : 'cards'} · {edgeCount}{' '}
        {edgeCount === 1 ? 'connection' : 'connections'}
        {cardCount < nodes.length ? ` · ${nodes.length} nodes` : ''}
      </span>

      {/* A locked focus dims most of the canvas. Without this the graph
          just looks faded for no visible reason once the panel is shut. */}
      {focusedName ? (
        <button
          type="button"
          onClick={onClearFocus}
          className="bg-primary/10 text-primary hover:bg-primary/20 flex items-center gap-1.5 rounded-full py-1 pr-1.5 pl-2.5 font-medium"
        >
          <span className="max-w-[160px] truncate">
            Showing lineage of {focusedName}
          </span>
          <X className="size-3" />
        </button>
      ) : null}
    </div>
  );
}

function countByHealth(nodes: DataGraphNode[]): Record<NodeHealth, number> {
  const counts: Record<NodeHealth, number> = {
    healthy: 0,
    warning: 0,
    failing: 0,
    paused: 0,
    unknown: 0,
  };

  for (const node of nodes) counts[node.run.health]++;
  return counts;
}
