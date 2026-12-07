/**
 * Per-node run state for the data graph.
 *
 * The compiled asset graph knows the *shape* of the pipeline but nothing about
 * whether it works. This module turns the operational columns each node type
 * carries — `sources.health_state`, `data_models.last_run_status`,
 * `integrations.consecutive_failures`, plus the node's latest job — into one
 * verdict the canvas can colour a card by.
 *
 * Pure and client-safe: the loader computes it server-side and ships only the
 * summary, never the underlying rows.
 */
import type { StatusTone } from '../../ui/status-badge';

export type NodeHealth =
  | 'healthy'
  | 'warning'
  | 'failing'
  /** State, not status: a paused node's stale failure is not a live problem. */
  | 'paused'
  /** Active, wired up, but has never produced a run we can judge. */
  | 'unknown';

export interface NodeRunState {
  health: NodeHealth;
  /**
   * Customer-readable problem statements, worst first. Empty when there is
   * nothing to say — a healthy node stays quiet.
   */
  issues: string[];
  lastRunAt: string | null;
  lastRunStatus: string | null;
  lastRunDurationMs: number | null;
}

/** Worst-first ordering used when several signals disagree. */
const SEVERITY: Record<NodeHealth, number> = {
  failing: 4,
  warning: 3,
  unknown: 2,
  healthy: 1,
  paused: 0,
};

export function isWorse(a: NodeHealth, b: NodeHealth): boolean {
  return SEVERITY[a] > SEVERITY[b];
}

/**
 * A node is worth surfacing in "Issues only" whenever it has something to say
 * — including a paused node whose definition will not compile, which is a real
 * problem that pausing does not make go away.
 */
export function hasIssue(run: NodeRunState): boolean {
  return run.issues.length > 0;
}

// ─────────────────────────────────────────────
// Inputs
// ─────────────────────────────────────────────

export interface LatestJob {
  status: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  errorMessage: string | null;
}

export interface SourceSignals {
  kind: 'source';
  /** `sources.health_state` — the connectivity FSM. */
  healthState: string | null;
  /** `sources.integration_status` — the app_status enum. */
  integrationStatus: string | null;
  lastError: string | null;
  lastSyncAt: string | null;
}

export interface ModelSignals {
  kind: 'model';
  lastRunStatus: string | null;
  lastRunAt: string | null;
  lastError: string | null;
  /**
   * A SQL model materialised as a view never runs — it is always current, so
   * "never run" is the correct steady state rather than a gap.
   */
  isLogicalView: boolean;
}

export interface DestinationSignals {
  kind: 'destination';
  status: string | null;
  consecutiveFailures: number | null;
  lastError: string | null;
  lastSyncAt: string | null;
}

export type NodeSignals = SourceSignals | ModelSignals | DestinationSignals;

export interface BuildNodeRunStateParams {
  /** `pipeline_nodes.state` — anything but `active` is paused. */
  nodeState: string | null;
  /** `pipeline_nodes.asset_graph_error` — the compiler could not wire it up. */
  assetGraphError: string | null;
  /** Latest job for this node, when one exists. */
  latestJob: LatestJob | null;
  /** Whichever operational row backs this node. Null for nodes with none. */
  signals: NodeSignals | null;
}

/** `app_status` values that mean the connection itself is broken. */
const BROKEN_APP_STATUSES = new Set([
  'errored',
  'auth_expired',
  'failed_permanently',
]);

const FAILED_JOB_STATUSES = new Set(['failed', 'canceled']);

export function buildNodeRunState({
  nodeState,
  assetGraphError,
  latestJob,
  signals,
}: BuildNodeRunStateParams): NodeRunState {
  const issues: string[] = [];

  // A definition the compiler cannot wire up is true whether or not the node
  // is running, so it is collected before the paused short-circuit.
  if (assetGraphError) issues.push(assetGraphError);

  const lastRunAt = latestJob?.finishedAt ?? latestJob?.startedAt ?? null;
  const lastRunDurationMs = durationMs(latestJob);

  // A source the pipeline blocked (dead credentials etc.) is inactive by the
  // system, not the user, so it must not read as paused.
  const systemBlocked =
    signals?.kind === 'source' &&
    BROKEN_APP_STATUSES.has(signals.integrationStatus ?? '');

  if (nodeState !== 'active' && !systemBlocked) {
    return {
      health: 'paused',
      issues,
      lastRunAt,
      lastRunStatus: latestJob?.status ?? null,
      lastRunDurationMs,
    };
  }

  let health: NodeHealth = assetGraphError ? 'warning' : 'healthy';
  const escalate = (next: NodeHealth) => {
    if (isWorse(next, health)) health = next;
  };

  if (latestJob && FAILED_JOB_STATUSES.has(latestJob.status ?? '')) {
    escalate('failing');
    issues.push(latestJob.errorMessage ?? 'Last run failed');
  }

  switch (signals?.kind) {
    case 'source': {
      if (
        signals.healthState === 'quarantined' ||
        signals.healthState === 'unhealthy'
      ) {
        escalate('failing');
        issues.push('Connection is failing');
      } else if (signals.healthState === 'degraded') {
        escalate('warning');
        issues.push('Connection is degraded');
      }

      if (BROKEN_APP_STATUSES.has(signals.integrationStatus ?? '')) {
        escalate('failing');
        issues.push(signals.lastError ?? 'Connection needs attention');
      } else if (signals.integrationStatus === 'warning') {
        escalate('warning');
        issues.push(signals.lastError ?? 'Last sync completed with warnings');
      }

      if (!lastRunAt && !signals.lastSyncAt) escalate('unknown');
      break;
    }

    case 'model': {
      if (FAILED_JOB_STATUSES.has(signals.lastRunStatus ?? '')) {
        escalate('failing');
        issues.push(signals.lastError ?? 'Last run failed');
      }

      // Views are always current; "never run" is their steady state.
      if (!signals.isLogicalView && !lastRunAt && !signals.lastRunAt) {
        escalate('unknown');
      }
      break;
    }

    case 'destination': {
      const streak = signals.consecutiveFailures ?? 0;
      if (streak >= 3) {
        escalate('failing');
        issues.push(`${streak} deliveries failed in a row`);
      } else if (streak >= 1) {
        escalate('warning');
        issues.push(
          `${streak} ${streak === 1 ? 'delivery' : 'deliveries'} failed`,
        );
      }

      if (BROKEN_APP_STATUSES.has(signals.status ?? '')) {
        escalate('failing');
        issues.push(signals.lastError ?? 'Last delivery failed');
      } else if (signals.status === 'warning') {
        escalate('warning');
        issues.push(signals.lastError ?? 'Last delivery had warnings');
      }

      if (!lastRunAt && !signals.lastSyncAt) escalate('unknown');
      break;
    }

    default:
      // Vendo functions and anything else with no operational row of its own
      // are judged on their job history alone.
      if (!lastRunAt) escalate('unknown');
      break;
  }

  return {
    health,
    issues: dedupe(issues),
    lastRunAt: pickLastRun(lastRunAt, signals),
    lastRunStatus: latestJob?.status ?? modelStatus(signals),
    lastRunDurationMs,
  };
}

