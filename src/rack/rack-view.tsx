import { type ReactNode, useMemo, useRef, useState } from 'react';

import type { GraphExporter } from './rack-canvas';
import { RackCanvas } from './rack-canvas';
import { GraphHeaderActions } from './graph-header-actions';
import { hasIssue } from './lib/node-health';
import { useFillViewportHeight } from './lib/use-fill-viewport-height';
import type { DataGraphData } from './types';

export interface RackViewProps {
  data: DataGraphData;
  /**
   * Canvas height (any CSS length). Omit it to fill the viewport down to the
   * bottom of the window, as the app does.
   */
  height?: number | string;
  /** Rendered at the left of the toolbar row, e.g. a title or tabs. */
  toolbarStart?: ReactNode;
  /** Text in the footer of PNG/PDF exports. */
  exportFooterText?: string;
}

/**
 * The Rack view: a toolbar (search, issues-only filter, download,
 * fullscreen) above the rack canvas. One component owns the interactive
 * state so the toolbar and the canvas stay in sync — the same structure as
 * the app's `DataRackOverview`.
 */
export function RackView({
  data,
  height,
  toolbarStart,
  exportFooterText,
}: RackViewProps) {
  const [issuesOnly, setIssuesOnly] = useState(false);
  const [query, setQuery] = useState('');
  const [isMaximised, setIsMaximised] = useState(false);
  const canvasRef = useRef<HTMLDivElement>(null);
  const exportRef = useRef<GraphExporter | null>(null);
  const fillHeight = useFillViewportHeight(canvasRef);

  const { issueCount, issueSeverity } = useMemo(() => {
    const withIssues = data.nodes.filter((node) => hasIssue(node.run));
    return {
      issueCount: withIssues.length,
      issueSeverity: withIssues.some((node) => node.run.health === 'failing')
        ? ('failing' as const)
        : ('warning' as const),
    };
  }, [data]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">{toolbarStart}</div>
        <GraphHeaderActions
          query={query}
          onQueryChange={setQuery}
          issuesOnly={issuesOnly}
          onIssuesOnlyChange={setIssuesOnly}
          issueCount={issueCount}
          issueSeverity={issueSeverity}
          isFullscreen={isMaximised}
          onToggleFullscreen={() => setIsMaximised((value) => !value)}
          onExport={(format) => exportRef.current?.(format)}
        />
      </div>
      {/* Definite height rather than `flex-1`: React Flow measures its
          container, and a flex chain that never resolves collapses it. */}
      <div
        ref={canvasRef}
        className="flex min-h-[480px] flex-col overflow-hidden rounded-xl border"
        style={{ height: height ?? fillHeight ?? 'calc(100vh - 14rem)' }}
      >
        <RackCanvas
          data={data}
          issuesOnly={issuesOnly}
          onIssuesOnlyChange={setIssuesOnly}
          query={query}
          onQueryChange={setQuery}
          issueCount={issueCount}
          issueSeverity={issueSeverity}
          isMaximised={isMaximised}
          setIsMaximised={setIsMaximised}
          exportRef={exportRef}
          exportFooterText={exportFooterText}
        />
      </div>
    </div>
  );
}
