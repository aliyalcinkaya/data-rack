
import type { ReactNode } from 'react';

import { AlertTriangle, Download, Maximize2, Minimize2 } from 'lucide-react';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '../ui/tooltip';
import { cn } from '../ui/cn';

import { ExpandableSearch } from '../ui/expandable-search';

import { HEALTH_COLORS } from './lib/node-health';

interface GraphHeaderActionsProps {
  query: string;
  onQueryChange: (value: string) => void;
  issuesOnly: boolean;
  onIssuesOnlyChange: (value: boolean) => void;
  issueCount: number;
  /** Worst problem among the issues — colours the issues chip. */
  issueSeverity: 'failing' | 'warning';
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
  onExport: (format: 'png' | 'pdf') => void;
}

/**
 * Search / issues filter / download / fullscreen. The controls sit at the
 * right of the Rack / Data Graph tabs row (`TableToolbar`) and wrap below
 * the tabs when space is constrained; both canvases (Rack and Data Graph)
 * re-render them as their fullscreen overlay. Everything but search is
 * icon-sized; the text lives in tooltips and accessible names. State is owned by
 * `DataGraphOverview` / `DataRackOverview`.
 */
export function GraphHeaderActions({
  query,
  onQueryChange,
  issuesOnly,
  onIssuesOnlyChange,
  issueCount,
  issueSeverity,
  isFullscreen,
  onToggleFullscreen,
  onExport,
}: GraphHeaderActionsProps) {
  const issueColor = HEALTH_COLORS[issueSeverity];
  const noIssues = issueCount === 0;
  const issueFilterCopy = getIssuesFilterCopy(issueCount, issuesOnly);

  return (
    <TooltipProvider delayDuration={300}>
      {/* Staging's responsive wrapper (Data Rack), with the icon search. */}
      <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto">
        <ExpandableSearch
          value={query}
          onChange={onQueryChange}
          placeholder="Find a node…"
          label="Find a node by name"
        />

        {/* Issues filter as one chip: the count is the label, pressing it
            filters. Replaces a switch + "Issues only (n)" text. */}
        <HeaderTip label={issueFilterCopy.tooltip}>
          <button
            type="button"
            aria-pressed={issuesOnly}
            aria-label={issueFilterCopy.accessibleName}
            disabled={noIssues}
            onClick={() => onIssuesOnlyChange(!issuesOnly)}
            className={cn(
              'flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-sm font-medium tabular-nums transition-colors',
              noIssues && 'text-muted-foreground opacity-60',
              !noIssues && !issuesOnly && 'hover:bg-muted',
            )}
            style={
              noIssues
                ? undefined
                : issuesOnly
                  ? {
                      backgroundColor: issueColor,
                      borderColor: issueColor,
                      color: 'white',
                    }
                  : { borderColor: `${issueColor}80`, color: issueColor }
            }
          >
            <AlertTriangle className="size-3.5" />
            {issueCount}
          </button>
        </HeaderTip>

        <DropdownMenu>
          <HeaderTip label="Download">
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                aria-label="Download"
                className="hover:bg-muted flex size-8 items-center justify-center rounded-md border transition-colors"
              >
                <Download className="size-3.5" />
              </button>
            </DropdownMenuTrigger>
          </HeaderTip>
          <DropdownMenuContent align="end">
            <DropdownMenuItem onSelect={() => onExport('png')}>
              PNG image
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => onExport('pdf')}>
              PDF
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <HeaderTip label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}>
          <button
            type="button"
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            onClick={onToggleFullscreen}
            className="hover:bg-muted flex size-8 items-center justify-center rounded-md border transition-colors"
          >
            {isFullscreen ? (
              <Minimize2 className="size-3.5" />
            ) : (
              <Maximize2 className="size-3.5" />
            )}
          </button>
        </HeaderTip>
      </div>
    </TooltipProvider>
  );
}

export function getIssuesFilterCopy(issueCount: number, issuesOnly: boolean) {
  if (issueCount === 0) {
    return { tooltip: 'No issues', accessibleName: 'No issues' };
  }

  if (issuesOnly) {
    return {
      tooltip: 'Show all nodes',
      accessibleName: `Show all nodes; ${issueCount} issues`,
    };
  }

  return {
    tooltip: `Focus on ${issueCount} issues and their neighbours`,
    accessibleName: `Focus on ${issueCount} issues and their immediate context`,
  };
}

function HeaderTip({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
