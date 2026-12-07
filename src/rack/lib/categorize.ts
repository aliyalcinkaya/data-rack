/**
 * Group compiled nodes into the four Vendo domains the graph reads in:
 * Sources → Models → Vendo functions → Destinations.
 */

export type AssetCategory =
  | 'sources'
  | 'models'
  | 'vendo_functions'
  | 'destinations';

/** Rendering order, left-to-right (or top-to-bottom in the vertical layouts). */
export const CATEGORY_ORDER: AssetCategory[] = [
  'sources',
  'models',
  'vendo_functions',
  'destinations',
];

export const CATEGORY_LABELS: Record<AssetCategory, string> = {
  sources: 'Sources',
  models: 'Models',
  vendo_functions: 'Vendo functions',
  destinations: 'Destinations',
};

/**
 * Node types that are Vendo functions rather than customer-authored models.
 */
const VENDO_FUNCTION_NODE_TYPES = new Set([
  'identity',
  'attribution',
  'channel_grouping',
  'feature_store',
]);

/**
 * Model types that are a Vendo function expressed as a model. A grouping
 * (computed property) compiles to a model node, so node_type alone does not
 * identify it. `data_models.model_type` has no `channel_grouping` value.
 */
const VENDO_FUNCTION_MODEL_TYPES = new Set(['grouping']);

const DESTINATION_NODE_TYPES = new Set(['integration', 'export']);

export interface CategorizableNode {
  nodeType: string;
  modelType: string | null;
}

export function categorizeNode(node: CategorizableNode): AssetCategory {
  if (node.nodeType === 'source') return 'sources';

  if (DESTINATION_NODE_TYPES.has(node.nodeType)) return 'destinations';

  if (VENDO_FUNCTION_NODE_TYPES.has(node.nodeType)) return 'vendo_functions';

  if (node.modelType && VENDO_FUNCTION_MODEL_TYPES.has(node.modelType)) {
    return 'vendo_functions';
  }

  return 'models';
}

export function groupByCategory<T extends CategorizableNode>(
  nodes: T[],
): Map<AssetCategory, T[]> {
  const grouped = new Map<AssetCategory, T[]>();

  for (const category of CATEGORY_ORDER) grouped.set(category, []);
  for (const node of nodes) grouped.get(categorizeNode(node))?.push(node);

  return grouped;
}
