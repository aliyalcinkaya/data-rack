import type { AssetBinding } from './lib/derive-edges';
import type { NodeRunState } from './lib/node-health';

/** One pipeline node (a source, model, Vendo function or destination). */
export interface DataGraphNode {
  id: string;
  /**
   * `source` · `model` · `identity` / `attribution` / `channel_grouping` /
   * `feature_store` (Vendo functions) · `integration` / `export`
   * (destinations). Decides which cabinet the node sits in.
   */
  nodeType: string;
  name: string;
  /** `active`, or anything else for paused. */
  state: string;
  /** `grouping` puts a model in the Vendo functions cabinet. */
  modelType: string | null;
  /** A SQL view: always current, never runs. */
  isLogicalView: boolean;
  /** Platform id, e.g. `google_ads`. Shown when `platformLabel` is absent. */
  appTypeId: string | null;
  /** Human name of the platform, e.g. "Google Ads". */
  platformLabel?: string | null;
  /** Logo shown on the card. Without one the card shows a glyph. */
  iconUrl?: string | null;
  /** Optional dark-mode logo. */
  iconUrlDark?: string | null;
  triggerKind: string;
  triggerAggregate: string | null;
  scheduleIntervalMinutes: number | null;
  assetGraphError: string | null;
  run: NodeRunState;
  /** Link opened from the detail panel. */
  href: string | null;
  /** Nodes sharing a group key collapse into one card (exports to one destination). */
  groupKey: string | null;
  groupLabel: string | null;
  groupHref: string | null;
}

/** An edge from a producing node to a consuming node. */
export interface DataGraphEdge {
  source: string;
  target: string;
}

export interface DataGraphData {
  nodes: DataGraphNode[];
  /** Direct edges. Takes precedence over `bindings`. */
  edges?: DataGraphEdge[];
  /**
   * The app's own format: asset bindings, from which edges are derived
   * (an edge wherever one node's output satisfies another node's input).
   */
  bindings?: AssetBinding[];
}