function modelStatus(signals: NodeSignals | null): string | null {
  return signals?.kind === 'model' ? signals.lastRunStatus : null;
}

/**
 * The job row and the entity row can each be the fresher record — a source
 * writes `last_sync_at` after its job finishes, a model writes `last_run_at`.
 * Show whichever actually happened last.
 */
function pickLastRun(
  jobRunAt: string | null,
  signals: NodeSignals | null,
): string | null {
  const entityRunAt =
    signals?.kind === 'model'
      ? signals.lastRunAt
      : signals?.kind === 'source' || signals?.kind === 'destination'
        ? signals.lastSyncAt
        : null;

  if (!jobRunAt) return entityRunAt;
  if (!entityRunAt) return jobRunAt;

  return new Date(entityRunAt) > new Date(jobRunAt) ? entityRunAt : jobRunAt;
}

function durationMs(job: LatestJob | null): number | null {
  if (!job?.startedAt || !job.finishedAt) return null;

  const ms =
    new Date(job.finishedAt).getTime() - new Date(job.startedAt).getTime();
  return Number.isFinite(ms) && ms >= 0 ? ms : null;
}

function dedupe(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

// ─────────────────────────────────────────────
// Display helpers (shared by card, panel and toolbar)
// ─────────────────────────────────────────────

export const HEALTH_LABELS: Record<NodeHealth, string> = {
  healthy: 'Healthy',
  warning: 'Warning',
  failing: 'Failing',
  paused: 'Paused',
  unknown: 'Never run',
};

/** Node health on the shared status tones (badges and dots). */
export const HEALTH_TONES: Record<NodeHealth, StatusTone> = {
  healthy: 'success',
  warning: 'warning',
  failing: 'destructive',
  paused: 'neutral',
  unknown: 'neutral',
};

/**
 * Hex rather than Tailwind classes: these drive SVG edge strokes as well as
 * card borders, and React Flow edges take a `stroke` value, not a class.
 * Healthy is the success green of the status tones (`APP_STATUSES` hex).
 */
export const HEALTH_COLORS: Record<NodeHealth, string> = {
  healthy: '#22c55e', // green-500
  warning: '#f59e0b', // amber-500
  failing: '#ef4444', // red-500
  paused: '#94a3b8', // slate-400
  unknown: '#64748b', // slate-500
};

/**
 * "12m ago" rather than the app-wide `formatRelative`'s "about 12 minutes
 * ago": a 300px card has room for the schedule *and* the last run only if the
 * timestamp stays short. The detail panel uses the long form.
 */
export function formatRelativeCompact(iso: string | null): string | null {
  if (!iso) return null;

  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return null;

  const seconds = Math.round((Date.now() - then) / 1000);
  if (seconds < 0) return 'just now';
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86_400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 2_592_000) return `${Math.floor(seconds / 86_400)}d ago`;

  return `${Math.floor(seconds / 2_592_000)}mo ago`;
}

/** "every 6h" / "hourly" — the cadence half of the card's run line. */
export function formatInterval(minutes: number | null): string | null {
  if (!minutes) return null;
  if (minutes === 60) return 'hourly';
  if (minutes === 1440) return 'daily';
  if (minutes === 10_080) return 'weekly';

  if (minutes % 1440 === 0) return `every ${minutes / 1440}d`;
  if (minutes % 60 === 0) return `every ${minutes / 60}h`;
  return `every ${minutes}m`;
}

export function formatDuration(ms: number | null): string | null {
  if (ms === null) return null;
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60_000) return `${Math.round(ms / 1000)}s`;

  const minutes = Math.floor(ms / 60_000);
  const seconds = Math.round((ms % 60_000) / 1000);
  return seconds ? `${minutes}m ${seconds}s` : `${minutes}m`;
}
