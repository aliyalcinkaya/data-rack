
import { AlertTriangle, ArrowRight, ArrowUpRight } from 'lucide-react';

import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '../ui/sheet';
import { cn } from '../ui/cn';

import { StatusBadge } from '../ui/status-badge';
import { formatRelative } from './lib/format-relative';

import type { GraphCardNode } from './lib/collapse-siblings';
import {
  HEALTH_COLORS,
  HEALTH_LABELS,
  HEALTH_TONES,
  formatDuration,
  formatInterval,
} from './lib/node-health';
import { useSheetReturnFocus } from './lib/node-keyboard';
import type { DataGraphNode } from './types';
import { NodeIcon, describeKind } from './nodes/data-graph-node';

/**
 * Named after where the link actually goes, not the lane the node sits in:
 * channel grouping draws in the functions lane but opens as a model.
 */
const OPEN_LABELS: Array<[segment: string, label: string]> = [
  ['/integrations/sources/', 'source'],
  ['/data/transformations/', 'model'],
  ['/integrations/destinations/', 'destination'],
  ['/integrations/apps/', 'destination'],
];

export function openLabel(href: string): string {
  return (
    OPEN_LABELS.find(([segment]) => href.includes(segment))?.[1] ?? 'settings'
  );
}

interface NodeDetailPanelProps {
  node: GraphCardNode | null;
  upstream: GraphCardNode[];
  downstream: GraphCardNode[];
  onClose: () => void;
  onSelect: (nodeId: string) => void;
}

export function NodeDetailPanel({
  node,
  upstream,
  downstream,
  onClose,
  onSelect,
}: NodeDetailPanelProps) {
  const returnFocus = useSheetReturnFocus();

  return (
    <Sheet open={Boolean(node)} onOpenChange={(open) => !open && onClose()}>
      <SheetContent
        {...returnFocus}
        className="flex w-full flex-col overflow-hidden sm:max-w-md"
        data-test="data-graph-node-detail"
      >
        {node ? (
          <>
            <SheetHeader
              className="shrink-0 gap-3 pr-8 pb-5"
              data-test="data-graph-node-detail-header"
            >
              <div className="flex items-center gap-3">
                <NodeIcon node={node} size={36} />
                <div className="min-w-0 flex-1">
                  <SheetTitle className="truncate text-left text-lg leading-tight">
                    {node.name}
                  </SheetTitle>
                  <SheetDescription className="truncate text-left">
                    {describeKind(node)}
                  </SheetDescription>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge
                  tone={HEALTH_TONES[node.run.health]}
                  label={HEALTH_LABELS[node.run.health]}
                />

                {node.isLogicalView ? (
                  <Badge variant="secondary" className="font-normal">
                    Live view — never runs
                  </Badge>
                ) : null}
              </div>
            </SheetHeader>

            <div
              className="min-h-0 flex-1 space-y-6 overflow-y-auto pt-5 pb-5"
              data-test="data-graph-node-detail-body"
            >
              {node.run.issues.length > 0 ? (
                <section className="space-y-2">
                  <SectionTitle>Needs attention</SectionTitle>
                  <ul className="space-y-2">
                    {node.run.issues.map((issue) => (
                      <li
                        key={issue}
                        className="flex items-start gap-2 rounded-md border border-amber-500/30 bg-amber-500/5 p-2.5 text-xs"
                      >
                        <AlertTriangle className="mt-px size-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
                        <span className="break-words">{issue}</span>
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              <section className="space-y-2">
                <SectionTitle>Run</SectionTitle>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
                  <Row label="Last run">
                    {node.run.lastRunAt
                      ? formatRelative(node.run.lastRunAt)
                      : node.isLogicalView
                        ? 'Not applicable'
                        : 'Never'}
                  </Row>
                  {node.run.lastRunStatus ? (
                    <Row label="Result">{node.run.lastRunStatus}</Row>
                  ) : null}
                  {formatDuration(node.run.lastRunDurationMs) ? (
                    <Row label="Took">
                      {formatDuration(node.run.lastRunDurationMs)}
                    </Row>
                  ) : null}
                  <Row label="Trigger">
                    {[
                      node.triggerKind,
                      formatInterval(node.scheduleIntervalMinutes),
                      node.triggerAggregate,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </Row>
                  <Row label="State">{node.state}</Row>
                </dl>
              </section>

              {node.members ? (
                <section className="space-y-2">
                  <SectionTitle>
                    Exports to this destination
                    <span className="text-muted-foreground ml-1.5 font-normal">
                      {node.members.length}
                    </span>
                  </SectionTitle>
                  <ul className="-mx-2 space-y-1">
                    {node.members.map((member) => (
                      <li key={member.id}>
                        <MemberRow member={member} />
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              <NeighbourList
                title="Reads from"
                nodes={upstream}
                onSelect={onSelect}
                emptyLabel="Nothing upstream is recorded for this node."
              />

              <NeighbourList
                title="Feeds"
                nodes={downstream}
                onSelect={onSelect}
                emptyLabel="Nothing downstream consumes this node yet."
              />
            </div>

            {node.href ? (
              <div
                className="shrink-0 pt-5"
                data-test="data-graph-node-detail-footer"
              >
                <Button asChild className="w-full justify-between">
                  <a href={node.href}>
                    Open {openLabel(node.href)}
                    <ArrowUpRight className="size-4" />
                  </a>
                </Button>
              </div>
            ) : null}
          </>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}

/**
 * One collapsed export. Its own health and error stay visible here — the
 * grouped card only has room for a rollup.
 */
function MemberRow({ member }: { member: DataGraphNode }) {
  const body = (
    <>
      <span
        className="mt-1.5 size-2 shrink-0 rounded-full"
        style={{ backgroundColor: HEALTH_COLORS[member.run.health] }}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate">{member.name}</span>
        {member.run.issues[0] ? (
          <span
            className="block text-xs"
            style={{ color: HEALTH_COLORS[member.run.health] }}
          >
            {member.run.issues[0]}
          </span>
        ) : null}
      </span>
    </>
  );

  const className =
    'flex w-full items-start gap-2 rounded-md px-2 py-1.5 text-left text-sm';

  if (!member.href) {
    return <span className={className}>{body}</span>;
  }

  return (
    <a href={member.href} className={cn(className, 'hover:bg-muted/60')}>
      {body}
    </a>
  );
}

function NeighbourList({
  title,
  nodes,
  onSelect,
  emptyLabel,
}: {
  title: string;
  nodes: GraphCardNode[];
  onSelect: (nodeId: string) => void;
  emptyLabel: string;
}) {
  return (
    <section className="space-y-2">
      <SectionTitle>
        {title}
        <span className="text-muted-foreground ml-1.5 font-normal">
          {nodes.length}
        </span>
      </SectionTitle>

      {nodes.length === 0 ? (
        <p className="text-muted-foreground text-xs">{emptyLabel}</p>
      ) : (
        <ul className="-mx-2 space-y-1">
          {nodes.map((neighbour) => (
            <li key={neighbour.id}>
              <button
                type="button"
                onClick={() => onSelect(neighbour.id)}
                className="hover:bg-muted/60 flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm"
              >
                <span
                  className="size-2 shrink-0 rounded-full"
                  style={{
                    backgroundColor: HEALTH_COLORS[neighbour.run.health],
                  }}
                />
                <span className="min-w-0 flex-1 truncate">
                  {neighbour.name}
                </span>
                <ArrowRight className="text-muted-foreground size-3.5 shrink-0" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return (
    <h3 className="text-muted-foreground text-xs font-semibold tracking-wide uppercase">
      {children}
    </h3>
  );
}

function Row({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      {/* `first-letter` rather than `capitalize`: the latter title-cases every
          word, which turns "3 days ago" into "3 Days Ago". */}
      <dd className="min-w-0 break-words first-letter:uppercase">{children}</dd>
    </>
  );
}
